import type { Member, Transaction } from "@/lib/types";
import type { Settlement } from "@/lib/queries";
import { paidAmounts, resolveShares } from "@/lib/split";

/**
 * Saldo acumulado de cada persona del grupo, en pesos: lo que pagó menos lo que
 * le tocaba, más lo que saldó. Positivo = le deben; negativo = debe.
 * Cuenta los gastos compartidos y también lo que alguien pagó por otro.
 */
export function groupBalances(expenses: Transaction[], settlements: Settlement[], members: Member[], currency: string = "ARS") {
  const balance = new Map(members.map((m) => [m.id, 0]));
  const add = (id: string, value: number) => {
    if (balance.has(id)) balance.set(id, (balance.get(id) ?? 0) + value);
  };
  for (const t of expenses) {
    if (t.type !== "egreso" || t.status !== "pagado" || t.currency !== currency || !t.paid_by) continue;
    for (const [id, value] of Object.entries(paidAmounts(t, members))) add(id, value);
    const shares = resolveShares(t, members);
    for (const m of members) add(m.id, -(t.amount * (shares[m.id] ?? 0)) / 100);
  }
  for (const s of settlements) {
    add(s.from_member, s.amount);
    add(s.to_member, -s.amount);
  }
  return balance;
}

export type Debt = { from: string; to: string; amount: number };

/** Quién le paga a quién para quedar a mano, con la menor cantidad de pagos. */
export function simplifyDebts(balance: Map<string, number>): Debt[] {
  const debtors = [...balance].filter(([, v]) => v < -0.5).map(([id, v]) => ({ id, v: -v }));
  const creditors = [...balance].filter(([, v]) => v > 0.5).map(([id, v]) => ({ id, v }));
  debtors.sort((a, b) => b.v - a.v);
  creditors.sort((a, b) => b.v - a.v);
  const debts: Debt[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].v, creditors[j].v);
    if (amount >= 1) debts.push({ from: debtors[i].id, to: creditors[j].id, amount: Math.round(amount) });
    debtors[i].v -= amount;
    creditors[j].v -= amount;
    if (debtors[i].v < 0.5) i++;
    if (creditors[j].v < 0.5) j++;
  }
  return debts;
}

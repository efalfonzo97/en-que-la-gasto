import type { Space } from "@/lib/data";
import type { Category, FixedExpense, Member, Transaction } from "@/lib/types";
import { resolveShares } from "@/lib/split";

/** Un movimiento visto desde las finanzas personales. */
export type LensTx = Transaction & {
  /** Importe completo del movimiento en su grupo. */
  fullAmount: number;
  /** true si amount es solo la parte del usuario de un gasto compartido. */
  isShare: boolean;
  /** Nombre del grupo, o null si es del espacio personal. */
  spaceName: string | null;
};

type Ctx = {
  spaces: Space[];
  /** id del usuario en su espacio personal. */
  personalMeId: string;
  membersBySpace: Map<string, Member[]>;
  /** Categoría personal con el mismo nombre, para agrupar todo junto. */
  categoryMap: Map<string, string>;
};

const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/**
 * Para cada categoría de un grupo, la categoría personal con el mismo nombre
 * (si existe), así "Comida" del Hogar y "Comida" personal se suman juntas.
 */
export function mapCategoriesToPersonal(all: (Category & { household_id: string })[], personalId: string) {
  const personalByName = new Map(all.filter((c) => c.household_id === personalId).map((c) => [`${c.kind}:${normalize(c.name)}`, c.id]));
  const map = new Map<string, string>();
  for (const c of all) {
    if (c.household_id === personalId) continue;
    const target = personalByName.get(`${c.kind}:${normalize(c.name)}`);
    if (target) map.set(c.id, target);
  }
  return map;
}

/**
 * Lo que le toca al usuario de los movimientos de todos sus espacios:
 * todo lo del espacio personal y, de cada grupo, sus ingresos y ahorros,
 * sus gastos propios y su parte de los compartidos.
 */
export function personalLens(transactions: Transaction[], ctx: Ctx): LensTx[] {
  const spaceById = new Map(ctx.spaces.map((s) => [s.id, s]));
  const out: LensTx[] = [];
  for (const t of transactions) {
    const space = spaceById.get(t.household_id);
    if (!space) continue;
    if (space.kind === "personal") {
      out.push({ ...t, fullAmount: t.amount, isShare: false, spaceName: null });
      continue;
    }
    const myId = space.meId;
    const base = {
      ...t,
      paid_by: t.paid_by === myId ? ctx.personalMeId : t.paid_by,
      for_member: ctx.personalMeId,
      shares: null,
      category_id: t.category_id ? (ctx.categoryMap.get(t.category_id) ?? t.category_id) : null,
      fullAmount: t.amount,
      spaceName: space.name,
    };
    if (t.type === "ingreso" || t.type === "transferencia") {
      if (t.paid_by === myId) out.push({ ...base, isShare: false });
      continue;
    }
    if (t.for_member === myId) {
      out.push({ ...base, isShare: false });
      continue;
    }
    if (t.for_member) continue;
    const pct = resolveShares(t, ctx.membersBySpace.get(space.id) ?? [])[myId] ?? 0;
    if (pct > 0) out.push({ ...base, amount: (t.amount * pct) / 100, isShare: true });
  }
  return out;
}

/** Los fijos de los grupos con el importe de la parte del usuario. */
export function personalFixed(fixed: FixedExpense[], spaces: Space[], membersBySpace: Map<string, Member[]>) {
  const spaceById = new Map(spaces.map((s) => [s.id, s]));
  const out: FixedExpense[] = [];
  for (const f of fixed) {
    const space = f.household_id ? spaceById.get(f.household_id) : undefined;
    if (!space) continue;
    if (space.kind === "personal") {
      out.push(f);
      continue;
    }
    const pct = resolveShares(f, membersBySpace.get(space.id) ?? [])[space.meId] ?? 0;
    if (pct > 0) out.push({ ...f, amount: (f.amount * pct) / 100 });
  }
  return out;
}

/** Cuánto le toca al usuario de lo compartido en cada grupo, en el mes (pagado, en pesos). */
export function sharesBySpace(lens: LensTx[]) {
  const totals = new Map<string, number>();
  for (const t of lens) {
    if (!t.spaceName || t.type !== "egreso" || t.status !== "pagado" || t.currency !== "ARS") continue;
    totals.set(t.spaceName, (totals.get(t.spaceName) ?? 0) + t.amount);
  }
  return [...totals.entries()].map(([name, total]) => ({ name, total }));
}

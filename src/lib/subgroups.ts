import type { Member, Shares } from "@/lib/types";

/** Una "parte" de la división: un subgrupo (Lai, Naty…) o una persona que va sola. */
export type Unit = { key: string; label: string; members: Member[] };
export type SplitMode = "persona" | "grupo";

const round2 = (n: number) => Math.round(n * 100) / 100;
const clean = (s: string | null | undefined) => (s ?? "").trim();

export function hasSubgroups(members: Member[]) {
  return members.some((m) => clean(m.subgroup) !== "");
}

/** Agrupa a las personas por subgrupo. Las que no tienen subgrupo quedan solas. */
export function unitsOf(members: Member[]): Unit[] {
  const units = new Map<string, Unit>();
  for (const m of members) {
    const sub = clean(m.subgroup);
    const key = sub ? `g:${sub.toLowerCase()}` : `m:${m.id}`;
    const unit = units.get(key) ?? { key, label: sub || m.name, members: [] };
    unit.members.push(m);
    units.set(key, unit);
  }
  return [...units.values()];
}

/**
 * Porcentaje de cada persona para un gasto entre los subgrupos elegidos.
 * "persona": todos los involucrados ponen lo mismo (un grupo de 3 paga más que uno de 2).
 * "grupo": cada subgrupo pone lo mismo y adentro se divide en partes iguales.
 */
export function sharesForUnits(units: Unit[], selected: string[], mode: SplitMode): Record<string, number> {
  const chosen = units.filter((u) => selected.includes(u.key));
  const result: Record<string, number> = {};
  for (const u of units) for (const m of u.members) result[m.id] = 0;
  const people = chosen.reduce((n, u) => n + u.members.length, 0);
  for (const u of chosen) {
    for (const m of u.members) {
      result[m.id] = round2(mode === "persona" ? 100 / people : 100 / chosen.length / u.members.length);
    }
  }
  return result;
}

/** Reconstruye qué subgrupos y qué modo tiene un gasto ya cargado. */
export function detectUnits(shares: Shares, units: Unit[]): { selected: string[]; mode: SplitMode | "manual" } {
  const all = units.map((u) => u.key);
  if (!shares) return { selected: all, mode: "persona" };
  const pct = (m: Member) => Number(shares[m.id] ?? 0);
  const selected = units.filter((u) => u.members.some((m) => pct(m) > 0)).map((u) => u.key);
  // Un subgrupo elegido a medias no se puede mostrar con esta vista.
  const partial = units.some((u) => selected.includes(u.key) && u.members.some((m) => pct(m) === 0));
  if (partial || selected.length === 0) return { selected: all, mode: "manual" };
  for (const mode of ["persona", "grupo"] as const) {
    const expected = sharesForUnits(units, selected, mode);
    if (Object.entries(expected).every(([id, v]) => Math.abs(v - Number(shares[id] ?? 0)) < 0.05)) return { selected, mode };
  }
  return { selected, mode: "manual" };
}

/** Suma los saldos de las personas por subgrupo. */
export function unitBalances(balance: Map<string, number>, units: Unit[]) {
  return new Map(units.map((u) => [u.key, u.members.reduce((s, m) => s + (balance.get(m.id) ?? 0), 0)]));
}

/** Quién del subgrupo figura al saldar: el usuario si es de ahí, si no alguien con cuenta. */
export function unitRepresentative(unit: Unit, meId: string) {
  return unit.members.find((m) => m.id === meId) ?? unit.members.find((m) => m.user_id) ?? unit.members[0];
}

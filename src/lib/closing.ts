import { shiftMonth } from "@/lib/format";

/**
 * Lo que pasa del mes anterior. Solo cuenta si la persona lo confirmó, para no
 * mostrar un disponible que no existe. La sugerencia es lo que había quedado
 * confirmado antes más el disponible del mes anterior.
 */
export function carryOver(closings: Map<string, number>, month: string, prevAvailable: number) {
  const prevMonth = shiftMonth(month, -1);
  const confirmed = closings.get(prevMonth);
  const suggested = Math.round((closings.get(shiftMonth(month, -2)) ?? 0) + prevAvailable);
  return { prevMonth, confirmed: confirmed ?? null, suggested };
}

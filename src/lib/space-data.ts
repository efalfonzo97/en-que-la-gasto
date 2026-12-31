import type { AppContext } from "@/lib/data";
import type { Category, FixedExpense, Member, Transaction } from "@/lib/types";
import {
  getCategoriesIn,
  getFixedExpensesIn,
  getMembersIn,
  getRangeTransactionsIn,
} from "@/lib/queries";
import { toMainCurrency } from "@/lib/currency";
import { mapCategoriesToPersonal, personalFixed, personalLens, type LensTx } from "@/lib/personal";

/**
 * Movimientos y fijos del espacio elegido entre start y next (exclusiva).
 * En el espacio personal junta lo que le toca al usuario de todos sus grupos.
 * `raw` son los movimientos tal cual, para saber qué fijos ya se pagaron.
 */
export async function loadSpaceData(ctx: AppContext, start: string, next: string) {
  if (!ctx.isPersonal) {
    const [transactions, fixed] = await Promise.all([
      getRangeTransactionsIn(ctx, [ctx.space.id], start, next),
      getFixedExpensesIn(ctx, [ctx.space.id]),
    ]);
    const lens = transactions.map((t) => ({ ...t, fullAmount: t.amount, isShare: false, spaceName: null })) as LensTx[];
    return {
      transactions: toMainCurrency(lens, mainCurrency(ctx), ctx.rates),
      raw: transactions,
      fixed,
      members: ctx.members,
      categories: ctx.categories,
    };
  }

  const ids = ctx.spaces.map((s) => s.id);
  const [raw, fixed, members, categories] = await Promise.all([
    getRangeTransactionsIn(ctx, ids, start, next),
    getFixedExpensesIn(ctx, ids),
    getMembersIn(ctx, ids),
    getCategoriesIn(ctx, ids),
  ]);
  const lens = lensFor(ctx, raw, members, categories);
  return {
    transactions: toMainCurrency(lens.transactions, mainCurrency(ctx), ctx.rates),
    raw,
    fixed: personalFixed(fixed, ctx.spaces, lens.membersBySpace) as FixedExpense[],
    members: [ctx.me] as Member[],
    categories: categories as Category[],
  };
}

/** Moneda de los totales: lo personal en pesos, cada grupo en la suya. */
export function mainCurrency(ctx: AppContext) {
  return ctx.isPersonal ? "ARS" : ctx.space.currency;
}

/** Arma la vista personal de una lista de movimientos de todos los espacios. */
export function lensFor(
  ctx: AppContext,
  raw: Transaction[],
  members: Member[],
  categories: (Category & { household_id: string })[],
) {
  const membersBySpace = new Map<string, Member[]>();
  for (const m of members) membersBySpace.set(m.household_id, [...(membersBySpace.get(m.household_id) ?? []), m]);
  const categoryMap = mapCategoriesToPersonal(categories, ctx.space.id);
  const transactions = personalLens(raw, {
    spaces: ctx.spaces,
    personalMeId: ctx.me.id,
    membersBySpace,
    categoryMap,
  });
  return { transactions, membersBySpace };
}

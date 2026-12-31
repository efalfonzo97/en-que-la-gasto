/** Cotizaciones de un espacio: cuánto vale 1 unidad de cada moneda en la moneda principal. */
export type Rates = Record<string, number>;

export const CURRENCIES = ["ARS", "USD", "BRL"] as const;
export const CURRENCY_SYMBOL: Record<string, string> = { ARS: "$", USD: "US$", BRL: "R$" };

/** Lee las cotizaciones guardadas, descartando valores inválidos. */
export function parseRates(raw: unknown): Rates {
  if (!raw || typeof raw !== "object") return {};
  const out: Rates = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) out[k] = n;
  }
  return out;
}

type Money = { amount: number; currency: string; fullAmount?: number };

/**
 * Pasa a la moneda principal los movimientos en otras monedas que tienen
 * cotización. Guarda el importe y la moneda originales para mostrarlos.
 * Los que no tienen cotización quedan como están (y no entran en los totales).
 */
export function toMainCurrency<T extends Money>(list: T[], main: string, rates: Rates): (T & { origAmount?: number; origCurrency?: string })[] {
  return list.map((t) => {
    if (t.currency === main) return t;
    const rate = rates[t.currency];
    if (!rate) return t;
    return {
      ...t,
      amount: t.amount * rate,
      ...(t.fullAmount !== undefined ? { fullAmount: t.fullAmount * rate } : {}),
      currency: main as T["currency"],
      origAmount: t.amount,
      origCurrency: t.currency,
    };
  });
}

"use client";

import { useState } from "react";
import { equalShares, formatPct } from "@/lib/split";
import { formatMoney } from "@/lib/format";
import { CURRENCY_SYMBOL } from "@/lib/currency";
import { parseAmount } from "@/lib/import";
import type { Member, Shares } from "@/lib/types";

type Props = {
  members: Member[];
  defaultShares: Shares;
  /** Importe cargado, para mostrar cuánto le toca a cada uno. */
  amount: number | null;
  currency?: string;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Reparto de un gasto compartido. Por defecto partes iguales; "Cambiar" permite poner otros %. */
export function SplitField({ members, defaultShares, amount, currency = "ARS" }: Props) {
  const [shares, setShares] = useState<Record<string, number>>(() =>
    defaultShares
      ? Object.fromEntries(members.map((m) => [m.id, Number(defaultShares[m.id] ?? 0)]))
      : equalShares(members),
  );
  const [editing, setEditing] = useState(Boolean(defaultShares));
  // Lo que se está escribiendo en un campo, para no reformatearlo mientras se tipea.
  const [draft, setDraft] = useState<{ id: string; field: "pct" | "amount"; text: string } | null>(null);
  const values = Object.values(shares);
  const isEqual = values.every((v) => Math.abs(v - values[0]) < 0.01);
  const total = values.reduce((s, v) => s + v, 0);

  /** Cambia el importe de una persona: el % sale de ese importe sobre el total. */
  function changeAmount(id: string, raw: string) {
    setDraft({ id, field: "amount", text: raw });
    if (!amount) return;
    const value = Math.max(0, parseNumber(raw));
    setPct(id, Math.min(100, Math.round((value / amount) * 100 * 10000) / 10000));
  }

  function change(id: string, raw: string) {
    setDraft({ id, field: "pct", text: raw });
    setPct(id, Math.min(100, Math.max(0, parseNumber(raw))));
  }

  function setPct(id: string, value: number) {
    if (members.length === 2) {
      const other = members.find((m) => m.id !== id)!;
      setShares({ [id]: value, [other.id]: Math.round((100 - value) * 10000) / 10000 });
    } else {
      setShares({ ...shares, [id]: value });
    }
  }

  if (members.length < 2) return null;

  return (
    <div className="space-y-2 rounded-xl border border-border p-3">
      <input type="hidden" name="shares" value={isEqual ? "" : JSON.stringify(shares)} />
      <div className="flex items-center justify-between">
        <span className="label mb-0">Reparto</span>
        {editing ? (
          <button type="button" className="text-sm text-accent" onClick={() => { setShares(equalShares(members)); setEditing(false); }}>
            Volver a partes iguales
          </button>
        ) : (
          <button type="button" className="text-sm text-accent" onClick={() => setEditing(true)}>
            Cambiar importes o %
          </button>
        )}
      </div>
      <ul className="space-y-1.5 text-sm">
        {members.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-2">
            <span className="font-medium">{m.name}</span>
            <span className="flex items-center gap-2 tabular-nums">
              {editing && amount ? (
                <span className="flex items-center gap-1">
                  <span className="text-muted">{CURRENCY_SYMBOL[currency] ?? "$"}</span>
                  <input
                    className="input w-24 py-1 text-right"
                    inputMode="decimal"
                    aria-label={`Importe de ${m.name}`}
                    value={
                      draft?.id === m.id && draft.field === "amount"
                        ? draft.text
                        : formatPlain((amount * (shares[m.id] ?? 0)) / 100)
                    }
                    onChange={(e) => changeAmount(m.id, e.target.value)}
                    onFocus={(e) => e.target.select()}
                    onBlur={() => setDraft(null)}
                  />
                </span>
              ) : amount ? (
                <span className="text-muted">{formatMoney((amount * (shares[m.id] ?? 0)) / 100, currency)}</span>
              ) : null}
              {editing ? (
                <span className="flex items-center gap-1">
                  <input
                    className="input w-20 py-1 text-right"
                    inputMode="decimal"
                    aria-label={`Porcentaje de ${m.name}`}
                    value={draft?.id === m.id && draft.field === "pct" ? draft.text : formatPct(shares[m.id] ?? 0)}
                    onChange={(e) => change(m.id, e.target.value)}
                    onFocus={(e) => e.target.select()}
                    onBlur={() => setDraft(null)}
                  />
                  %
                </span>
              ) : (
                <span>{formatPct(shares[m.id] ?? 0)}%</span>
              )}
            </span>
          </li>
        ))}
      </ul>
      {editing && Math.abs(total - 100) > 0.5 && (
        <p className="text-xs text-danger">
          Tiene que sumar 100% (ahora suma {formatPct(Math.round(total * 100) / 100)}%)
          {amount ? `: ${total < 100 ? "faltan" : "sobran"} ${formatMoney(Math.abs((amount * (100 - total)) / 100), currency)}` : ""}.
        </p>
      )}
    </div>
  );
}

/** Lee "1.234,5", "1.500" o "1234.5" como número. */
function parseNumber(raw: string) {
  return parseAmount(raw) ?? 0;
}

/** Importe sin símbolo para el campo editable, con coma decimal si hace falta. */
function formatPlain(n: number) {
  const r = round2(n);
  return Number.isInteger(r) ? String(r) : r.toFixed(2).replace(".", ",");
}

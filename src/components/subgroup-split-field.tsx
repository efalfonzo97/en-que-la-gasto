"use client";

import { useMemo, useState } from "react";
import { formatMoney } from "@/lib/format";
import { detectUnits, sharesForUnits, unitsOf } from "@/lib/subgroups";
import { SplitField } from "@/components/split-field";
import type { Member, Shares } from "@/lib/types";

type Props = {
  members: Member[];
  defaultShares: Shares;
  amount: number | null;
  currency: string;
};

/** División de un gasto entre los subgrupos del grupo (Lai, Naty, Luci…). */
export function SubgroupSplitField({ members, defaultShares, amount, currency }: Props) {
  const units = useMemo(() => unitsOf(members), [members]);
  const initial = useMemo(() => detectUnits(defaultShares, units), [defaultShares, units]);
  const [selected, setSelected] = useState<string[]>(initial.selected);
  // Entre subgrupos siempre se divide por persona, para que sea parejo para todos.
  const [manual, setManual] = useState(initial.mode !== "persona");

  if (manual) {
    return (
      <div className="space-y-2">
        <SplitField members={members} defaultShares={defaultShares} amount={amount} currency={currency} />
        <button type="button" className="text-sm text-accent" onClick={() => setManual(false)}>
          Dividir por subgrupos
        </button>
      </div>
    );
  }

  const shares = sharesForUnits(units, selected, "persona");
  const allEqual = selected.length === units.length;
  const toggle = (key: string) =>
    setSelected((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]));
  const unitPct = (key: string) =>
    units.find((u) => u.key === key)!.members.reduce((s, m) => s + (shares[m.id] ?? 0), 0);

  return (
    <div className="space-y-3 rounded-xl border border-border p-3">
      <input type="hidden" name="shares" value={allEqual ? "" : JSON.stringify(shares)} />
      <div className="flex items-center justify-between">
        <span className="label mb-0">¿Entre quiénes?</span>
        <button type="button" className="text-sm text-accent" onClick={() => setManual(true)}>
          Poner % a mano
        </button>
      </div>
      <ul className="space-y-1.5 text-sm">
        {units.map((u) => {
          const on = selected.includes(u.key);
          const pct = on ? unitPct(u.key) : 0;
          return (
            <li key={u.key}>
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" className="h-4 w-4" checked={on} onChange={() => toggle(u.key)} />
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{u.label}</span>
                  {u.members.length > 1 && <span className="text-muted"> · {u.members.length} personas</span>}
                </span>
                {on && amount ? <span className="tabular-nums text-muted">{formatMoney((amount * pct) / 100, currency)}</span> : null}
              </label>
            </li>
          );
        })}
      </ul>
      {selected.length === 0 ? (
        <p className="text-xs text-danger">Elegí al menos un subgrupo.</p>
      ) : (
        <p className="text-xs text-muted">Se divide por persona: cada uno pone lo mismo, así un grupo de 3 pone más que uno de 2.</p>
      )}
    </div>
  );
}

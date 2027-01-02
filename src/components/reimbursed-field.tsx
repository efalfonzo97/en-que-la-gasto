"use client";

import { useState } from "react";
import type { Member } from "@/lib/types";

type Props = {
  members: Member[];
  payerId: string;
  defaultValue: string[];
};

/** En un gasto compartido, quiénes ya le pasaron su parte a quien pagó. */
export function ReimbursedField({ members, payerId, defaultValue }: Props) {
  const others = members.filter((m) => m.id !== payerId);
  const [selected, setSelected] = useState<string[]>(defaultValue);
  const chosen = selected.filter((id) => others.some((m) => m.id === id));
  const all = others.length > 0 && chosen.length === others.length;

  if (others.length === 0) return null;

  const toggle = (id: string) => setSelected((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  return (
    <div className="space-y-2 rounded-xl border border-border p-3">
      {chosen.map((id) => (
        <input key={id} type="hidden" name="reimbursed" value={id} />
      ))}
      <div className="flex items-center justify-between gap-2">
        <span className="label mb-0">¿Ya te pasaron su parte?</span>
        <button
          type="button"
          className="text-sm text-accent"
          onClick={() => setSelected(all ? [] : others.map((m) => m.id))}
        >
          {all ? "Nadie" : "Todos"}
        </button>
      </div>
      <ul className="flex flex-wrap gap-2">
        {others.map((m) => (
          <li key={m.id}>
            <label className="chip cursor-pointer">
              <input type="checkbox" className="sr-only" checked={chosen.includes(m.id)} onChange={() => toggle(m.id)} />
              {m.name}
            </label>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">
        Quienes marques figuran poniendo su parte y no quedan debiendo nada por este gasto.
      </p>
    </div>
  );
}

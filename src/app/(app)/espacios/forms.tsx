"use client";

import { useActionState, useState } from "react";
import { createGroup, joinGroup, type SpaceFormState } from "./actions";

const KINDS = [
  { value: "hogar", label: "Hogar" },
  { value: "viaje", label: "Viaje" },
  { value: "otro", label: "Otro" },
];

export function CreateGroupForm() {
  const [state, action, pending] = useActionState<SpaceFormState, FormData>(createGroup, {});
  const [kind, setKind] = useState("viaje");
  return (
    <form action={action} className="card space-y-3">
      <h2 className="font-semibold">Crear grupo compartido</h2>
      <div>
        <label className="label" htmlFor="group-name">Nombre</label>
        <input className="input" id="group-name" name="name" placeholder="Brasil" required />
      </div>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="label">Tipo</legend>
        {KINDS.map((k) => (
          <label key={k.value} className="chip cursor-pointer">
            <input type="radio" name="kind" value={k.value} checked={kind === k.value} onChange={() => setKind(k.value)} className="sr-only" />
            {k.label}
          </label>
        ))}
      </fieldset>
      <div>
        <label className="label" htmlFor="group-currency">Moneda principal</label>
        <select className="input" id="group-currency" name="currency" defaultValue="ARS">
          <option value="ARS">Pesos</option>
          <option value="BRL">Reales</option>
          <option value="USD">Dólares</option>
        </select>
      </div>
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      <button className="btn w-full" disabled={pending}>Crear grupo</button>
    </form>
  );
}

export function JoinGroupForm() {
  const [state, action, pending] = useActionState<SpaceFormState, FormData>(joinGroup, {});
  return (
    <form action={action} className="card space-y-3">
      <h2 className="font-semibold">Unirme con un código</h2>
      <div>
        <label className="label" htmlFor="join-code">Código que te pasaron</label>
        <input className="input uppercase" id="join-code" name="code" required autoCapitalize="characters" />
      </div>
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      <button className="btn-ghost w-full" disabled={pending}>Unirme</button>
    </form>
  );
}

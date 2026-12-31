"use client";

import { useActionState } from "react";
import { startProfile, type OnboardingState } from "./actions";

export function StartProfileForm() {
  const [state, action, pending] = useActionState<OnboardingState, FormData>(startProfile, {});
  return (
    <form action={action} className="card space-y-3">
      <div>
        <label className="label" htmlFor="me">Tu nombre</label>
        <input className="input" id="me" name="me" required />
      </div>
      <div>
        <label className="label" htmlFor="code">Código de un grupo (opcional)</label>
        <input className="input uppercase" id="code" name="code" autoCapitalize="characters" />
        <p className="mt-1 text-xs text-muted">Si alguien te pasó un código, ponelo para sumarte a su grupo. Si no, dejalo vacío.</p>
      </div>
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      <button className="btn w-full" disabled={pending}>Empezar</button>
    </form>
  );
}

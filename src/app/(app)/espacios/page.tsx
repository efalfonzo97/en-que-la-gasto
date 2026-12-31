import { getContext } from "@/lib/data";
import type { SpaceKind } from "@/lib/types";
import { selectSpace } from "./actions";
import { CreateGroupForm, JoinGroupForm } from "./forms";

const KIND_LABEL: Record<SpaceKind, string> = { personal: "Solo vos ves esto", hogar: "Hogar", viaje: "Viaje", otro: "Grupo" };

export default async function SpacesPage({ searchParams }: PageProps<"/espacios">) {
  const params = await searchParams;
  const ctx = await getContext();
  const personal = ctx.spaces.filter((s) => s.kind === "personal");
  const groups = ctx.spaces.filter((s) => s.kind !== "personal");
  const created = params.creado ? ctx.space : null;

  const row = (s: (typeof ctx.spaces)[number]) => {
    const active = s.id === ctx.space.id;
    return (
      <li key={s.id}>
        <form action={selectSpace}>
          <input type="hidden" name="id" value={s.id} />
          <button
            className={`flex w-full items-center gap-3 rounded-2xl border bg-surface p-3.5 text-left ${active ? "border-2 border-accent" : "border-border"}`}
            aria-current={active ? "true" : undefined}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent">
              {(s.kind === "personal" ? s.myName : s.name).charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{s.kind === "personal" ? "Mis finanzas" : s.name}</span>
              <span className="block truncate text-sm text-muted">
                {KIND_LABEL[s.kind]}
                {s.kind !== "personal" && s.role === "admin" ? " · administrás" : ""}
              </span>
            </span>
            {active && <span className="text-accent" aria-hidden>✓</span>}
          </button>
        </form>
      </li>
    );
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">¿Qué querés ver?</h1>

      {created && created.kind !== "personal" && (
        <section className="card space-y-2 bg-accent-soft">
          <h2 className="font-semibold">Listo. Compartí este código</h2>
          <p className="font-mono text-3xl font-bold tracking-widest text-accent">{created.invite_code}</p>
          <p className="text-sm text-muted">
            Quien entre a la app con este código se suma a {created.name} y puede cargar gastos. Sus finanzas personales siguen siendo solo suyas.
          </p>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">Personal</h2>
        <ul className="space-y-2">{personal.map(row)}</ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">Compartidos</h2>
        {groups.length === 0 ? (
          <p className="text-sm text-muted">Todavía no estás en ningún grupo.</p>
        ) : (
          <ul className="space-y-2">{groups.map(row)}</ul>
        )}
      </section>

      <CreateGroupForm />
      <JoinGroupForm />
    </div>
  );
}

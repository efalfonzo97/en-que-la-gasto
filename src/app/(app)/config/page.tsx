import Link from "next/link";
import { getContext, spaceLabel } from "@/lib/data";
import {
  saveAccount,
  saveCategory,
  toggleAccountArchived,
  toggleCategoryArchived,
  updateHousehold,
  updateMember,
  saveRates,
  addPerson,
} from "../actions";
import { CURRENCIES, CURRENCY_SYMBOL } from "@/lib/currency";
import { CURRENCY_NAMES } from "@/lib/format";

export default async function SettingsPage({ searchParams }: PageProps<"/config">) {
  const params = await searchParams;
  const ctx = await getContext();
  const pendingInvite = ctx.members.some((m) => !m.user_id);
  const main = ctx.isPersonal ? "ARS" : ctx.space.currency;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Ajustes</h1>
        <p className="text-sm text-muted">De {ctx.isPersonal ? "tus finanzas personales" : spaceLabel(ctx.space)}</p>
      </div>
      {typeof params.error === "string" && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">{params.error}</p>}

      {!ctx.isPersonal && (
      <section className="card space-y-3">
        <h2 className="font-semibold">Grupo</h2>
        <form action={updateHousehold} className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1">
            <label className="label" htmlFor="group-name">Nombre</label>
            <input className="input" id="group-name" name="name" defaultValue={ctx.household.name} />
          </div>
          <div className="w-32">
            <label className="label" htmlFor="group-currency">Moneda</label>
            <select className="input" id="group-currency" name="currency" defaultValue={ctx.space.currency}>
              <option value="ARS">Pesos</option>
              <option value="BRL">Reales</option>
              <option value="USD">Dólares</option>
            </select>
          </div>
          <button className="btn-ghost">Guardar</button>
        </form>
        <p className="text-xs text-muted">Los totales del grupo se hacen en esta moneda. Al cargar un gasto se puede elegir otra.</p>
        <div className="rounded-xl bg-accent-soft p-3 text-sm">
          Código para invitar: <b className="font-mono text-base tracking-widest">{ctx.household.invite_code}</b>
          <p className="text-muted">
            {pendingInvite
              ? "Falta que alguien se sume: crea su cuenta y pone este código."
              : "Quien quiera sumarse crea su cuenta y pone este código."}
          </p>
        </div>
      </section>
      )}

      <section className="card space-y-3">
        <h2 className="font-semibold">{ctx.isPersonal ? "Tu ingreso" : "Ingresos de cada uno"}</h2>
        <p className="text-sm text-muted">Se usa cuando en el mes no hay un ingreso cargado.</p>
        {ctx.members.map((m) => (
          <form key={m.id} action={updateMember} className="flex items-end gap-2">
            <input type="hidden" name="id" value={m.id} />
            <div className="flex-1">
              <label className="label" htmlFor={`name-${m.id}`}>Nombre</label>
              <input className="input" id={`name-${m.id}`} name="name" defaultValue={m.name} />
            </div>
            <div className="flex-1">
              <label className="label" htmlFor={`inc-${m.id}`}>Ingreso mensual</label>
              <input
                className="input"
                id={`inc-${m.id}`}
                name="monthly_income"
                inputMode="decimal"
                defaultValue={Number(m.monthly_income) ? String(m.monthly_income) : ""}
              />
            </div>
            {!ctx.isPersonal && (
              <div className="w-24">
                <label className="label" htmlFor={`sub-${m.id}`}>Subgrupo</label>
                <input className="input" id={`sub-${m.id}`} name="subgroup" placeholder="Ej: Lai" defaultValue={m.subgroup ?? ""} />
              </div>
            )}
            <button className="btn-ghost">✓</button>
          </form>
        ))}
        {!ctx.isPersonal && (
          <>
            <p className="text-xs text-muted">
              Subgrupo: quienes tienen el mismo (por ejemplo, &quot;Lai&quot; para una pareja) se dividen los gastos como un grupo.
              Al cargar un gasto elegís qué subgrupos participan.
            </p>
            <form action={addPerson} className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
              <div className="min-w-0 flex-1">
                <label className="label" htmlFor="new-person">Sumar persona sin cuenta</label>
                <input className="input" id="new-person" name="name" placeholder="Nombre" required />
              </div>
              <div className="w-24">
                <label className="label" htmlFor="new-sub">Subgrupo</label>
                <input className="input" id="new-sub" name="subgroup" placeholder="Ej: Naty" />
              </div>
              <button className="btn-ghost">Sumar</button>
            </form>
            <p className="text-xs text-muted">Si después crea su cuenta y entra con el código usando el mismo nombre, queda unida a sus gastos.</p>
          </>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Cotizaciones</h2>
        <p className="text-sm text-muted">
          Para que los movimientos en otras monedas entren en los totales y en las cuentas, pasados a {CURRENCY_NAMES[main]}.
          Vacío = esa moneda no entra.
        </p>
        <form action={saveRates} className="space-y-2">
          {CURRENCIES.filter((c) => c !== main).map((c) => (
            <div key={c} className="flex items-center gap-2 text-sm">
              <label htmlFor={`rate-${c}`} className="w-16 shrink-0">1 {CURRENCY_SYMBOL[c]} =</label>
              <input
                className="input flex-1"
                id={`rate-${c}`}
                name={`rate_${c}`}
                inputMode="decimal"
                defaultValue={ctx.rates[c] ? String(ctx.rates[c]).replace(".", ",") : ""}
              />
              <span className="w-10 shrink-0 text-muted">{CURRENCY_SYMBOL[main]}</span>
            </div>
          ))}
          <button className="btn-ghost w-full">Guardar cotizaciones</button>
        </form>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Categorías</h2>
        <ul className="space-y-2">
          {ctx.categories.map((c) => (
            <li key={c.id} className={c.archived ? "opacity-50" : ""}>
              <form action={saveCategory} className="flex items-center gap-2">
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="kind" value={c.kind} />
                <input className="input w-14 px-1 text-center text-xl" name="emoji" defaultValue={c.emoji} aria-label="Emoji" />
                <input className="input flex-1" name="name" defaultValue={c.name} aria-label="Nombre" />
                {c.kind === "egreso" && (
                  <label className="flex items-center gap-1 text-xs text-muted" title="Esencial">
                    <input type="checkbox" name="essential" defaultChecked={c.essential} />
                    Esencial
                  </label>
                )}
                <button className="btn-ghost px-3" aria-label="Guardar">✓</button>
              </form>
              <form action={toggleCategoryArchived} className="text-right">
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="archived" value={String(c.archived)} />
                <button className="text-xs text-muted underline">{c.archived ? "Volver a usar" : "Archivar"}</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={saveCategory} className="flex items-center gap-2 border-t border-border pt-3">
          <input className="input w-14 px-1 text-center text-xl" name="emoji" placeholder="🆕" aria-label="Emoji" />
          <input className="input flex-1" name="name" placeholder="Nueva categoría" aria-label="Nombre" required />
          <select name="kind" className="input w-28" aria-label="Tipo">
            <option value="egreso">Gasto</option>
            <option value="ingreso">Ingreso</option>
          </select>
          <button className="btn px-3" aria-label="Agregar">+</button>
        </form>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Medios de pago</h2>
        <ul className="space-y-1 text-sm">
          {ctx.accounts.map((a) => (
            <li key={a.id} className={`flex items-center justify-between ${a.archived ? "opacity-50" : ""}`}>
              <span>{a.name} <span className="text-muted">({a.currency})</span></span>
              <form action={toggleAccountArchived}>
                <input type="hidden" name="id" value={a.id} />
                <input type="hidden" name="archived" value={String(a.archived)} />
                <button className="text-xs text-muted underline">{a.archived ? "Volver a usar" : "Archivar"}</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={saveAccount} className="flex gap-2 border-t border-border pt-3">
          <input className="input flex-1" name="name" placeholder="Nuevo medio de pago" required aria-label="Nombre" />
          <select name="currency" className="input w-24" aria-label="Moneda">
            <option value="ARS">ARS</option>
            <option value="USD">USD</option>
            <option value="BRL">BRL</option>
          </select>
          <button className="btn px-3" aria-label="Agregar">+</button>
        </form>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">Importar desde Excel</h2>
        <p className="text-sm text-muted">Pasa los movimientos y los gastos fijos de la hoja Cuentas.</p>
        <Link href="/config/importar" className="btn-ghost w-full">Importar Excel</Link>
      </section>

    </div>
  );
}

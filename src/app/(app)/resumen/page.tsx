import Link from "next/link";
import { getContext, spaceLabel } from "@/lib/data";
import { CURRENCY_NAMES, currentMonth, formatMoney, isMonth, monthLabel, monthRange, shiftMonth } from "@/lib/format";
import { categoryBreakdown, monthSummary } from "@/lib/summary";
import { loadSpaceData } from "@/lib/space-data";
import { withQuery } from "@/lib/view";

const RANGES = [3, 6, 12];
const SHORT = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

function monthsBetween(from: string, to: string) {
  const list: string[] = [];
  for (let m = from; m <= to && list.length < 36; m = shiftMonth(m, 1)) list.push(m);
  return list;
}

export default async function SummaryPage({ searchParams }: PageProps<"/resumen">) {
  const params = await searchParams;
  const ctx = await getContext();
  const custom = isMonth(params.desde) && isMonth(params.hasta) && params.desde <= params.hasta;
  const count = RANGES.includes(Number(params.m)) ? Number(params.m) : 6;
  const last = custom ? (params.hasta as string) : currentMonth();
  const first = custom ? (params.desde as string) : shiftMonth(last, -(count - 1));
  const months = monthsBetween(first, last);
  // Lo personal se suma en pesos; cada grupo, en su moneda.
  const cur = ctx.isPersonal ? "ARS" : ctx.space.currency;
  const money = (v: number) => formatMoney(v, cur);

  const data = await loadSpaceData(ctx, monthRange(first).start, monthRange(months[months.length - 1]).next);
  const rows = months.map((m) => {
    const { start, next } = monthRange(m);
    const list = data.transactions.filter((t) => t.date >= start && t.date < next);
    const s = monthSummary(list, [], data.members, data.categories, null, cur);
    return { month: m, income: s.income, spent: s.spent, saved: s.saved, result: s.income - s.spent, list };
  });
  const totals = rows.reduce(
    (acc, r) => ({ income: acc.income + r.income, spent: acc.spent + r.spent, saved: acc.saved + r.saved }),
    { income: 0, spent: 0, saved: 0 },
  );
  const savingRate = totals.income > 0 ? Math.round((totals.saved / totals.income) * 100) : null;
  const max = Math.max(1, ...rows.map((r) => Math.max(r.income, r.spent)));

  // Lo que fueron juntando: ingresos menos egresos, acumulado mes a mes.
  const cumulative = rows.map((_, i) => rows.slice(0, i + 1).reduce((sum, r) => sum + r.result, 0));
  const acc = cumulative[cumulative.length - 1] ?? 0;
  const cMin = Math.min(0, ...cumulative);
  const cMax = Math.max(1, ...cumulative);
  const W = 320;
  const H = 100;
  const points = cumulative
    .map((v, i) => {
      const x = rows.length === 1 ? W / 2 : 10 + (i * (W - 20)) / (rows.length - 1);
      const y = H - 8 - ((v - cMin) / (cMax - cMin || 1)) * (H - 16);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  // Oportunidades: el último mes contra el promedio de los anteriores, por categoría.
  const opportunities: { text: string; good: boolean }[] = [];
  if (rows.length >= 2) {
    const lastRow = rows[rows.length - 1];
    const before = rows.slice(0, -1);
    const lastCats = categoryBreakdown(lastRow.list, data.categories, "egreso", cur).rows;
    const avg = new Map<string, { name: string; total: number }>();
    for (const r of before) {
      for (const c of categoryBreakdown(r.list, data.categories, "egreso", cur).rows) {
        const cur = avg.get(c.id) ?? { name: c.name, total: 0 };
        avg.set(c.id, { name: c.name, total: cur.total + c.total / before.length });
      }
    }
    for (const c of lastCats) {
      const base = avg.get(c.id)?.total ?? 0;
      if (base > 0 && c.total > base * 1.2 && c.total - base > (cur === "ARS" ? 10000 : 20))
        opportunities.push({ text: `${c.name} subió ${Math.round((c.total / base - 1) * 100)}% contra el promedio (${money(c.total)} contra ${money(base)}).`, good: false });
    }
    for (const [id, b] of avg) {
      const now = lastCats.find((c) => c.id === id)?.total ?? 0;
      if (b.total > (cur === "ARS" ? 10000 : 20) && now < b.total * 0.85)
        opportunities.push({ text: `${b.name} bajó ${Math.round((1 - now / b.total) * 100)}% contra el promedio.`, good: true });
    }
    if (lastRow.income > 0 && lastRow.spent / lastRow.income > 0.9)
      opportunities.unshift({ text: `En ${monthLabel(lastRow.month).toLowerCase()} se fue el ${Math.round((lastRow.spent / lastRow.income) * 100)}% del ingreso en gastos.`, good: false });
  }

  const short = (m: string) => SHORT[Number(m.slice(5)) - 1];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Resumen general</h1>
        <p className="text-sm text-muted">
          {spaceLabel(ctx.space)} · {monthLabel(first)} a {monthLabel(last)}
        </p>
      </div>

      <nav className="flex flex-wrap gap-2 text-sm" aria-label="Período">
        {RANGES.map((r) => (
          <Link
            key={r}
            href={withQuery("/resumen", { m: String(r) })}
            aria-current={!custom && count === r ? "true" : undefined}
            className={`rounded-full px-3.5 py-1.5 ${!custom && count === r ? "bg-accent font-semibold text-white dark:text-black" : "border border-border bg-surface"}`}
          >
            {r} meses
          </Link>
        ))}
      </nav>
      <form className="card grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
        <div>
          <label className="label" htmlFor="desde">Desde</label>
          <input className="input" type="month" id="desde" name="desde" defaultValue={first} />
        </div>
        <div>
          <label className="label" htmlFor="hasta">Hasta</label>
          <input className="input" type="month" id="hasta" name="hasta" defaultValue={last} />
        </div>
        <button className="btn-ghost">Ver</button>
      </form>

      <section className="card space-y-3">
        <h2 className="text-sm font-semibold">En {rows.length === 1 ? "este mes" : `estos ${rows.length} meses`}</h2>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-emerald-50 p-2.5 dark:bg-emerald-950/40">
            <span className="block text-xs text-muted">Ingresos</span>
            <span className="block truncate font-bold tabular-nums text-income">{money(totals.income)}</span>
          </div>
          <div className="rounded-xl bg-red-50 p-2.5 dark:bg-red-950/40">
            <span className="block text-xs text-muted">Egresos</span>
            <span className="block truncate font-bold tabular-nums text-danger">{money(totals.spent)}</span>
          </div>
          <div className="rounded-xl bg-blue-50 p-2.5 dark:bg-blue-950/40">
            <span className="block text-xs text-muted">Ahorro</span>
            <span className="block truncate font-bold tabular-nums text-blue-700 dark:text-blue-300">{money(totals.saved)}</span>
          </div>
          <div className="rounded-xl bg-background p-2.5">
            <span className="block text-xs text-muted">Ahorraste</span>
            <span className="block font-bold">{savingRate === null ? "—" : `${savingRate}% del ingreso`}</span>
          </div>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="text-sm font-semibold">Ingresos y egresos por mes</h2>
        <div className="flex items-end justify-between gap-1 overflow-x-auto" role="img" aria-label="Barras de ingresos y egresos por mes">
          {rows.map((r) => (
            <div key={r.month} className="flex min-w-6 flex-1 flex-col items-center gap-1">
              <div className="flex h-32 items-end gap-0.5">
                <div className="w-2.5 rounded-t bg-[#2ea89a]" style={{ height: `${(r.income / max) * 100}%` }} />
                <div className="w-2.5 rounded-t bg-[#e5484d]" style={{ height: `${(r.spent / max) * 100}%` }} />
              </div>
              <span className="text-xs text-muted">{short(r.month)}</span>
            </div>
          ))}
        </div>
        <div className="flex gap-4 text-xs text-muted">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#2ea89a]" />Ingresos</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#e5484d]" />Egresos</span>
        </div>
      </section>

      <section className="card space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold">Lo que fueron juntando</h2>
          <span className={`text-sm font-semibold tabular-nums ${acc < 0 ? "text-danger" : "text-income"}`}>
            {acc >= 0 ? "+ " : ""}
            {money(acc)}
          </span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-28 w-full" role="img" aria-label="Ingresos menos egresos acumulados mes a mes">
          <polyline points={points} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        <p className="text-xs text-muted">Ingresos menos egresos, sumados mes a mes.</p>
      </section>

      <section className="card overflow-x-auto">
        <h2 className="mb-2 text-sm font-semibold">Mes a mes</h2>
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="text-xs text-muted">
              <th className="py-1 text-left font-normal">Mes</th>
              <th className="py-1 text-right font-normal">Ingresos</th>
              <th className="py-1 text-right font-normal">Egresos</th>
              <th className="py-1 text-right font-normal">Ahorro</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.month}>
                <td className="py-2">
                  <Link href={withQuery("/movimientos", { p: "mes", f: `${r.month}-01` })} className="font-semibold text-accent">
                    {short(r.month)} {r.month.slice(2, 4)}
                  </Link>
                </td>
                <td className="py-2 text-right text-income">{money(r.income)}</td>
                <td className="py-2 text-right">{money(r.spent)}</td>
                <td className="py-2 text-right text-blue-700 dark:text-blue-300">{money(r.saved)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card space-y-2">
        <h2 className="text-sm font-semibold">Oportunidades</h2>
        {opportunities.length === 0 ? (
          <p className="text-sm text-muted">
            {rows.length < 2 ? "Elegí al menos dos meses para comparar." : "Nada fuera de lo común en el último mes."}
          </p>
        ) : (
          <ul className="space-y-2 text-sm">
            {opportunities.map((o, i) => (
              <li key={i} className="flex gap-2">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${o.good ? "bg-[#2ea89a]" : "bg-[#d97706]"}`} aria-hidden />
                <span>{o.text}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="text-xs text-muted">Los totales van en {CURRENCY_NAMES[cur] ?? cur}; los movimientos en otras monedas no entran.</p>
    </div>
  );
}

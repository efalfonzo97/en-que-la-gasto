import Link from "next/link";
import { getContext, spaceLabel } from "@/lib/data";
import { CURRENCY_NAMES, currentMonth, formatCompact, formatMoney, isMonth, monthLabel, monthRange, shiftMonth } from "@/lib/format";
import {
  fixedStatus,
  getAllTransactions,
  getBudgets,
  getClosings,
  getContributions,
  getProjectsIn,
  getSavingsUntil,
  getSettlements,
} from "@/lib/queries";
import { budgetRows } from "@/lib/budgets";
import { formatMonths } from "@/lib/emergency";
import { loadEmergency } from "@/lib/emergency-data";
import { BudgetList } from "@/components/budget-list";
import { projectProgress } from "@/lib/projects";
import { monthSummary } from "@/lib/summary";
import { withQuery } from "@/lib/view";
import { loadSpaceData, lensFor, mainCurrency } from "@/lib/space-data";
import { toMainCurrency } from "@/lib/currency";
import { sharesBySpace } from "@/lib/personal";
import { groupBalances, simplifyDebts } from "@/lib/balances";
import { EyeButton } from "@/components/eye-button";
import { hasSubgroups, unitBalances, unitRepresentative, unitsOf } from "@/lib/subgroups";
import { carryOver } from "@/lib/closing";
import { getMembersIn, getCategoriesIn } from "@/lib/queries";
import { MonthPicker } from "@/components/month-picker";
import { Donut } from "@/components/donut";
import { Gauge } from "@/components/gauge";
import { confirmClosing, settleUp } from "./espacios/actions";

const FLOW_COLORS = { gastos: "#e5484d", pendientes: "#d97706", ahorros: "#3b82f6", disponible: "#2ea89a" };
const MEMBER_COLORS = ["#2ea89a", "#8b5cf6", "#3b82f6", "#d97706", "#e5484d"];
const PROJECT_COLORS = ["#3b82f6", "#8b5cf6", "#2ea89a", "#d97706"];
const MAX_HOME_PROJECTS = 4;

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const params = await searchParams;
  const month = isMonth(params.mes) ? params.mes : currentMonth();
  const prevMonth = shiftMonth(month, -1);
  const ctx = await getContext();
  const personal = ctx.isPersonal;
  const { start } = monthRange(month);
  const prevStart = monthRange(prevMonth).start;
  const { next } = monthRange(month);
  const savingSpaces = personal ? ctx.spaces.map((s) => s.id) : [ctx.space.id];
  // Lo personal se suma en pesos; cada grupo, en su moneda.
  const cur = mainCurrency(ctx);
  const money = (v: number) => formatMoney(v, cur);

  const [data, allProjects, budgetData, emergency, closingData, savingsRaw, groupExpenses, settlementData] = await Promise.all([
    loadSpaceData(ctx, prevStart, next),
    getProjectsIn(ctx, personal ? ctx.spaces.map((s) => s.id) : [ctx.space.id]),
    getBudgets(ctx),
    loadEmergency(ctx),
    getClosings(ctx, ctx.space.id),
    getSavingsUntil(ctx, savingSpaces, next),
    personal || ctx.members.length < 2 ? Promise.resolve([]) : getAllTransactions(ctx),
    personal || ctx.members.length < 2 ? Promise.resolve({ ready: false, settlements: [] }) : getSettlements(ctx),
  ]);

  const transactions = data.transactions.filter((t) => t.date >= start);
  const prevTransactions = data.transactions.filter((t) => t.date < start);
  const rawMonth = data.raw.filter((t) => t.date >= start);
  const s = monthSummary(transactions, fixedStatus(data.fixed, rawMonth), data.members, data.categories, null, cur);
  const prev = monthSummary(prevTransactions, [], data.members, data.categories, null, cur);

  // Ahorrado en total (proyectos y ahorros sin proyecto), en pesos, hasta fin de este mes.
  let savedTotal = 0;
  if (personal) {
    const ids = ctx.spaces.map((sp) => sp.id);
    const [members, categories] = await Promise.all([getMembersIn(ctx, ids), getCategoriesIn(ctx, ids)]);
    savedTotal = toMainCurrency(lensFor(ctx, savingsRaw, members, categories).transactions, cur, ctx.rates)
      .filter((t) => t.currency === cur)
      .reduce((sum, t) => sum + t.amount, 0);
  } else {
    savedTotal = toMainCurrency(savingsRaw, cur, ctx.rates).filter((t) => t.currency === cur).reduce((sum, t) => sum + t.amount, 0);
  }

  // Lo que sobró del mes anterior: solo suma si se confirmó.
  const carry = carryOver(closingData.closings, month, prev.available);
  const prevHadActivity = prevTransactions.length > 0;
  const askCarry = closingData.ready && carry.confirmed === null && prevHadActivity;
  const total = s.available + (carry.confirmed ?? 0) + savedTotal;
  const backHref = withQuery("/", { mes: params.mes ? month : null });

  // Proyectos activos (el fondo de emergencia tiene su propio bloque).
  const emergencyId = emergency.project?.id;
  const projects = allProjects.filter(
    (p) =>
      !p.archived &&
      p.id !== emergencyId &&
      (p.household_id === ctx.space.id || ctx.spaces.some((sp) => sp.id === p.household_id && p.for_member === sp.meId)),
  );
  const contributions = projects.length ? await getContributions(ctx, projects.map((p) => p.id)) : [];
  const projectRows = projects.map((p) => ({ project: p, progress: projectProgress(p, contributions, ctx.members) }));
  const budgets = budgetRows(budgetData.budgets, ctx.categories, toMainCurrency(rawMonth, cur, ctx.rates), cur);
  const overBudget = budgets.filter((b) => b.level !== "ok").length;
  const emergencyMonths = emergency.fund?.months ?? 6;
  const groupShares = personal ? sharesBySpace(transactions) : [];

  // Torta: a dónde fueron los ingresos del mes. Cada fila lleva al detalle en Movimientos.
  const detail = (q: Record<string, string>) => withQuery("/movimientos", { p: "mes", f: `${month}-01`, ...q });
  const flow = [
    { id: "gastos", label: "Gastos", total: s.spent, color: FLOW_COLORS.gastos, href: detail({ estado: "pagado" }) },
    { id: "pendientes", label: "Pendientes", total: s.pending, color: FLOW_COLORS.pendientes, href: detail({ t: "todos", estado: "pendiente", fijos: "1" }) },
    { id: "ahorros", label: "Ahorro y proyectos", total: s.saved, color: FLOW_COLORS.ahorros, href: detail({ t: "ahorros", lista: "1" }) },
    { id: "disponible", label: "Libre tras pendientes", total: Math.max(s.afterPending, 0), shown: s.afterPending, color: FLOW_COLORS.disponible, href: detail({ t: "todos" }) },
  ];
  const flowTotal = flow.reduce((sum, f) => sum + f.total, 0);
  const fixedHref = withQuery("/movimientos", { mes: month, fijos: "1" }) + "#fijos";

  // Grupo: quién puso cuánto en el mes y cuentas acumuladas para quedar a mano.
  const shared = !personal && ctx.members.length > 1;
  const sharedRows = [...s.perMember]
    .sort((a, b) => Number(b.member.id === ctx.me.id) - Number(a.member.id === ctx.me.id))
    .map((p, i) => ({
      ...p,
      isMe: p.member.id === ctx.me.id,
      pct: s.sharedTotal ? (p.contributed / s.sharedTotal) * 100 : 0,
      color: MEMBER_COLORS[i % MEMBER_COLORS.length],
    }));
  const balances = shared ? groupBalances(toMainCurrency(groupExpenses, cur, ctx.rates), settlementData.settlements, ctx.members, cur) : new Map<string, number>();
  // Con subgrupos (Lai, Naty…) la división se hace entre subgrupos, con la menor cantidad de pagos.
  const units = shared && hasSubgroups(ctx.members) ? unitsOf(ctx.members) : [];
  const unitDebts = units.length > 0 ? simplifyDebts(unitBalances(balances, units)) : [];
  const unitByKey = new Map(units.map((u) => [u.key, u]));
  const myUnit = units.find((u) => u.members.some((m) => m.id === ctx.me.id));
  const unitName = (key: string) => (key === myUnit?.key ? `Tu grupo (${unitByKey.get(key)?.label})` : (unitByKey.get(key)?.label ?? ""));
  const debts = units.length > 0 ? [] : shared ? simplifyDebts(balances) : [];
  const memberName = (id: string) => (id === ctx.me.id ? "vos" : (ctx.members.find((m) => m.id === id)?.name ?? "alguien"));
  const prevLabel = monthLabel(carry.prevMonth).split(" ")[0].toLowerCase();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold">{personal ? ctx.me.name : ctx.space.name}</h1>
          <p className="text-sm text-muted">
            {personal ? "Tus finanzas personales" : `${ctx.members.length} ${ctx.members.length === 1 ? "persona" : "personas"} · compartido`}
          </p>
        </div>
        <Link href="/espacios" className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-sm font-semibold">
          {spaceLabel(ctx.space)}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
          <span className="sr-only">Cambiar de espacio</span>
        </Link>
      </div>
      {params.cargado && <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm">Movimiento guardado ✓</p>}
      {typeof params.error === "string" && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">{params.error}</p>}
      <MonthPicker month={month} basePath="/" />

      <section className="card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{personal ? "Tu mes en un bloque" : "El grupo en un bloque"}</h2>
          <EyeButton id="bloque" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Link href={detail({ t: "ingresos", lista: "1" })} className="rounded-xl bg-emerald-50 p-2.5 dark:bg-emerald-950/40">
            <span className="block text-xs text-muted">Ingresos</span>
            <span className="block truncate text-sm font-bold tabular-nums text-income">{money(s.income)}</span>
          </Link>
          <Link href={detail({ estado: "pagado" })} className="rounded-xl bg-red-50 p-2.5 dark:bg-red-950/40">
            <span className="block text-xs text-muted">Egresos</span>
            <span className="block truncate text-sm font-bold tabular-nums text-danger">{money(s.spent)}</span>
          </Link>
          <Link href={detail({ t: "ahorros", lista: "1" })} className="rounded-xl bg-blue-50 p-2.5 dark:bg-blue-950/40">
            <span className="block text-xs text-muted">Ahorro</span>
            <span className="block truncate text-sm font-bold tabular-nums text-blue-700 dark:text-blue-300">{money(s.saved)}</span>
          </Link>
        </div>
        {s.others.map((o) => (
          <div key={o.currency} className="space-y-1">
            <span className="block text-xs font-medium text-muted">En {CURRENCY_NAMES[o.currency]?.toLowerCase() ?? o.currency}</span>
            <div className="grid grid-cols-3 gap-2">
              <span className="rounded-xl bg-emerald-50 p-2.5 dark:bg-emerald-950/40">
                <span className="block text-xs text-muted">Ingresos</span>
                <span className="block truncate text-sm font-bold tabular-nums text-income">{formatMoney(o.income, o.currency)}</span>
              </span>
              <span className="rounded-xl bg-red-50 p-2.5 dark:bg-red-950/40">
                <span className="block text-xs text-muted">Egresos</span>
                <span className="block truncate text-sm font-bold tabular-nums text-danger">{formatMoney(o.spent, o.currency)}</span>
              </span>
              <span className="rounded-xl bg-blue-50 p-2.5 dark:bg-blue-950/40">
                <span className="block text-xs text-muted">Ahorro</span>
                <span className="block truncate text-sm font-bold tabular-nums text-blue-700 dark:text-blue-300">{formatMoney(o.saved, o.currency)}</span>
              </span>
            </div>
          </div>
        ))}
        {s.others.length > 0 && (
          <p className="text-xs text-muted">
            Si cargás la cotización en <Link href="/config" className="text-accent">Ajustes</Link>, se suman a los {CURRENCY_NAMES[cur]?.toLowerCase() ?? cur}.
          </p>
        )}
        {groupShares.length > 0 && (
          <p className="importe text-xs text-muted">
            Incluye tu parte de lo compartido: {groupShares.map((g) => `${g.name} ${money(g.total)}`).join(" y ")}.
          </p>
        )}
      </section>

      {askCarry && (
        <section className="card space-y-3 border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40">
          <h2 className="font-semibold">¿Cerraste {prevLabel} con {money(carry.suggested)} de sobra?</h2>
          <p className="text-sm text-muted">
            Fijate en tus cuentas. Hasta que lo confirmes no se suma a tu plata, así no ves un disponible que no tenés.
          </p>
          <form action={confirmClosing} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="month" value={carry.prevMonth} />
            <input type="hidden" name="next" value={backHref} />
            <div className="min-w-0 flex-1">
              <label className="label" htmlFor="carry-amount">Lo que sobró</label>
              <input className="input" id="carry-amount" name="amount" inputMode="decimal" defaultValue={String(Math.max(carry.suggested, 0))} />
            </div>
            <button className="btn">Confirmar</button>
          </form>
        </section>
      )}

      <section className="card space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-muted">{personal ? "Tu plata total" : "Plata total del grupo"}</p>
            <p className={`text-3xl font-bold tabular-nums ${total < 0 ? "text-danger" : ""}`}>{money(total)}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <EyeButton id="plata" />
            <Link href={withQuery("/movimientos", { mes: month })} className="btn-ghost px-3 py-1.5 text-sm">
              Movimientos ›
            </Link>
          </div>
        </div>
        <ul className="divide-y divide-border text-sm">
          <li className="flex justify-between gap-2 py-2">
            <span>Disponible este mes</span>
            <span className={`font-semibold tabular-nums ${s.available < 0 ? "text-danger" : ""}`}>{money(s.available)}</span>
          </li>
          {closingData.ready && (
            <li className={`flex justify-between gap-2 py-2 ${carry.confirmed === null ? "text-muted" : ""}`}>
              <span>{carry.confirmed === null ? `Sobró de ${prevLabel} · falta confirmar` : `Sobró de ${prevLabel}`}</span>
              <span className="font-semibold tabular-nums">
                {money(carry.confirmed ?? (prevHadActivity ? carry.suggested : 0))}
              </span>
            </li>
          )}
          {s.others.filter((o) => o.income > 0).map((o) => (
            <li key={o.currency} className="flex justify-between gap-2 py-2">
              <span>Disponible en {CURRENCY_NAMES[o.currency]?.toLowerCase() ?? o.currency}</span>
              <span className={`font-semibold tabular-nums ${o.available < 0 ? "text-danger" : ""}`}>{formatMoney(o.available, o.currency)}</span>
            </li>
          ))}
          <li className="flex justify-between gap-2 py-2">
            <span>Ahorrado en proyectos y ahorros</span>
            <span className="font-semibold tabular-nums text-violet-700 dark:text-violet-300">{money(savedTotal)}</span>
          </li>
        </ul>
        {s.pending > 0 && (
          <p className="importe text-xs text-muted">
            Después de pagar los pendientes del mes te quedan {money(s.afterPending)} libres.
          </p>
        )}
        {!closingData.ready && <p className="text-xs text-muted">Falta correr la migración 0006 en Supabase (ver README).</p>}
      </section>

      <section className="card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">A dónde fue {personal ? "tu" : "el"} ingreso</h2>
          <EyeButton id="flujo" />
        </div>
        <div className="flex flex-col items-center gap-4 sm:grid sm:grid-cols-[auto_minmax(0,1fr)]">
          <Donut
            size="lg"
            slices={flow.map((f) => ({ id: f.id, total: f.total, color: f.color }))}
            total={flowTotal}
            center={formatCompact(s.income, cur)}
            caption="ingresos"
          />
          <ul className="w-full min-w-0 divide-y divide-border text-sm">
            {flow.map((f) => (
              <li key={f.id}>
                <Link href={f.href} className="flex items-center gap-2 py-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: f.color }} aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{f.label}</span>
                  <span className={`tabular-nums ${(f.shown ?? f.total) < 0 ? "text-danger" : ""}`}>{money(f.shown ?? f.total)}</span>
                  <span className="text-muted" aria-hidden>›</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        {s.hasUsd && <p className="text-xs text-muted">El gráfico va en {CURRENCY_NAMES[cur]?.toLowerCase() ?? cur}. Lo que está en otras monedas sin cotización figura arriba, aparte.</p>}
      </section>

      {shared && (
        <section className="card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">Quién puso cuánto</h2>
            <EyeButton id="quien" />
          </div>
          {s.sharedTotal === 0 ? (
            <p className="text-sm text-muted">Todavía no hay gastos compartidos este mes.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {sharedRows.map((r) => (
                <li key={r.member.id}>
                  <div className="flex justify-between gap-2">
                    <span className={r.isMe ? "font-semibold" : ""}>{r.isMe ? `Vos (${r.member.name})` : r.member.name}</span>
                    <span className="tabular-nums">{money(r.contributed)}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-border">
                    <div className="h-2 rounded-full" style={{ width: `${Math.round(r.pct)}%`, background: r.color }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {shared && settlementData.ready && (
        <section id="cuentas" className="card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">División</h2>
            <EyeButton id="division" />
          </div>
          {units.length > 0 ? (
            unitDebts.length === 0 ? (
              <p className="text-sm text-muted">Están a mano.</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {unitDebts.map((d) => (
                  <li key={`${d.from}-${d.to}`} className="flex items-center gap-2 py-2">
                    <span className="min-w-0 flex-1">
                      {unitName(d.from)} le paga <b className="tabular-nums">{money(d.amount)}</b> a {unitName(d.to)}
                    </span>
                    <form action={settleUp}>
                      <input type="hidden" name="from" value={unitRepresentative(unitByKey.get(d.from)!, ctx.me.id).id} />
                      <input type="hidden" name="to" value={unitRepresentative(unitByKey.get(d.to)!, ctx.me.id).id} />
                      <input type="hidden" name="amount" value={String(d.amount)} />
                      <button className="btn-ghost px-3 py-1.5 text-sm">Saldar</button>
                    </form>
                  </li>
                ))}
              </ul>
            )
          ) : debts.length === 0 ? (
            <p className="text-sm text-muted">Están a mano.</p>
          ) : ctx.members.length === 2 ? (
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1">
                {debts[0].to === ctx.me.id ? (
                  <><span className="text-sm text-muted">A favor</span> <b className="text-lg tabular-nums text-income">{money(debts[0].amount)}</b></>
                ) : (
                  <><span className="text-sm text-muted">En negativo</span> <b className="text-lg tabular-nums text-danger">-{money(debts[0].amount)}</b></>
                )}
              </p>
              <form action={settleUp}>
                <input type="hidden" name="from" value={debts[0].from} />
                <input type="hidden" name="to" value={debts[0].to} />
                <input type="hidden" name="amount" value={String(debts[0].amount)} />
                <button className="btn-ghost px-3 py-1.5 text-sm">Saldar</button>
              </form>
            </div>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {debts.map((d) => (
                <li key={`${d.from}-${d.to}`} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1">
                    {d.from === ctx.me.id ? (
                      <>Le debés <b className="tabular-nums">{money(d.amount)}</b> a {memberName(d.to)}</>
                    ) : d.to === ctx.me.id ? (
                      <>{memberName(d.from)} te debe <b className="tabular-nums">{money(d.amount)}</b></>
                    ) : (
                      <>{memberName(d.from)} le debe <b className="tabular-nums">{money(d.amount)}</b> a {memberName(d.to)}</>
                    )}
                  </span>
                  <form action={settleUp}>
                    <input type="hidden" name="from" value={d.from} />
                    <input type="hidden" name="to" value={d.to} />
                    <input type="hidden" name="amount" value={String(d.amount)} />
                    <button className="btn-ghost px-3 py-1.5 text-sm">Saldar</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted">Se acumula mes a mes hasta que alguien toca Saldar.</p>
        </section>
      )}

      {emergency.ready && (emergency.project || (!personal && emergency.estimate.monthly > 0)) && (
        <section className="card space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Fondo de emergencia</h2>
            <div className="flex shrink-0 items-center gap-1">
              <EyeButton id="emergencia" />
              <Link href="/emergencia" className="btn-ghost px-3 py-1.5 text-sm">
                {emergency.project ? "Ver ›" : "Armar ›"}
              </Link>
            </div>
          </div>
          {emergency.project && emergency.progress ? (
            <Link href="/emergencia" className="block">
              <Gauge
                pct={emergency.covered === null ? null : (emergency.covered / emergencyMonths) * 100}
                color="#3b82f6"
                label={
                  emergency.covered === null
                    ? "Meses cubiertos: sin calcular"
                    : `Cubre ${formatMonths(emergency.covered)} de ${emergencyMonths} meses`
                }
                detail={`${formatMoney(emergency.progress.total, emergency.project.currency)} de ${formatMoney(emergency.project.target_amount, emergency.project.currency)}`}
              />
            </Link>
          ) : (
            <p className="text-sm text-muted">
              Gastan unos <span className="tabular-nums">{money(emergency.estimate.monthly)}</span> por mes en lo esencial. Cubrir 6 meses son{" "}
              <span className="font-semibold tabular-nums text-foreground">{money(emergency.estimate.monthly * 6)}</span>.
            </p>
          )}
        </section>
      )}

      {budgetData.ready && budgets.length > 0 && (
        <section className="card space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-semibold">Presupuestos</h2>
              {overBudget > 0 && (
                <p className="text-sm text-danger">
                  {overBudget === 1 ? "1 categoría está" : `${overBudget} categorías están`} cerca o pasadas del tope
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <EyeButton id="presupuestos" />
              <Link href="/presupuestos" className="btn-ghost px-3 py-1.5 text-sm">Editar ›</Link>
            </div>
          </div>
          <BudgetList rows={budgets} currency={cur} />
        </section>
      )}

      <section className="card space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">{personal ? "Tus proyectos" : "Proyectos"}</h2>
          <div className="flex shrink-0 items-center gap-1">
            <EyeButton id="proyectos" />
            <Link href="/proyectos" className="btn-ghost px-3 py-1.5 text-sm">Ver todos ›</Link>
          </div>
        </div>
        {projectRows.length === 0 ? (
          <p className="text-sm text-muted">
            Todavía no hay proyectos.{" "}
            <Link href="/proyectos/nuevo" className="text-accent">Crear uno</Link>
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-x-3 gap-y-4">
            {projectRows.slice(0, MAX_HOME_PROJECTS).map(({ project: p, progress }, i) => (
              <li key={p.id} className="min-w-0">
                <Gauge
                  size="xs"
                  pct={progress.pct}
                  color={PROJECT_COLORS[i % PROJECT_COLORS.length]}
                  label={p.title}
                  detail={`${formatMoney(progress.total, p.currency)} de ${formatMoney(p.target_amount, p.currency)}`}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <details className="card group">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
          <span className="font-semibold">Pendientes</span>
          <span className="flex items-center gap-2 text-sm">
            <span className="tabular-nums text-muted">
              {s.upcoming.length === 0 ? "Nada pendiente" : `${s.upcoming.length} · ${money(s.pending)}`}
            </span>
            <span className="text-accent group-open:hidden">Mostrar</span>
            <span className="hidden text-accent group-open:inline">Ocultar</span>
          </span>
        </summary>
        <div className="mt-3 space-y-3">
          {s.upcoming.length === 0 ? (
            <p className="text-sm text-muted">No queda nada pendiente este mes.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {s.upcoming.map((u) => (
                <li key={u.id}>
                  <Link href={u.kind === "fijo" ? fixedHref : u.href} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0 truncate">
                      {u.day ? <span className="text-muted">{u.day} · </span> : null}
                      {u.description}
                      <span className="text-xs text-muted">{u.kind === "fijo" ? " · fijo" : ""}</span>
                    </span>
                    <span className="tabular-nums">{money(u.amount)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link href={fixedHref} className="block text-sm text-accent">Ver fijos del mes</Link>
        </div>
      </details>

      <Link href={withQuery("/resumen", {})} className="btn flex w-full justify-between">
        <span>Ver resumen general</span>
        <span aria-hidden>›</span>
      </Link>
    </div>
  );
}

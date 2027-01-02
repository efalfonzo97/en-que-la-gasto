import type { AppContext } from "@/lib/data";
import { monthRange } from "@/lib/format";
import type { Budget, Category, EmergencyFund, FixedExpense, Member, Project, Transaction } from "@/lib/types";

const TX_FIELDS =
  "id, household_id, date, type, status, paid_by, for_member, category_id, description, amount, currency, account_id, fixed_expense_id, note, shares, project_id, project_amount, reimbursed";

export async function getMonthTransactions(ctx: AppContext, month: string) {
  const { start, next } = monthRange(month);
  return getRangeTransactions(ctx, start, next);
}

/** Movimientos entre start (inclusive) y end (exclusiva). */
export async function getRangeTransactions(ctx: AppContext, start: string, next: string) {
  return getRangeTransactionsIn(ctx, [ctx.space.id], start, next);
}

/** Movimientos de varios espacios entre start (inclusive) y end (exclusiva). */
export async function getRangeTransactionsIn(ctx: AppContext, householdIds: string[], start: string, next: string) {
  const { data } = await ctx.supabase
    .from("transactions")
    .select(TX_FIELDS)
    .in("household_id", householdIds)
    .gte("date", start)
    .lt("date", next)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false });
  return ((data ?? []) as Transaction[]).map(normalizeTx);
}

function normalizeTx(t: Transaction): Transaction {
  return { ...t, amount: Number(t.amount), project_amount: t.project_amount == null ? null : Number(t.project_amount) };
}

export async function getTransaction(ctx: AppContext, id: string) {
  const { data } = await ctx.supabase.from("transactions").select(TX_FIELDS).eq("id", id).maybeSingle<Transaction>();
  return data ? normalizeTx(data) : null;
}

export async function getFixedExpenses(ctx: AppContext) {
  return getFixedExpensesIn(ctx, [ctx.space.id]);
}

export async function getFixedExpensesIn(ctx: AppContext, householdIds: string[]) {
  const { data } = await ctx.supabase
    .from("fixed_expenses")
    .select("id, household_id, description, category_id, amount, due_day, paid_by, for_member, account_id, active, shares")
    .in("household_id", householdIds)
    .eq("active", true)
    .order("due_day", { nullsFirst: false })
    .order("description");
  return ((data ?? []) as FixedExpense[]).map((f) => ({ ...f, amount: Number(f.amount) }));
}

/** Texto comparable: sin mayúsculas, acentos ni espacios de más. */
function normalizeText(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Estado de cada fijo en el mes: el movimiento que lo pagó, si existe.
 * Primero busca los pagados con el botón "Pagado" (vinculados al fijo). Si no hay,
 * toma un gasto del mes con la misma descripción, para que un fijo cargado desde
 * "Cargar" no quede también como pendiente. Cada movimiento cubre un solo fijo.
 */
export function fixedStatus(fixed: FixedExpense[], transactions: Transaction[]) {
  const used = new Set<string>();
  const linked = fixed.map((f) => {
    const payment = transactions.find((t) => t.fixed_expense_id === f.id) ?? null;
    if (payment) used.add(payment.id);
    return { fixed: f, payment };
  });
  return linked.map((row) => {
    if (row.payment) return row;
    const name = normalizeText(row.fixed.description);
    const match = transactions.find(
      (t) =>
        !used.has(t.id) &&
        !t.fixed_expense_id &&
        t.type === "egreso" &&
        t.status === "pagado" &&
        normalizeText(t.description) === name,
    );
    if (match) used.add(match.id);
    return { fixed: row.fixed, payment: match ?? null };
  });
}

const PROJECT_FIELDS = "id, household_id, title, description, target_amount, currency, for_member, archived, created_at";

export async function getProjects(ctx: AppContext) {
  return getProjectsIn(ctx, [ctx.space.id]);
}

export async function getProjectsIn(ctx: AppContext, householdIds: string[]) {
  const { data } = await ctx.supabase
    .from("projects")
    .select(PROJECT_FIELDS)
    .in("household_id", householdIds)
    .order("archived")
    .order("created_at", { ascending: false });
  return ((data ?? []) as Project[]).map((p) => ({ ...p, target_amount: Number(p.target_amount) }));
}

export async function getProject(ctx: AppContext, id: string) {
  const { data } = await ctx.supabase.from("projects").select(PROJECT_FIELDS).eq("id", id).maybeSingle<Project>();
  return data ? { ...data, target_amount: Number(data.target_amount) } : null;
}

/** Aportes (movimientos) de uno o varios proyectos, del más nuevo al más viejo. */
export async function getContributions(ctx: AppContext, projectIds?: string[]) {
  let query = ctx.supabase
    .from("transactions")
    .select(TX_FIELDS)
    .eq("household_id", ctx.space.id)
    .not("project_id", "is", null);
  if (projectIds) query = query.in("project_id", projectIds);
  const { data } = await query.order("date", { ascending: false }).order("created_at", { ascending: false });
  return ((data ?? []) as Transaction[]).map(normalizeTx);
}

/**
 * Presupuestos por categoría. ready es false si todavía no se corrió la
 * migración 0005 en Supabase, para avisar en vez de romper la página.
 */
export async function getBudgets(ctx: AppContext): Promise<{ ready: boolean; budgets: Budget[] }> {
  const { data, error } = await ctx.supabase
    .from("category_budgets")
    .select("category_id, amount")
    .eq("household_id", ctx.space.id);
  if (error) return { ready: false, budgets: [] };
  return { ready: true, budgets: (data ?? []).map((b) => ({ category_id: b.category_id, amount: Number(b.amount) })) };
}

/** Configuración del fondo de emergencia (null si no se armó). ready igual que en getBudgets. */
export async function getEmergencyFund(ctx: AppContext): Promise<{ ready: boolean; fund: EmergencyFund | null }> {
  const { data, error } = await ctx.supabase
    .from("emergency_funds")
    .select("project_id, months, usd_rate")
    .eq("household_id", ctx.space.id)
    .maybeSingle();
  if (error) return { ready: false, fund: null };
  if (!data) return { ready: true, fund: null };
  return {
    ready: true,
    fund: { project_id: data.project_id, months: Number(data.months), usd_rate: data.usd_rate == null ? null : Number(data.usd_rate) },
  };
}

/** Miembros y categorías de varios espacios (para la vista personal). */
export async function getMembersIn(ctx: AppContext, householdIds: string[]) {
  const { data } = await ctx.supabase.from("members").select("*").in("household_id", householdIds).order("created_at");
  return ((data ?? []) as Member[]).map((m) => ({ ...m, monthly_income: Number(m.monthly_income) || 0 }));
}

export async function getCategoriesIn(ctx: AppContext, householdIds: string[]) {
  const { data } = await ctx.supabase
    .from("categories")
    .select("id, household_id, name, emoji, kind, essential, archived, sort")
    .in("household_id", householdIds)
    .order("sort")
    .order("name");
  return (data ?? []) as (Category & { household_id: string })[];
}

/** Ahorros (tipo "transferencia") pagados hasta una fecha (exclusiva), de varios espacios. */
export async function getSavingsUntil(ctx: AppContext, householdIds: string[], next: string) {
  const { data } = await ctx.supabase
    .from("transactions")
    .select(TX_FIELDS)
    .in("household_id", householdIds)
    .eq("type", "transferencia")
    .eq("status", "pagado")
    .lt("date", next);
  return ((data ?? []) as Transaction[]).map(normalizeTx);
}

/** Cierres de mes confirmados de un espacio. ready es false sin la migración 0006. */
export async function getClosings(ctx: AppContext, householdId: string) {
  const { data, error } = await ctx.supabase
    .from("month_closings")
    .select("month, amount")
    .eq("household_id", householdId)
    .order("month");
  if (error) return { ready: false, closings: new Map<string, number>() };
  return { ready: true, closings: new Map((data ?? []).map((c) => [c.month as string, Number(c.amount)])) };
}

export type Settlement = { id: string; from_member: string; to_member: string; amount: number; date: string };

export async function getSettlements(ctx: AppContext) {
  const { data, error } = await ctx.supabase
    .from("settlements")
    .select("id, from_member, to_member, amount, date")
    .eq("household_id", ctx.space.id)
    .order("date", { ascending: false });
  if (error) return { ready: false, settlements: [] as Settlement[] };
  return { ready: true, settlements: (data ?? []).map((x) => ({ ...x, amount: Number(x.amount) })) as Settlement[] };
}

/** Todos los movimientos de un espacio (para las cuentas entre personas, que no se reinician por mes). */
export async function getAllTransactions(ctx: AppContext) {
  const { data } = await ctx.supabase
    .from("transactions")
    .select(TX_FIELDS)
    .eq("household_id", ctx.space.id)
    .in("type", ["egreso"])
    .eq("status", "pagado");
  return ((data ?? []) as Transaction[]).map(normalizeTx);
}

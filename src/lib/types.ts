export type Member = {
  id: string;
  household_id: string;
  user_id: string | null;
  name: string;
  monthly_income: number;
  role?: "admin" | "miembro";
  /** Subgrupo dentro del grupo (por ejemplo "Lai"). Vacío = va sola. */
  subgroup?: string | null;
};

export type SpaceKind = "personal" | "hogar" | "viaje" | "otro";

export type Household = {
  id: string;
  name: string;
  invite_code: string;
  currency: string;
  kind: SpaceKind;
};

export type Category = {
  id: string;
  name: string;
  emoji: string;
  kind: "egreso" | "ingreso";
  essential: boolean;
  archived: boolean;
  sort: number;
};

export type Currency = "ARS" | "USD" | "BRL";

export type Account = {
  id: string;
  name: string;
  currency: Currency;
  archived: boolean;
};

export type FixedExpense = {
  id: string;
  household_id?: string;
  description: string;
  category_id: string | null;
  amount: number;
  due_day: number | null;
  paid_by: string | null;
  for_member: string | null;
  account_id: string | null;
  active: boolean;
  shares: Shares;
};

export type TxType = "ingreso" | "egreso" | "transferencia";

export type Transaction = {
  id: string;
  household_id: string;
  date: string;
  type: TxType;
  status: "pagado" | "pendiente";
  paid_by: string | null;
  for_member: string | null;
  category_id: string | null;
  description: string;
  amount: number;
  currency: Currency;
  account_id: string | null;
  fixed_expense_id: string | null;
  note: string | null;
  shares: Shares;
  /** Quienes ya le pasaron su parte a quien pagó (migración 0009). */
  reimbursed?: string[] | null;
  project_id: string | null;
  /** Lo que suma al proyecto en su moneda. null = el mismo importe. */
  project_amount: number | null;
};

export type Project = {
  id: string;
  household_id?: string;
  title: string;
  description: string;
  target_amount: number;
  currency: "ARS" | "USD";
  /** null = compartido */
  for_member: string | null;
  archived: boolean;
  created_at: string;
};

/** Porcentaje de cada miembro en un gasto compartido. null = partes iguales. */
export type Shares = Record<string, number> | null;

/** Tope mensual de gasto de una categoría (en pesos). */
export type Budget = { category_id: string; amount: number };

export type EmergencyFund = {
  project_id: string | null;
  /** Meses de gastos esenciales que se quieren cubrir. */
  months: number;
  /** Cotización para pasar a pesos un fondo en dólares. */
  usd_rate: number | null;
};

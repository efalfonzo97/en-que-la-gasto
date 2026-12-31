import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Account, Category, Household, Member, SpaceKind } from "@/lib/types";
import { parseRates } from "@/lib/currency";

/** Cookie con el espacio elegido (id del hogar o grupo). */
export const SPACE_COOKIE = "espacio";

/** Un espacio al que pertenece el usuario: el personal o un grupo compartido. */
export type Space = Household & { meId: string; myName: string; role: "admin" | "miembro" };

type MembershipRow = Member & { households: Household | Household[] | null };

const SPACE_ORDER: Record<SpaceKind, number> = { personal: 0, hogar: 1, viaje: 2, otro: 3 };

async function loadSpaces(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const full = await supabase
    .from("members")
    .select("id, household_id, user_id, name, monthly_income, role, households(id, name, invite_code, currency, kind)")
    .eq("user_id", userId);
  let data: unknown[] | null = full.data;
  if (full.error) {
    // Sin la migración 0006 todavía: sigue andando con el hogar de siempre.
    const basic = await supabase
      .from("members")
      .select("id, household_id, user_id, name, monthly_income, households(id, name, invite_code, currency)")
      .eq("user_id", userId);
    data = basic.data;
  }
  const rows = (data ?? []) as unknown as MembershipRow[];
  return rows
    .map((m) => {
      const h = Array.isArray(m.households) ? m.households[0] : m.households;
      if (!h) return null;
      return { ...h, kind: (h.kind ?? "hogar") as SpaceKind, meId: m.id, myName: m.name, role: m.role === "admin" ? "admin" : "miembro" } as Space;
    })
    .filter((s): s is Space => s !== null)
    .sort((a, b) => SPACE_ORDER[a.kind] - SPACE_ORDER[b.kind] || a.name.localeCompare(b.name));
}

/**
 * Sesión y espacios del usuario. Si todavía no tiene espacio personal lo crea,
 * con el nombre que ya usa en sus grupos. Sin ningún espacio, va a la bienvenida.
 */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) redirect("/login");

  let spaces = await loadSpaces(supabase, userId);
  if (spaces.length === 0) redirect("/bienvenida");

  if (!spaces.some((s) => s.kind === "personal")) {
    const { error } = await supabase.rpc("ensure_personal_space", { my_name: spaces[0].myName });
    if (!error) spaces = await loadSpaces(supabase, userId);
  }

  const personal = spaces.find((s) => s.kind === "personal") ?? null;
  return { supabase, userId, spaces, personal };
});

/** Usuario, espacio elegido y sus catálogos. */
export const getContext = cache(async () => {
  const session = await getSession();
  const { supabase, spaces, personal } = session;
  const chosen = (await cookies()).get(SPACE_COOKIE)?.value;
  const space = spaces.find((s) => s.id === chosen) ?? personal ?? spaces[0];

  const [members, categories, accounts, ratesRow] = await Promise.all([
    supabase.from("members").select("*").eq("household_id", space.id).order("created_at"),
    supabase.from("categories").select("id, name, emoji, kind, essential, archived, sort").eq("household_id", space.id).order("sort").order("name"),
    supabase.from("accounts").select("id, name, currency, archived").eq("household_id", space.id).order("name"),
    // Sin la migración 0007 falla y quedan sin cotizaciones.
    supabase.from("households").select("rates").eq("id", space.id).maybeSingle(),
  ]);
  const rates = ratesRow.error ? {} : parseRates(ratesRow.data?.rates);
  const memberList = ((members.data ?? []) as Member[]).map((m) => ({ ...m, monthly_income: Number(m.monthly_income) || 0 }));
  const me = memberList.find((m) => m.id === space.meId) ?? {
    id: space.meId,
    household_id: space.id,
    user_id: session.userId,
    name: space.myName,
    monthly_income: 0,
  };

  return {
    ...session,
    space,
    isPersonal: space.kind === "personal",
    /** Cotizaciones del espacio para pasar otras monedas a la principal. */
    rates,
    me,
    household: space as Household,
    members: memberList,
    categories: (categories.data ?? []) as Category[],
    accounts: (accounts.data ?? []) as Account[],
  };
});

export type AppContext = Awaited<ReturnType<typeof getContext>>;

/** Nombre corto del espacio para mostrar. */
export function spaceLabel(space: Pick<Household, "kind" | "name">) {
  return space.kind === "personal" ? "Personal" : space.name;
}

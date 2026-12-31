"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getContext, getSession, SPACE_COOKIE } from "@/lib/data";
import { parseAmount } from "@/lib/import";
import { isMonth, parseCurrency } from "@/lib/format";

export type SpaceFormState = { error?: string; message?: string };

function str(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

async function setSpace(id: string) {
  (await cookies()).set(SPACE_COOKIE, id, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}

/** Cambia el espacio que se está viendo (personal o un grupo). */
export async function selectSpace(formData: FormData) {
  const { spaces } = await getSession();
  const id = str(formData, "id");
  if (spaces.some((s) => s.id === id)) await setSpace(id);
  revalidatePath("/", "layout");
  redirect("/");
}

export async function createGroup(_: SpaceFormState, formData: FormData): Promise<SpaceFormState> {
  const { supabase, personal, spaces } = await getSession();
  const name = str(formData, "name");
  if (!name) return { error: "Poné un nombre para el grupo." };
  const { data, error } = await supabase.rpc("create_group", {
    group_name: name,
    group_kind: str(formData, "kind") || "otro",
    my_name: personal?.myName ?? spaces[0]?.myName ?? "",
  });
  if (error) return { error: error.message };
  const currency = parseCurrency(str(formData, "currency"));
  if (currency !== "ARS") await supabase.from("households").update({ currency }).eq("id", String(data));
  await setSpace(String(data));
  revalidatePath("/", "layout");
  redirect("/espacios?creado=1");
}

export async function joinGroup(_: SpaceFormState, formData: FormData): Promise<SpaceFormState> {
  const { supabase, personal, spaces } = await getSession();
  const code = str(formData, "code");
  if (!code) return { error: "Poné el código que te pasaron." };
  const { data, error } = await supabase.rpc("join_group", {
    code,
    my_name: personal?.myName ?? spaces[0]?.myName ?? "",
  });
  if (error) return { error: error.message === "Código inválido" ? "Ese código no existe. Revisalo." : error.message };
  await setSpace(String(data));
  revalidatePath("/", "layout");
  redirect("/");
}

/** Confirma lo que sobró de un mes (o el monto corregido), para que pase al siguiente. */
export async function confirmClosing(formData: FormData) {
  const { supabase, space } = await getContext();
  const month = str(formData, "month");
  const amount = parseAmount(str(formData, "amount"));
  const back = str(formData, "next") || "/";
  if (!isMonth(month) || amount === null) redirect(back);
  const { error } = await supabase
    .from("month_closings")
    .upsert({ household_id: space.id, month, amount }, { onConflict: "household_id,month" });
  if (error) redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent("No se pudo guardar: " + error.message)}`);
  revalidatePath("/", "layout");
  redirect(back);
}

/** Registra que una persona le pagó a otra para quedar a mano. */
export async function settleUp(formData: FormData) {
  const { supabase, space, members } = await getContext();
  const from = str(formData, "from");
  const to = str(formData, "to");
  const amount = parseAmount(str(formData, "amount"));
  const ids = new Set(members.map((m) => m.id));
  if (ids.has(from) && ids.has(to) && from !== to && amount && amount > 0) {
    const { error } = await supabase.from("settlements").insert({ household_id: space.id, from_member: from, to_member: to, amount });
    if (error) redirect(`/?error=${encodeURIComponent("No se pudo saldar: " + error.message)}`);
  }
  revalidatePath("/", "layout");
  redirect("/#cuentas");
}

/** Cambia el nombre del usuario en todos sus espacios. */
export async function updateProfileName(formData: FormData) {
  const { supabase, userId } = await getSession();
  const name = str(formData, "name");
  if (name) await supabase.from("members").update({ name }).eq("user_id", userId);
  revalidatePath("/", "layout");
  redirect("/perfil");
}

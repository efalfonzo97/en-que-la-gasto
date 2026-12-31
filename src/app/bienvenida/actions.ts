"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SPACE_COOKIE } from "@/lib/data";

export type OnboardingState = { error?: string };

/** Crea el perfil personal y, si trajo un código, lo suma a ese grupo. */
export async function startProfile(_: OnboardingState, formData: FormData): Promise<OnboardingState> {
  const name = String(formData.get("me") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim();
  if (!name) return { error: "Poné tu nombre." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("ensure_personal_space", { my_name: name });
  if (error) return { error: error.message };
  if (code) {
    const { data, error: joinError } = await supabase.rpc("join_group", { code, my_name: name });
    if (joinError) return { error: joinError.message === "Código inválido" ? "Ese código no existe. Revisalo o dejalo vacío." : joinError.message };
    (await cookies()).set(SPACE_COOKIE, String(data), { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  }
  redirect("/");
}

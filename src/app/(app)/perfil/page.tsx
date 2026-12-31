import Link from "next/link";
import { getContext } from "@/lib/data";
import { signOut } from "@/app/login/actions";
import { updateProfileName } from "../espacios/actions";

export default async function ProfilePage() {
  const ctx = await getContext();
  const { data } = await ctx.supabase.auth.getUser();
  const email = data.user?.email ?? "";
  const name = ctx.personal?.myName ?? ctx.me.name;
  const groups = ctx.spaces.filter((s) => s.kind !== "personal");
  const adminOfSome = groups.some((g) => g.role === "admin");

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Perfil</h1>

      <section className="card space-y-3">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent text-xl font-semibold text-white dark:text-black">
            {name.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-lg font-bold">{name}</p>
            <p className="truncate text-sm text-muted">{email}</p>
          </div>
        </div>
        <form action={updateProfileName} className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <label className="label" htmlFor="profile-name">Tu nombre</label>
            <input className="input" id="profile-name" name="name" defaultValue={name} required />
          </div>
          <button className="btn-ghost">Guardar</button>
        </form>
        <ul className="divide-y divide-border text-sm">
          <li><Link href="/config" className="flex justify-between py-2.5"><span>Ajustes de {ctx.isPersonal ? "tus finanzas" : ctx.space.name}</span><span className="text-muted">›</span></Link></li>
          <li><Link href="/nueva-clave" className="flex justify-between py-2.5"><span>Cambiar contraseña</span><span className="text-muted">›</span></Link></li>
        </ul>
      </section>

      <section className="card space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">Mis grupos</h2>
          <Link href="/espacios" className="text-sm font-semibold text-accent">Crear o unirme ›</Link>
        </div>
        {groups.length === 0 ? (
          <p className="text-sm text-muted">Todavía no estás en ningún grupo.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {groups.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-2 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate">{g.name}</span>
                  <span className="block text-xs text-muted">
                    Código <b className="font-mono tracking-wider">{g.invite_code}</b>
                  </span>
                </span>
                {g.role === "admin" && (
                  <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">Administrás</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">Cómo se suma alguien nuevo</h2>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm">
          <li>Le pasás el link de la app y el código del grupo.</li>
          <li>Crea su cuenta con email y contraseña, y pone su nombre: ya tiene su perfil personal.</li>
          <li>Pone el código y entra al grupo. Sin código, usa la app solo para él.</li>
        </ol>
      </section>

      {adminOfSome && (
        <section className="card space-y-2">
          <h2 className="font-semibold">Si alguien pierde su contraseña</h2>
          <p className="text-sm text-muted">
            En la pantalla de entrada toca “¿Olvidaste tu contraseña?” y le llega un mail con el link. Si el mail no llega,
            desde Supabase, en Authentication › Users, podés mandarle el link de nuevo o ponerle una contraseña nueva.
          </p>
        </section>
      )}

      <form action={signOut}>
        <button className="btn-ghost w-full text-danger">Cerrar sesión</button>
      </form>
    </div>
  );
}

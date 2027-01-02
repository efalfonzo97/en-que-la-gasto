import Link from "next/link";
import { notFound } from "next/navigation";
import { getContext } from "@/lib/data";
import { formatMoney, today } from "@/lib/format";
import { getFixedExpenses, getProject, getTransaction } from "@/lib/queries";
import { formatPct, splitAmounts } from "@/lib/split";
import { TransactionForm } from "@/components/transaction-form";
import { deleteTransaction } from "../../actions";
import { ConfirmButton } from "@/components/confirm-button";
import { selectSpace } from "../../espacios/actions";

export default async function EditTransactionPage({ params }: PageProps<"/movimientos/[id]">) {
  const { id } = await params;
  const ctx = await getContext();
  const tx = await getTransaction(ctx, id);
  if (!tx) notFound();

  // Un movimiento de otro grupo se edita desde ese grupo.
  if (tx.household_id !== ctx.space.id) {
    const owner = ctx.spaces.find((sp) => sp.id === tx.household_id);
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">{tx.description || "Movimiento"}</h1>
        <section className="card space-y-3">
          <p className="text-3xl font-bold tabular-nums">{formatMoney(tx.amount, tx.currency)}</p>
          <p className="text-sm text-muted">
            Es del grupo <b>{owner?.name ?? "otro grupo"}</b>. Para editarlo o borrarlo, entrá a ese grupo.
          </p>
          {owner && (
            <form action={selectSpace}>
              <input type="hidden" name="id" value={owner.id} />
              <button className="btn w-full">Ir a {owner.name}</button>
            </form>
          )}
        </section>
        <Link href="/movimientos" className="btn-ghost w-full">Volver</Link>
      </div>
    );
  }

  const shared = tx.type === "egreso" && !tx.for_member && ctx.members.length > 1;
  const parts = shared ? splitAmounts(tx, ctx.members) : [];
  const payer = ctx.members.find((m) => m.id === tx.paid_by);
  const [project, fixed] = await Promise.all([
    tx.project_id ? getProject(ctx, tx.project_id) : Promise.resolve(null),
    getFixedExpenses(ctx),
  ]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Editar movimiento</h1>

      {project && (
        <Link href={`/proyectos/${project.id}`} className="block rounded-xl bg-accent-soft px-3 py-2 text-sm">
          🎯 Aporte al proyecto <span className="font-semibold">{project.title}</span>
          {tx.project_amount != null && ` (suma ${formatMoney(tx.project_amount, project.currency)})`} ›
        </Link>
      )}

      {shared && (
        <section className="card space-y-2">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold">Cuánto le toca a cada uno</h2>
            <span className="text-sm text-muted tabular-nums">{formatMoney(tx.amount, tx.currency)}</span>
          </div>
          <ul className="space-y-1 text-sm">
            {parts.map((p) => (
              <li key={p.member.id} className="flex justify-between">
                <span>
                  <span className="font-medium">{p.member.name}</span> <span className="text-muted">({formatPct(p.pct)}%)</span>
                </span>
                <span className="tabular-nums">{formatMoney(p.amount, tx.currency)}</span>
              </li>
            ))}
          </ul>
          {payer && (
            <p className="border-t border-border pt-2 text-sm text-muted">
              Pagó {payer.name}.{" "}
              {parts
                .filter((p) => p.member.id !== payer.id && p.amount > 0)
                .map((p) =>
                  (tx.reimbursed ?? []).includes(p.member.id)
                    ? `${p.member.name} ya le pasó sus ${formatMoney(p.amount, tx.currency)}.`
                    : `${formatMoney(p.amount, tx.currency)} de ${p.member.name} quedan a favor de ${payer.name}.`,
                )
                .join(" ")}
            </p>
          )}
        </section>
      )}

      <TransactionForm
        members={ctx.members}
        categories={ctx.categories}
        accounts={ctx.accounts}
        meId={ctx.me.id}
        defaultCurrency={ctx.space.currency}
        today={today()}
        transaction={tx}
        fixed={fixed}
      />
      <form action={deleteTransaction}>
        <input type="hidden" name="id" value={tx.id} />
        <ConfirmButton message="¿Borrar este movimiento? No se puede deshacer." className="btn-ghost w-full text-danger">
          Borrar movimiento
        </ConfirmButton>
      </form>
    </div>
  );
}

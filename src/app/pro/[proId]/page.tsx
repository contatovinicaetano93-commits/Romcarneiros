import Link from "next/link";
import { redirect } from "next/navigation";
import { signOutProfessional } from "@/app/admin/actions";
import { formatDate } from "@/lib/format";
import { RESERVATION_STATUS_LABEL } from "@/lib/labels";
import { getProfessional } from "@/lib/professionals";
import { listAgendaForProfessional } from "@/lib/professional-agenda";
import { expireUnpaidDeposits, reconcileItauDeposits } from "@/lib/payments/expire-deposit";
import { getProSession } from "@/lib/pro-auth";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ProAgendaPage({
  params,
}: {
  params: Promise<{ proId: string }>;
}) {
  await ensureStoreReady();
  await reconcileItauDeposits({ includeCancelled: true });
  await expireUnpaidDeposits();
  const { proId } = await params;
  const session = await getProSession();
  if (!session || session.proId !== proId) {
    redirect(`/pro/login?pro=${encodeURIComponent(proId)}`);
  }

  const pro = getProfessional(proId);
  if (!pro) redirect("/pro/login");

  const agenda = listAgendaForProfessional(proId);
  const byDate = new Map<string, typeof agenda>();
  for (const item of agenda) {
    const list = byDate.get(item.date) ?? [];
    list.push(item);
    byDate.set(item.date, list);
  }

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 py-8">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-olive">
            {pro.roleLabel}
          </p>
          <h1 className="mt-1 font-sans text-3xl font-bold text-ink">{pro.name}</h1>
          <p className="mt-1 text-sm text-ink/55">Sua agenda · só o necessário para atender</p>
        </div>
        <form action={signOutProfessional}>
          <button
            type="submit"
            className="rounded-full border border-ink/15 px-3 py-2 text-xs font-semibold text-ink/70"
          >
            Sair
          </button>
        </form>
      </div>

      <div className="mt-6 space-y-5">
        {agenda.length === 0 ? (
          <p className="rounded-2xl border border-ink/10 bg-foam px-4 py-6 text-sm text-ink/55">
            Nenhum horário alocado ainda.
          </p>
        ) : (
          [...byDate.entries()].map(([date, items]) => (
            <section key={date}>
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-[0.12em] text-olive">
                {formatDate(date)}
              </h2>
              <ul className="space-y-2">
                {items.map((item) => (
                  <li
                    key={`${item.reservationId}-${item.serviceId}-${item.startTime}`}
                    className="rounded-2xl border border-ink/10 bg-foam px-4 py-3"
                  >
                    <p className="text-lg font-semibold text-ink">
                      {item.startTime}–{item.endTime}
                    </p>
                    <p className="mt-1 font-medium text-ink">{item.serviceName}</p>
                    <p className="mt-1 text-sm text-ink/60">
                      {item.customerName} · {item.customerPhone}
                    </p>
                    <p className="mt-1 text-xs text-ink/45">
                      {RESERVATION_STATUS_LABEL[item.status]}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      <p className="mt-8 text-center text-xs text-ink/40">
        Problemas de acesso?{" "}
        <Link href="/pro/login" className="underline-offset-2 hover:underline">
          Trocar profissional
        </Link>
      </p>
    </main>
  );
}

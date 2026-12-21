import { PageHeader } from "@/components/admin/PageHeader";
import { formatBRL, formatDate } from "@/lib/format";
import { buildInsightsSnapshot } from "@/lib/insights";
import { RESERVATION_STATUS_LABEL } from "@/lib/labels";
import { expireUnpaidDeposits } from "@/lib/payments/expire-deposit";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function InsightsPage() {
  await ensureStoreReady();
  await expireUnpaidDeposits();
  const insights = buildInsightsSnapshot();

  return (
    <div className="space-y-8">
      <PageHeader
        title="Insights"
        description="Leitura comprimida da operação: reservas, caixa e carga por profissional."
      />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-2xl border border-ink/10 bg-foam p-4">
          <p className="text-[11px] uppercase tracking-wide text-ink/40">Reservas</p>
          <p className="mt-1 text-2xl font-semibold text-ink">{insights.reservationsTotal}</p>
        </article>
        <article className="rounded-2xl border border-ink/10 bg-foam p-4">
          <p className="text-[11px] uppercase tracking-wide text-ink/40">Sinal pago</p>
          <p className="mt-1 text-2xl font-semibold text-ink">{insights.sinalPaidLabel}</p>
        </article>
        <article className="rounded-2xl border border-ink/10 bg-foam p-4">
          <p className="text-[11px] uppercase tracking-wide text-ink/40">Restante pago</p>
          <p className="mt-1 text-2xl font-semibold text-ink">{insights.restantePaidLabel}</p>
        </article>
        <article className="rounded-2xl border border-ink/10 bg-foam p-4">
          <p className="text-[11px] uppercase tracking-wide text-ink/40">Restante em aberto</p>
          <p className="mt-1 text-2xl font-semibold text-ink">{insights.restantePendingLabel}</p>
        </article>
      </section>

      <section className="rounded-2xl border border-ink/10 bg-foam p-5">
        <h2 className="font-sans text-lg font-semibold text-ink">Status das reservas</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {(Object.keys(insights.byStatus) as Array<keyof typeof insights.byStatus>).map(
            (status) => (
              <li
                key={status}
                className="flex items-center justify-between rounded-xl bg-mist/70 px-3 py-2 text-sm"
              >
                <span className="text-ink/60">{RESERVATION_STATUS_LABEL[status]}</span>
                <span className="font-semibold text-ink">{insights.byStatus[status]}</span>
              </li>
            ),
          )}
        </ul>
        <p className="mt-3 text-xs text-ink/45">
          Sinais cancelados (PIX expirado / desistência): {insights.cancelledSinalLabel}
        </p>
      </section>

      <section className="rounded-2xl border border-ink/10 bg-foam p-5">
        <h2 className="font-sans text-lg font-semibold text-ink">Recebido por canal</h2>
        {insights.byChannelPaid.length === 0 ? (
          <p className="mt-3 text-sm text-ink/50">Nenhum pagamento confirmado ainda.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {insights.byChannelPaid.map((row) => (
              <li
                key={row.channel}
                className="flex items-center justify-between rounded-xl bg-mist/70 px-3 py-2 text-sm"
              >
                <span className="text-ink/65">
                  {row.label} · {row.count}x
                </span>
                <span className="font-semibold text-ink">{formatBRL(row.cents)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-ink/10 bg-foam p-5">
        <h2 className="font-sans text-lg font-semibold text-ink">Por dia</h2>
        <ul className="mt-3 space-y-2">
          {insights.byDay.map((row) => (
            <li
              key={row.date}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-mist/70 px-3 py-2 text-sm"
            >
              <span className="text-ink/65">
                {formatDate(row.date)} · {row.reservations} reserva
                {row.reservations === 1 ? "" : "s"}
              </span>
              <span className="font-semibold text-ink">{row.paidLabel}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-ink/10 bg-foam p-5">
        <h2 className="font-sans text-lg font-semibold text-ink">Carga por profissional</h2>
        <ul className="mt-3 space-y-2">
          {insights.byProfessional.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-mist/70 px-3 py-2 text-sm"
            >
              <span className="text-ink/65">{row.name}</span>
              <span className="text-ink/80">
                {row.appointments} atendimento{row.appointments === 1 ? "" : "s"}
                {row.nextDate ? ` · próximo ${formatDate(row.nextDate)}` : ""}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

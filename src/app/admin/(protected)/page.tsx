import { DayOverviewPanel } from "@/components/admin/DayOverviewPanel";
import { OperationFlow } from "@/components/admin/OperationFlow";
import { OpsChecklist } from "@/components/admin/OpsChecklist";
import { PageHeader } from "@/components/admin/PageHeader";
import { KpiCard } from "@/components/admin/KpiCard";
import { OPERATION } from "@/lib/constants";
import { buildDayOverview } from "@/lib/day-overview";
import { formatBRL } from "@/lib/format";
import { expireUnpaidDeposits } from "@/lib/payments/expire-deposit";
import { todayIsoSaoPaulo } from "@/lib/payments/rede/sync";
import {
  countReservationsByStatus,
  ensureStoreReady,
  listReservations,
  sumPaidDepositCents,
} from "@/lib/store";

export const dynamic = "force-dynamic";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function resolveOverviewDate(raw: string | undefined): string {
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    if (raw >= OPERATION.startDate && raw <= OPERATION.endDate) return raw;
  }

  const today = todayIsoSaoPaulo();
  if (today >= OPERATION.startDate && today <= OPERATION.endDate) return today;
  return OPERATION.startDate;
}

export default async function AdminHomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Next.js pode renderizar page em paralelo com o layout — hidratar e expirar aqui.
  await ensureStoreReady();
  await expireUnpaidDeposits();
  const params = await searchParams;
  const overviewDate = resolveOverviewDate(firstParam(params.dia));
  const dayOverview = buildDayOverview(overviewDate);

  const reservations = listReservations();
  const confirmed = countReservationsByStatus("confirmed");
  const noShows = countReservationsByStatus("no_show");
  const depositPaid = sumPaidDepositCents();

  const busyDates = [
    ...new Set(
      reservations
        .filter((reservation) => reservation.status !== "cancelled")
        .map((reservation) => reservation.date),
    ),
  ].sort();

  return (
    <div className="space-y-8">
      <PageHeader
        title="Visão geral"
        description="Painel da operação Rom Carneiros — Amanda no comando do chão de loja."
      />

      <DayOverviewPanel overview={dayOverview} busyDates={busyDates} />

      <section className="space-y-3">
        <h2 className="font-sans text-lg font-semibold text-ink">Temporada inteira</h2>
        <p className="text-sm text-ink/55">Totais acumulados de todas as datas.</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard label="Reservas" value={String(reservations.length)} />
          <KpiCard label="Confirmadas" value={String(confirmed)} />
          <KpiCard label="Sinal recebido" value={formatBRL(depositPaid)} />
          <KpiCard label="No-shows" value={String(noShows)} />
        </div>
      </section>

      <OpsChecklist />
      <OperationFlow />
    </div>
  );
}

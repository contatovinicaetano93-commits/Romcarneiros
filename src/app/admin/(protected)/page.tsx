import { OperationFlow } from "@/components/admin/OperationFlow";
import { OpsChecklist } from "@/components/admin/OpsChecklist";
import { PageHeader } from "@/components/admin/PageHeader";
import { KpiCard } from "@/components/admin/KpiCard";
import { formatBRL } from "@/lib/format";
import {
  countReservationsByStatus,
  ensureStoreReady,
  listReservations,
  sumPaidDepositCents,
} from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  // Next.js pode renderizar page em paralelo com o layout — hidratar aqui também.
  await ensureStoreReady();

  const reservations = listReservations();
  const confirmed = countReservationsByStatus("confirmed");
  const noShows = countReservationsByStatus("no_show");
  const depositPaid = sumPaidDepositCents();

  return (
    <div className="space-y-8">
      <PageHeader
        title="Visão geral"
        description="Painel da operação Rom Carneiros — Amanda no comando do chão de loja."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Reservas" value={String(reservations.length)} />
        <KpiCard label="Confirmadas" value={String(confirmed)} />
        <KpiCard label="Sinal recebido" value={formatBRL(depositPaid)} />
        <KpiCard label="No-shows" value={String(noShows)} />
      </div>
      <OpsChecklist />
      <OperationFlow />
    </div>
  );
}

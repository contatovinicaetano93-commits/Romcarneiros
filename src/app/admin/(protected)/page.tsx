import { OperationFlow } from "@/components/admin/OperationFlow";
import { OpsChecklist } from "@/components/admin/OpsChecklist";
import { PageHeader } from "@/components/admin/PageHeader";
import { KpiCard } from "@/components/admin/KpiCard";
import { formatBRL } from "@/lib/format";
import {
  countReservationsByStatus,
  getDurableStoreCounts,
  listReservations,
  sumPaidDepositCents,
} from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const reservations = listReservations();
  const confirmed = countReservationsByStatus("confirmed");
  const noShows = countReservationsByStatus("no_show");
  const depositPaid = sumPaidDepositCents();
  const durable = await getDurableStoreCounts();
  const memoryEmpty = reservations.length === 0;
  const dbHasData = (durable.reservations ?? 0) > 0;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Visão geral"
        description="Painel da operação Rom Carneiros — Amanda no comando do chão de loja."
      />
      {memoryEmpty && dbHasData ? (
        <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          Banco tem {durable.reservations} reserva(s), mas a memória desta página veio vazia.
          Atualize a página; se continuar, avise o time técnico.
        </p>
      ) : null}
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

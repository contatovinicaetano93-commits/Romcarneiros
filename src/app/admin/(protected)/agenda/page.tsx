import { AgendaBoard } from "@/components/admin/AgendaBoard";
import { PageHeader } from "@/components/admin/PageHeader";
import { OPERATION } from "@/lib/constants";
import { ensureStoreReady, listReservations } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function AdminAgendaPage() {
  await ensureStoreReady();
  const reservations = listReservations().filter(
    (r) => r.status !== "cancelled" && r.status !== "no_show",
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Chão de loja"
        title="Agenda"
        description={`Horários das ${OPERATION.openHour}h às ${OPERATION.closeHour}h. A Amanda confirma a sequência no local; serviços do mesmo cliente ficam em seguida.`}
      />
      <AgendaBoard reservations={reservations} />
    </div>
  );
}

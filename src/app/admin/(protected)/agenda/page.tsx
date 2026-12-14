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
        description={`Horários das ${OPERATION.openHour}h às ${OPERATION.closeHour}h. Toque no card para ver serviços, faixa de horário e restante. Vários serviços do mesmo pedido entram em sequência no mesmo bloco — sem marcar um em cima do outro.`}
      />
      <AgendaBoard reservations={reservations} />
    </div>
  );
}

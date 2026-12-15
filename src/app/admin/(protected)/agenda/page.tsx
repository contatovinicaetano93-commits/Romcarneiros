import { AgendaBoard } from "@/components/admin/AgendaBoard";
import { PageHeader } from "@/components/admin/PageHeader";
import { OPERATION } from "@/lib/constants";
import { ensureStoreReady, findPendingRestante, listReservations } from "@/lib/store";
import type { LedgerEntry } from "@/lib/types";

export const dynamic = "force-dynamic";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AdminAgendaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureStoreReady();
  const params = await searchParams;
  const baixa = firstParam(params.baixa);
  const cancelar = firstParam(params.cancelar);
  const flashCliente = firstParam(params.cliente);
  const msg = firstParam(params.msg);

  const reservations = listReservations().filter(
    (r) => r.status !== "cancelled" && r.status !== "no_show",
  );

  const pendingByReservationId = new Map<string, LedgerEntry>();
  for (const reservation of reservations) {
    const pending = findPendingRestante(reservation.id);
    if (pending) pendingByReservationId.set(reservation.id, pending);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Chão de loja"
        title="Agenda"
        description={`Horários das ${OPERATION.openHour}h às ${OPERATION.closeHour}h. Toque no card para ver serviços, profissional e restante. Após cobrar na Rede, use PIX Rede ou Cartão — ou vá em Caixa.`}
      />

      {baixa === "ok" ? (
        <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Restante baixado. A reserva foi marcada como concluída.
        </p>
      ) : null}
      {baixa === "erro" ? (
        <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível baixar o restante."}
        </p>
      ) : null}
      {cancelar === "ok" ? (
        <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Reserva cancelada{flashCliente ? ` de ${flashCliente}` : ""}. Horário liberado.
        </p>
      ) : null}
      {cancelar === "erro" ? (
        <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível cancelar a reserva."}
        </p>
      ) : null}

      <AgendaBoard
        reservations={reservations}
        pendingByReservationId={pendingByReservationId}
      />
    </div>
  );
}

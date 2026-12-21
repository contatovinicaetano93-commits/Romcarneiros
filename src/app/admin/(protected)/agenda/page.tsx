import Link from "next/link";
import { AgendaBoard } from "@/components/admin/AgendaBoard";
import { PageHeader } from "@/components/admin/PageHeader";
import { OPERATION } from "@/lib/constants";
import { expireUnpaidDeposits } from "@/lib/payments/expire-deposit";
import { todayIsoSaoPaulo } from "@/lib/payments/rede/sync";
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
  await expireUnpaidDeposits();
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

  const printDay = todayIsoSaoPaulo();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Chão de loja"
        title="Agenda"
        description={`Horários das ${OPERATION.openHour}h às ${OPERATION.closeHour}h. Toque no card para ver serviços, profissional e restante. Após cobrar na Rede, use PIX Rede ou Cartão — ou vá em Caixa.`}
      />

      <div className="flex flex-wrap gap-2">
        <Link
          href={`/admin/imprimir?dia=${printDay}&modo=preenchida`}
          className="rounded-full border border-ink/15 bg-foam px-4 py-2 text-sm font-medium text-ink transition hover:border-olive/40"
        >
          Imprimir dia (sistema)
        </Link>
        <Link
          href={`/admin/imprimir?dia=${printDay}&modo=branco`}
          className="rounded-full border border-ink/15 bg-mist px-4 py-2 text-sm font-medium text-ink/80 transition hover:border-olive/40"
        >
          Imprimir grade em branco
        </Link>
      </div>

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

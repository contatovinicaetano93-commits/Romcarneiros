import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { ReservasKanban, type ReservasKanbanItem } from "@/components/admin/ReservasKanban";
import { buildReservationDetail } from "@/lib/reservation-detail";
import {
  ensureStoreReady,
  findLedgerByExternalReference,
  findPendingRestante,
  listReservations,
} from "@/lib/store";

export const dynamic = "force-dynamic";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function suggestedRestanteCents(totalCents: number | null, depositCents: number): number | null {
  if (totalCents == null) return null;
  return Math.max(totalCents - depositCents, 0);
}

export default async function ReservasPage({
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

  const items: ReservasKanbanItem[] = listReservations().map((reservation) => {
    const detail = buildReservationDetail(reservation);
    const pending = findPendingRestante(reservation.id);
    const suggested = suggestedRestanteCents(reservation.totalCents, reservation.depositCents);
    const depositLedger = reservation.depositExternalReference
      ? findLedgerByExternalReference(reservation.depositExternalReference)
      : undefined;
    const depositChannel =
      depositLedger?.channel ?? (reservation.depositPaymentUrl ? "pix_conta" : null);
    const canChargeDeposit =
      reservation.status === "pending_deposit" &&
      (depositChannel === "pix_conta" ||
        depositChannel === "card_machine" ||
        depositChannel === "pix_rede");
    return {
      reservation,
      detail,
      settleCents: pending?.amountCents ?? suggested,
      canChargeDeposit,
    };
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reservas"
        description="Três perguntas: quem ainda não pagou, quem pode ser atendida e quem já terminou."
      />

      <Link
        href="/admin/agenda"
        className="inline-flex rounded-full bg-olive px-4 py-2 text-sm font-semibold text-foam"
      >
        Abrir agenda e encaixar
      </Link>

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

      <ReservasKanban items={items} />
    </div>
  );
}

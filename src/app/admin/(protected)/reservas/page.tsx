import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { RescheduleFlash } from "@/components/admin/RescheduleFlash";
import { ReservasKanban, type ReservasKanbanItem } from "@/components/admin/ReservasKanban";
import { rescheduleOptionsById } from "@/lib/reschedule-reservation";
import { UnpaidReservationMessages } from "@/components/admin/UnpaidReservationMessages";
import { buildReservationDetail } from "@/lib/reservation-detail";
import { unpaidReservationMessages } from "@/lib/unpaid-reservation-message";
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
  const troca = firstParam(params.troca);
  const flashCliente = firstParam(params.cliente);
  const flashProfissional = firstParam(params.profissional);
  const falta = firstParam(params.falta);
  const msg = firstParam(params.msg);

  const reservations = listReservations();
  const unpaidMessages = unpaidReservationMessages(
    reservations
      .filter((reservation) => reservation.status === "pending_deposit")
      .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime))
      .map((reservation) => {
        const detail = buildReservationDetail(reservation);
        return {
          date: reservation.date,
          startTime: reservation.startTime,
          customerName: reservation.customerName,
          professionalNames: detail.windows.map((window) => window.professionalName),
        };
      }),
  );
  const unpaidCount = reservations.filter((reservation) => reservation.status === "pending_deposit").length;

  const rescheduleOptions = rescheduleOptionsById(reservations);
  const items: ReservasKanbanItem[] = reservations.map((reservation) => {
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
      rescheduleOptions: rescheduleOptions[reservation.id],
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
      {troca === "ok" ? (
        <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Profissional atualizado
          {flashCliente ? ` para ${flashCliente}` : ""}
          {flashProfissional ? `: ${flashProfissional}` : ""}.
        </p>
      ) : null}
      {troca === "erro" ? (
        <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível trocar o profissional."}
        </p>
      ) : null}

      {falta === "ok" ? (
        <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Falta marcada{flashCliente ? ` para ${flashCliente}` : ""}. Horário liberado. O sinal
          permanece no caixa.
        </p>
      ) : null}
      {falta === "erro" ? (
        <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível marcar a falta."}
        </p>
      ) : null}

      <RescheduleFlash params={params} />

      <UnpaidReservationMessages text={unpaidMessages} count={unpaidCount} />

      <ReservasKanban items={items} />
    </div>
  );
}

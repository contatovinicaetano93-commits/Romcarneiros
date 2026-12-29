import { alertPaidSlotLost } from "@/lib/email/payment-alerts";
import { sendReservationConfirmationEmail } from "@/lib/email/reservation-confirmation";
import { newLedgerId } from "@/lib/ids";
import { balanceExternalReference } from "@/lib/payments/types";
import { assertSlotAvailable, reservationHoldsSlot } from "@/lib/scheduling";
import {
  addLedgerEntry,
  findLedgerByExternalReference,
  findLedgerByTxid,
  getReservation,
  listReservations,
  updateLedgerStatus,
  updateReservation,
} from "@/lib/store";
import type { LedgerEntry, PaymentChannel, PaymentKind, Reservation } from "@/lib/types";

function preferredFromReservation(reservation: Reservation): Record<string, string> | undefined {
  if (!reservation.assignments || reservation.assignments.length === 0) return undefined;
  return Object.fromEntries(
    reservation.assignments.map((assignment) => [assignment.serviceId, assignment.professionalId]),
  );
}

function staffCancelled(reservation: Reservation): boolean {
  return Boolean(reservation.notes?.includes("Cancelada no painel"));
}

function slotStillFree(reservation: Reservation): boolean {
  const slot = assertSlotAvailable({
    date: reservation.date,
    startTime: reservation.startTime,
    serviceIds: reservation.serviceIds,
    reservations: listReservations(),
    excludeReservationId: reservation.id,
    drawKey: reservation.id,
    preferredByService: preferredFromReservation(reservation),
  });
  return slot.ok;
}

export type ItauPaymentEvent = {
  /** paid | failed | refunded | cancelled */
  status: "paid" | "failed" | "refunded" | "cancelled";
  externalReference: string;
  providerPaymentId?: string;
  nsu?: string;
  amountCents?: number;
  paidAt?: string;
  channel?: PaymentChannel;
};

async function ensureRestanteEntry(
  reservationId: string,
  totalCents: number,
  depositCents: number,
) {
  const externalReference = balanceExternalReference(reservationId);
  if (findLedgerByExternalReference(externalReference)) return;

  const amountCents = Math.max(totalCents - depositCents, 0);
  if (amountCents <= 0) return;

  await addLedgerEntry({
    id: newLedgerId("rest"),
    reservationId,
    kind: "restante",
    channel: "card_machine",
    status: "pending",
    amountCents,
    externalReference,
    providerPaymentId: null,
    nsu: null,
    paidAt: null,
    reconciledAt: null,
    createdAt: new Date().toISOString(),
  });
}

export { ensureRestanteEntry };

/**
 * Confirma a reserva depois do sinal pago.
 * Se a expiração já tinha cancelado, só reabre quando o horário ainda está livre.
 */
export async function confirmReservationAfterPaidDeposit(
  reservationId: string,
  depositCents: number,
): Promise<boolean> {
  const reservation = getReservation(reservationId);
  if (!reservation) return false;

  if (reservation.status === "confirmed" || reservation.status === "completed") {
    if (reservation.depositCents !== depositCents) {
      await updateReservation(reservationId, { depositCents });
    }
    return true;
  }

  if (reservation.status === "cancelled") {
    // Cancelamento da equipe não volta sozinho quando o PIX cai depois.
    if (staffCancelled(reservation)) return false;
    const slot = assertSlotAvailable({
      date: reservation.date,
      startTime: reservation.startTime,
      serviceIds: reservation.serviceIds,
      reservations: listReservations(),
      excludeReservationId: reservation.id,
      drawKey: reservation.id,
      preferredByService: preferredFromReservation(reservation),
    });
    if (!slot.ok) {
      console.error(
        "[pix] sinal pago, mas o horário já foi ocupado",
        reservationId,
        slot.error,
      );
      await alertPaidSlotLost(reservation);
      return false;
    }
    await updateReservation(reservationId, {
      status: "confirmed",
      depositCents,
      assignments: slot.assignments,
    });
    const reopened = getReservation(reservationId);
    if (reopened) {
      await sendReservationConfirmationEmail({
        reservation: reopened,
        depositCents,
      });
    }
    return true;
  }

  if (reservation.status === "pending_deposit") {
    // A trava de 2h pode ter caído antes da confirmação. Só confirma se a cadeira ainda estiver livre.
    if (!reservationHoldsSlot(reservation) && !slotStillFree(reservation)) {
      console.error("[pix] sinal pago, mas o horário pendente já foi ocupado", reservationId);
      await alertPaidSlotLost(reservation);
      return false;
    }
    await updateReservation(reservationId, {
      status: "confirmed",
      depositCents,
    });
    const confirmedReservation = getReservation(reservationId);
    if (confirmedReservation) {
      await sendReservationConfirmationEmail({
        reservation: confirmedReservation,
        depositCents,
      });
    }
    return true;
  }

  return false;
}

/**
 * Aplica evento de pagamento (webhook Itaú/Rede ou conciliação) ao ledger e à reserva.
 * `externalReference` / txid no formato gerado por toPixTxid.
 */
export async function applyItauPaymentEvent(event: ItauPaymentEvent): Promise<{
  ok: boolean;
  entry?: LedgerEntry;
  error?: string;
}> {
  const entry =
    findLedgerByTxid(event.externalReference) ||
    (event.providerPaymentId ? findLedgerByTxid(event.providerPaymentId) : undefined);

  if (!entry) {
    return { ok: false, error: "Lançamento não encontrado para a referência/txid" };
  }

  const wasAlreadyPaid = entry.status === "paid";
  const statusBefore = getReservation(entry.reservationId)?.status;
  const wasAlreadyConfirmed = statusBefore === "confirmed" || statusBefore === "completed";
  const paidAt = event.status === "paid" ? (event.paidAt ?? new Date().toISOString()) : null;

  const updated = await updateLedgerStatus(entry.id, event.status, {
    paidAt,
    nsu: event.nsu ?? entry.nsu,
    providerPaymentId: event.providerPaymentId ?? entry.providerPaymentId,
    channel: event.channel,
    amountCents: event.amountCents,
  });

  if (!updated) {
    return { ok: false, error: "Falha ao atualizar lançamento" };
  }

  if (event.status === "paid" && updated.kind === "sinal") {
    const confirmed = await confirmReservationAfterPaidDeposit(
      updated.reservationId,
      event.amountCents ?? updated.amountCents,
    );
    const reservation = getReservation(updated.reservationId);
    if (confirmed && reservation?.totalCents != null) {
      await ensureRestanteEntry(
        updated.reservationId,
        reservation.totalCents,
        event.amountCents ?? updated.amountCents,
      );
    }

    if (confirmed && reservation && !(wasAlreadyPaid && wasAlreadyConfirmed)) {
      await sendReservationConfirmationEmail({
        reservation,
        depositCents: event.amountCents ?? updated.amountCents,
      });
    }
  }

  if (event.status === "paid" && updated.kind === "restante") {
    const reservation = getReservation(updated.reservationId);
    if (reservation?.status === "confirmed") {
      await updateReservation(updated.reservationId, { status: "completed" });
    }
  }

  if (event.status === "refunded" && updated.kind === "sinal") {
    await updateReservation(updated.reservationId, {
      status: "cancelled",
      depositCents: 0,
    });
  }

  return { ok: true, entry: updated };
}

export function assertPaymentKind(value: string): PaymentKind {
  if (value === "sinal" || value === "restante") return value;
  throw new Error(`PaymentKind inválido: ${value}`);
}

/** Payload nativo Itaú Webhook PIX Recebimentos. */
export type ItauPixWebhookBody = {
  pix?: Array<{
    endToEndId?: string;
    endToEndid?: string;
    txid?: string;
    valor?: string;
    horario?: string;
    infoPagador?: string;
  }>;
};

export function parseItauPixWebhook(body: ItauPixWebhookBody): ItauPaymentEvent[] {
  const items = body.pix ?? [];
  const events: ItauPaymentEvent[] = [];

  for (const item of items) {
    const txid = item.txid?.trim();
    if (!txid) continue;

    const valor = item.valor ? Number(item.valor.replace(",", ".")) : NaN;
    const amountCents = Number.isFinite(valor) ? Math.round(valor * 100) : undefined;
    const endToEnd = item.endToEndId || item.endToEndid;

    events.push({
      status: "paid",
      externalReference: txid,
      providerPaymentId: endToEnd || txid,
      nsu: endToEnd || undefined,
      amountCents,
      paidAt: item.horario || new Date().toISOString(),
      channel: "pix_conta",
    });
  }

  return events;
}

import { sendReservationConfirmationEmail } from "@/lib/email/reservation-confirmation";
import { balanceExternalReference } from "@/lib/payments/types";
import {
  addLedgerEntry,
  findLedgerByExternalReference,
  findLedgerByTxid,
  getReservation,
  updateLedgerStatus,
  updateReservation,
} from "@/lib/store";
import type { LedgerEntry, PaymentChannel, PaymentKind } from "@/lib/types";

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
    id: `led_${Date.now()}_rest`,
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
    await updateReservation(updated.reservationId, {
      status: "confirmed",
      depositCents: event.amountCents ?? updated.amountCents,
    });
    const reservation = getReservation(updated.reservationId);
    if (reservation?.totalCents != null) {
      await ensureRestanteEntry(
        updated.reservationId,
        reservation.totalCents,
        event.amountCents ?? updated.amountCents,
      );
    }

    if (!wasAlreadyPaid && reservation) {
      void sendReservationConfirmationEmail({
        reservation,
        depositCents: event.amountCents ?? updated.amountCents,
      });
    }
  }

  if (event.status === "paid" && updated.kind === "restante") {
    const reservation = getReservation(updated.reservationId);
    if (reservation && (reservation.status === "confirmed" || reservation.status === "pending_deposit")) {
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

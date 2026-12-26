import { sendPaymentNotCompletedEmail } from "@/lib/email/payment-not-completed";
import { getItauCobStatus, isItauConfigured } from "@/lib/payments/itau/client";
import {
  applyItauPaymentEvent,
  confirmReservationAfterPaidDeposit,
} from "@/lib/payments/reconcile";
import { PENDING_DEPOSIT_HOLD_MS } from "@/lib/scheduling";
import {
  cancelPendingReservation,
  ensureStoreReady,
  findLedgerByExternalReference,
  getReservation,
  listReservations,
  updateLedgerStatus,
} from "@/lib/store";
import type { Reservation } from "@/lib/types";

/** Janela do PIX (cob) — alinhada ao Itaú; default 1h. */
export function depositPaymentWindowMs(): number {
  const seconds = Number(process.env.ITAU_PIX_EXPIRACAO_SEGUNDOS || 3600);
  if (!Number.isFinite(seconds) || seconds <= 0) return 60 * 60 * 1000;
  return Math.round(seconds * 1000);
}

function depositLedger(reservation: Reservation) {
  return reservation.depositExternalReference
    ? findLedgerByExternalReference(reservation.depositExternalReference)
    : undefined;
}

/**
 * Cancela pending_deposit quando o PIX/hold expirou sem pagamento.
 * Usa o menor entre expiração da cob e a trava de horário (2h).
 * PayPal usa a trava de 2h: a janela do PIX não vale para esse checkout.
 */
export function isUnpaidDepositExpired(
  reservation: Reservation,
  nowMs = Date.now(),
): boolean {
  if (reservation.status !== "pending_deposit") return false;
  const created = Date.parse(reservation.createdAt);
  if (!Number.isFinite(created)) return false;

  const ledger = depositLedger(reservation);
  // Maquininha não expira sozinha: a Amanda confirma depois que a máquina
  // aprova, ou cancela se a cliente desistir. Senão um sinal já cobrado
  // poderia perder o horário.
  if (ledger?.channel === "card_machine" || ledger?.channel === "pix_rede") {
    return false;
  }
  if (ledger?.status === "paid") return false;

  const windowMs =
    ledger?.channel === "paypal"
      ? PENDING_DEPOSIT_HOLD_MS
      : Math.min(depositPaymentWindowMs(), PENDING_DEPOSIT_HOLD_MS);
  return nowMs - created >= windowMs;
}

type CobSettle = "paid" | "unpaid" | "unknown";

async function settleIfItauAlreadyPaid(reservation: Reservation): Promise<CobSettle> {
  const txid = reservation.depositExternalReference;
  if (!txid) return "unpaid";

  const ledger = depositLedger(reservation);
  if (ledger && ledger.channel !== "pix_conta") return "unpaid";
  if (ledger?.kind === "sinal" && ledger.status === "paid") {
    const confirmed = await confirmReservationAfterPaidDeposit(
      reservation.id,
      ledger.amountCents,
    );
    return confirmed ? "paid" : "unknown";
  }

  // Sem resposta do Itaú não dá para tratar como não pago.
  if (!isItauConfigured()) return "unknown";

  const cob = await getItauCobStatus(txid);
  if (!cob) return "unknown";
  if (!cob.paid) return "unpaid";

  const result = await applyItauPaymentEvent({
    status: "paid",
    externalReference: txid,
    providerPaymentId: cob.endToEndId || cob.txid,
    nsu: cob.endToEndId || undefined,
    amountCents: cob.amountCents ?? ledger?.amountCents ?? reservation.depositCents,
    paidAt: cob.paidAt || new Date().toISOString(),
    channel: "pix_conta",
  });
  if (!result.ok) return "unknown";
  const updated = getReservation(reservation.id);
  if (updated?.status === "confirmed" || updated?.status === "completed") return "paid";
  return "unknown";
}

/**
 * Webhook do Itaú pode falhar. Antes de expirar, e também nas fichas
 * canceladas pelo prazo, consulta a cob e confirma se o PIX já caiu.
 */
export async function reconcileItauDeposits(options?: {
  reservationId?: string;
  includeCancelled?: boolean;
}): Promise<{ confirmed: string[] }> {
  const confirmed: string[] = [];
  const candidates = listReservations().filter((reservation) => {
    if (options?.reservationId && reservation.id !== options.reservationId) {
      return false;
    }
    if (!reservation.depositExternalReference) return false;
    const ledger = depositLedger(reservation);
    if (ledger && ledger.channel !== "pix_conta") return false;
    if (reservation.status === "pending_deposit") return true;
    if (!options?.includeCancelled || reservation.status !== "cancelled") return false;
    if (!ledger || ledger.kind !== "sinal") return false;
    return ledger.status === "cancelled" || ledger.status === "paid";
  });

  for (const reservation of candidates) {
    const settled = await settleIfItauAlreadyPaid(reservation);
    if (settled === "paid") confirmed.push(reservation.id);
  }

  return { confirmed };
}

export async function expireUnpaidDeposits(options?: {
  nowMs?: number;
  reservationId?: string;
}): Promise<{ expired: string[]; confirmed: string[] }> {
  const nowMs = options?.nowMs ?? Date.now();
  const expired: string[] = [];
  const confirmed: string[] = [];

  const candidates = listReservations().filter((reservation) => {
    if (options?.reservationId && reservation.id !== options.reservationId) {
      return false;
    }
    return isUnpaidDepositExpired(reservation, nowMs);
  });

  for (const reservation of candidates) {
    const current = getReservation(reservation.id);
    if (!current || current.status !== "pending_deposit") continue;
    if (!isUnpaidDepositExpired(current, nowMs)) continue;

    const ledger = depositLedger(current);
    // Sinal já pago: não cancela a ficha nem libera o horário.
    if (ledger?.kind === "sinal" && ledger.status === "paid") {
      const settled = await confirmReservationAfterPaidDeposit(
        current.id,
        ledger.amountCents,
      );
      if (settled) confirmed.push(current.id);
      continue;
    }

    if (!ledger || ledger.channel === "pix_conta") {
      const settled = await settleIfItauAlreadyPaid(current);
      if (settled === "paid") {
        confirmed.push(current.id);
        continue;
      }
      // Consulta falhou: mantém a ficha para não cancelar um PIX já pago.
      if (settled === "unknown") continue;
    }

    const updated = await cancelPendingReservation(current.id);
    if (!updated) continue;

    // Relê o banco: o pagamento pode ter caído enquanto a ficha era cancelada.
    await ensureStoreReady();
    const liveLedger = depositLedger(current);
    if (liveLedger?.kind === "sinal" && liveLedger.status === "paid") {
      const reopened = await confirmReservationAfterPaidDeposit(
        current.id,
        liveLedger.amountCents,
      );
      if (reopened) confirmed.push(current.id);
      continue;
    }
    if (liveLedger && liveLedger.kind === "sinal" && liveLedger.status === "pending") {
      await updateLedgerStatus(liveLedger.id, "cancelled");
    }

    expired.push(current.id);
    void sendPaymentNotCompletedEmail({ reservation: updated });
  }

  return { expired, confirmed };
}

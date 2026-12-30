import {
  LEGACY_PENDING_DEPOSIT_HOLD_MS,
  LEGACY_PIX_EXPIRATION_SECONDS,
  PAYMENT_CONFIRMATION_GRACE_MS,
  pendingDepositHoldMs,
  reservationPixExpirationSeconds,
  reservationUsesShortHold,
} from "@/lib/booking-hold";
import { reservationWasReplacedByCustomer } from "@/lib/own-pending-hold";
import { sendPaymentNotCompletedEmail } from "@/lib/email/payment-not-completed";
import { isItauConfigured, proveItauDepositPaid } from "@/lib/payments/itau/client";
import {
  applyItauPaymentEvent,
  confirmReservationAfterPaidDeposit,
} from "@/lib/payments/reconcile";
import {
  cancelPendingReservation,
  ensureStoreReady,
  findLedgerByExternalReference,
  getReservation,
  listReservations,
  updateLedgerStatus,
} from "@/lib/store";
import type { Reservation } from "@/lib/types";

/** Espera depois do prazo do PIX antes de dizer que não confirmou. Cobre atraso do banco. */
export { PAYMENT_CONFIRMATION_GRACE_MS };

/** Janela do PIX (cob). Fichas novas gravam o prazo; as antigas seguem 1h. */
export function depositPaymentWindowMs(reservation?: { pixExpirationSeconds?: number }): number {
  if (reservation?.pixExpirationSeconds != null && reservation.pixExpirationSeconds > 0) {
    return reservation.pixExpirationSeconds * 1000;
  }
  return LEGACY_PIX_EXPIRATION_SECONDS * 1000;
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

  const holdMs = pendingDepositHoldMs(reservation);
  const windowMs =
    ledger?.channel === "paypal"
      ? holdMs
      : Math.min(depositPaymentWindowMs(reservation), holdMs);
  return nowMs - created >= windowMs;
}

/**
 * Só então dá para avisar que a reserva não confirmou.
 * O prazo do PIX já passou e ainda houve tempo para o banco concluir a consulta.
 */
export function isUnpaidDepositNoticeReady(
  reservation: Reservation,
  nowMs = Date.now(),
): boolean {
  if (!isUnpaidDepositExpired(reservation, nowMs)) return false;
  const ledger = depositLedger(reservation);
  if (ledger?.channel === "paypal") return true;
  const created = Date.parse(reservation.createdAt);
  if (!Number.isFinite(created)) return false;
  const holdMs = reservationUsesShortHold(reservation)
    ? pendingDepositHoldMs(reservation)
    : LEGACY_PENDING_DEPOSIT_HOLD_MS;
  const windowMs = Math.min(reservationPixExpirationSeconds(reservation) * 1000, holdMs);
  const noticeAt = Math.min(windowMs + PAYMENT_CONFIRMATION_GRACE_MS, holdMs);
  return nowMs - created >= noticeAt;
}

type CobSettle = "paid" | "unpaid" | "unknown";

async function settleIfItauAlreadyPaid(reservation: Reservation): Promise<CobSettle> {
  const txid = reservation.depositExternalReference;
  if (!txid) return "unpaid";

  const ledger = depositLedger(reservation);
  if (ledger && ledger.channel !== "pix_conta") return "unpaid";

  // Sem resposta do Itaú não dá para tratar como não pago, nem como pago.
  if (!isItauConfigured()) return "unknown";

  const proof = await proveItauDepositPaid(txid, reservation.depositCents);
  if (proof.state === "unknown" || proof.state === "short") return "unknown";
  if (proof.state === "unpaid") return "unpaid";
  const cob = proof.cob;

  const result = await applyItauPaymentEvent({
    status: "paid",
    externalReference: txid,
    providerPaymentId: cob.endToEndId || cob.txid,
    nsu: cob.endToEndId || undefined,
    amountCents: cob.amountCents ?? reservation.depositCents,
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
    // Pendente também: a expiração pode ter cancelado a ficha antes de fechar o lançamento.
    return (
      ledger.status === "cancelled" || ledger.status === "paid" || ledger.status === "pending"
    );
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
  date?: string;
  /** Só o cron e o painel fecham sinais antigos, para a agenda pública não esperar o Itaú. */
  repairCancelled?: boolean;
}): Promise<{ expired: string[]; confirmed: string[] }> {
  const nowMs = options?.nowMs ?? Date.now();
  const expired: string[] = [];
  const confirmed: string[] = [];

  const candidates = listReservations().filter((reservation) => {
    if (options?.reservationId && reservation.id !== options.reservationId) {
      return false;
    }
    if (options?.date && reservation.date !== options.date) {
      return false;
    }
    return isUnpaidDepositNoticeReady(reservation, nowMs);
  });

  for (const reservation of candidates) {
    const current = getReservation(reservation.id);
    if (!current || current.status !== "pending_deposit") continue;
    if (!isUnpaidDepositNoticeReady(current, nowMs)) continue;

    const ledger = depositLedger(current);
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
    const live = getReservation(current.id) ?? updated;
    const closed = await closeUnpaidPixIfProven(live);
    if (closed === "paid") {
      confirmed.push(live.id);
      continue;
    }
    // Consulta falhou depois do cancelamento: a próxima rodada fecha o sinal.
    if (closed === "unknown") continue;

    expired.push(live.id);
    if (!reservationWasReplacedByCustomer(live)) {
      await sendPaymentNotCompletedEmail({ reservation: live });
    }
  }

  if (options?.repairCancelled || options?.reservationId) {
    const repaired = await closeCancelledPendingPix(options?.reservationId);
    for (const id of repaired.confirmed) {
      if (!confirmed.includes(id)) confirmed.push(id);
    }
    for (const id of repaired.expired) {
      if (!expired.includes(id)) expired.push(id);
    }
  }

  return { expired, confirmed };
}

/**
 * Depois que a ficha já saiu de pending, ainda falta provar o PIX.
 * Sem prova, o lançamento continua pendente para não perder um pagamento atrasado.
 */
async function closeUnpaidPixIfProven(
  reservation: Reservation,
): Promise<"paid" | "unpaid" | "unknown" | "skipped"> {
  const ledger = depositLedger(reservation);
  if (ledger && ledger.channel !== "pix_conta") {
    if (ledger.kind === "sinal" && ledger.status === "pending") {
      await updateLedgerStatus(ledger.id, "cancelled");
    }
    return "skipped";
  }

  const settled = await settleIfItauAlreadyPaid(reservation);
  if (settled !== "unpaid") return settled;

  const liveLedger = depositLedger(reservation);
  if (liveLedger && liveLedger.kind === "sinal" && liveLedger.status === "pending") {
    await updateLedgerStatus(liveLedger.id, "cancelled");
  }
  return "unpaid";
}

/** Fecha sinais PIX que ficaram pendentes depois que a ficha já tinha sido cancelada. */
async function closeCancelledPendingPix(
  reservationId?: string,
): Promise<{
  expired: string[];
  confirmed: string[];
}> {
  const expired: string[] = [];
  const confirmed: string[] = [];

  const candidates = listReservations().filter((reservation) => {
    if (reservationId && reservation.id !== reservationId) return false;
    if (reservation.status !== "cancelled") return false;
    const ledger = depositLedger(reservation);
    return Boolean(
      reservation.depositExternalReference &&
        ledger?.kind === "sinal" &&
        ledger.channel === "pix_conta" &&
        ledger.status === "pending",
    );
  });

  for (const reservation of candidates) {
    const current = getReservation(reservation.id);
    if (!current || current.status !== "cancelled") continue;
    const ledger = depositLedger(current);
    if (!ledger || ledger.status !== "pending") continue;

    const closed = await closeUnpaidPixIfProven(current);
    if (closed === "paid") {
      confirmed.push(current.id);
      continue;
    }
    if (closed !== "unpaid") continue;

    expired.push(current.id);
    if (
      !current.notes?.includes("Cancelada no painel") &&
      !reservationWasReplacedByCustomer(current)
    ) {
      await sendPaymentNotCompletedEmail({ reservation: current });
    }
  }

  return { expired, confirmed };
}

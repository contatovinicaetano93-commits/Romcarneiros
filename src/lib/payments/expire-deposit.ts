import { sendPaymentNotCompletedEmail } from "@/lib/email/payment-not-completed";
import { PENDING_DEPOSIT_HOLD_MS } from "@/lib/scheduling";
import {
  cancelPendingReservation,
  ensureStoreReady,
  findLedgerByExternalReference,
  getReservation,
  listReservations,
  updateLedgerStatus,
  updateReservation,
} from "@/lib/store";
import type { Reservation } from "@/lib/types";

/** Janela do PIX (cob) — alinhada ao Itaú; default 1h. */
export function depositPaymentWindowMs(): number {
  const seconds = Number(process.env.ITAU_PIX_EXPIRACAO_SEGUNDOS || 3600);
  if (!Number.isFinite(seconds) || seconds <= 0) return 60 * 60 * 1000;
  return Math.round(seconds * 1000);
}

/**
 * Cancela pending_deposit quando o PIX/hold expirou sem pagamento.
 * Usa o menor entre expiração da cob e a trava de horário (2h).
 */
export function isUnpaidDepositExpired(
  reservation: Reservation,
  nowMs = Date.now(),
): boolean {
  if (reservation.status !== "pending_deposit") return false;
  const created = Date.parse(reservation.createdAt);
  if (!Number.isFinite(created)) return false;

  const ledger = reservation.depositExternalReference
    ? findLedgerByExternalReference(reservation.depositExternalReference)
    : undefined;
  // Maquininha não expira sozinha: a Amanda confirma depois que a máquina
  // aprova, ou cancela se a cliente desistir. Senão um sinal já cobrado
  // poderia perder o horário.
  if (ledger?.channel === "card_machine" || ledger?.channel === "pix_rede") {
    return false;
  }
  const windowMs = Math.min(depositPaymentWindowMs(), PENDING_DEPOSIT_HOLD_MS);
  return nowMs - created >= windowMs;
}

export async function expireUnpaidDeposits(options?: {
  nowMs?: number;
  reservationId?: string;
}): Promise<{ expired: string[] }> {
  const nowMs = options?.nowMs ?? Date.now();
  const expired: string[] = [];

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

    const ledger = current.depositExternalReference
      ? findLedgerByExternalReference(current.depositExternalReference)
      : undefined;
    // Sinal já pago: não cancela a ficha nem libera o horário.
    if (ledger?.kind === "sinal" && ledger.status === "paid") continue;

    const updated = await cancelPendingReservation(current.id);
    if (!updated) continue;

    // Relê o banco: o pagamento pode ter caído enquanto a ficha era cancelada.
    await ensureStoreReady();
    const liveLedger = current.depositExternalReference
      ? findLedgerByExternalReference(current.depositExternalReference)
      : undefined;
    if (liveLedger?.kind === "sinal" && liveLedger.status === "paid") {
      await updateReservation(current.id, { status: "confirmed" });
      continue;
    }
    if (liveLedger && liveLedger.kind === "sinal" && liveLedger.status === "pending") {
      await updateLedgerStatus(liveLedger.id, "cancelled");
    }

    expired.push(current.id);
    void sendPaymentNotCompletedEmail({ reservation: updated });
  }

  return { expired };
}

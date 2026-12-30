import { REPLACED_BY_CUSTOMER_NOTE } from "@/lib/own-pending-hold";
import { isItauConfigured, proveItauDepositPaid } from "@/lib/payments/itau/client";
import { applyItauPaymentEvent } from "@/lib/payments/reconcile";
import {
  cancelPendingReservation,
  findLedgerByExternalReference,
  getReservation,
} from "@/lib/store";
import type { Reservation } from "@/lib/types";

export type ProveDeposit = (
  reservation: Reservation,
) => Promise<"paid" | "unpaid" | "unknown">;

async function proveSiteDeposit(reservation: Reservation): Promise<"paid" | "unpaid" | "unknown"> {
  const ledger = reservation.depositExternalReference
    ? findLedgerByExternalReference(reservation.depositExternalReference)
    : undefined;
  if (ledger?.status === "paid") return "paid";
  if (!reservation.depositExternalReference) return "unpaid";
  if (!isItauConfigured()) return "unknown";

  const proof = await proveItauDepositPaid(
    reservation.depositExternalReference,
    reservation.depositCents,
  );
  if (proof.state === "unknown" || proof.state === "short") return "unknown";
  if (proof.state === "unpaid") return "unpaid";

  const cob = proof.cob;
  const applied = await applyItauPaymentEvent({
    status: "paid",
    externalReference: reservation.depositExternalReference,
    providerPaymentId: cob.endToEndId || cob.txid,
    nsu: cob.endToEndId || undefined,
    amountCents: cob.amountCents ?? reservation.depositCents,
    paidAt: cob.paidAt || new Date().toISOString(),
    channel: "pix_conta",
  });
  if (!applied.ok) return "unknown";
  const updated = getReservation(reservation.id);
  if (updated?.status === "confirmed" || updated?.status === "completed") return "paid";
  return "unknown";
}

/**
 * Antes de refazer a reserva, confere o PIX antigo.
 * Só cancela depois de prova de que não foi pago.
 * Consulta falhou: não libera o horário.
 */
export async function releaseOwnUnpaidHolds(
  reservationIds: string[],
  prove: ProveDeposit = proveSiteDeposit,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const pending: Reservation[] = [];
  for (const reservationId of reservationIds) {
    const reservation = getReservation(reservationId);
    if (!reservation || reservation.status !== "pending_deposit") continue;
    pending.push(reservation);
  }

  // Confere todas antes de cancelar qualquer uma. Se a segunda consulta falhar,
  // a primeira continua segurando o horário.
  for (const reservation of pending) {
    const proof = await prove(reservation);
    if (proof === "paid") {
      return {
        ok: false,
        error: "O PIX da reserva anterior já foi pago. Essa reserva continua valendo.",
      };
    }
    if (proof === "unknown") {
      return {
        ok: false,
        error:
          "Não deu para conferir o PIX anterior no banco. A reserva anterior continua segura. Tente de novo em instantes.",
      };
    }
  }

  for (const reservation of pending) {
    const cancelled = await cancelPendingReservation(reservation.id, {
      note: REPLACED_BY_CUSTOMER_NOTE,
    });
    if (!cancelled) {
      const live = getReservation(reservation.id);
      if (live?.status === "confirmed" || live?.status === "completed") {
        return {
          ok: false,
          error: "O PIX da reserva anterior já foi pago. Essa reserva continua valendo.",
        };
      }
    }
  }

  return { ok: true };
}

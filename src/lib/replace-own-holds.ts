import { REPLACED_BY_CUSTOMER_NOTE } from "@/lib/own-pending-hold";
import { isItauConfigured, proveItauDepositPaid } from "@/lib/payments/itau/client";
import { applyItauPaymentEvent } from "@/lib/payments/reconcile";
import {
  cancelPendingReservation,
  findLedgerByExternalReference,
  getReservation,
  updateReservation,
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
 * Confere o PIX antigo fora da trava do dia.
 * Consulta falhou ou pagamento encontrado: não libera o horário.
 */
export async function proveOwnUnpaidHolds(
  reservationIds: string[],
  prove: ProveDeposit = proveSiteDeposit,
): Promise<{ ok: true; unpaidIds: string[] } | { ok: false; error: string }> {
  const unpaidIds: string[] = [];
  for (const reservationId of reservationIds) {
    const reservation = getReservation(reservationId);
    if (!reservation || reservation.status !== "pending_deposit") continue;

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
    unpaidIds.push(reservationId);
  }
  return { ok: true, unpaidIds };
}

/** Relê os holds já conferidos. Não cancela: a nova ficha ainda pode falhar. */
export function ownHoldsStillUnpaid(
  reservationIds: string[],
): { ok: true } | { ok: false; error: string } {
  for (const reservationId of reservationIds) {
    const reservation = getReservation(reservationId);
    if (!reservation) continue;
    if (reservation.status === "confirmed" || reservation.status === "completed") {
      return {
        ok: false,
        error: "O PIX da reserva anterior já foi pago. Essa reserva continua valendo.",
      };
    }
    const ledger = reservation.depositExternalReference
      ? findLedgerByExternalReference(reservation.depositExternalReference)
      : undefined;
    if (ledger?.status === "paid") {
      return {
        ok: false,
        error: "O PIX da reserva anterior já foi pago. Essa reserva continua valendo.",
      };
    }
  }
  return { ok: true };
}

const PAID_HOLD_ERROR =
  "O PIX da reserva anterior já foi pago. Essa reserva continua valendo.";

export async function restoreReleasedHolds(
  released: { id: string; notes?: string }[],
): Promise<void> {
  for (const item of released) {
    const live = getReservation(item.id);
    if (!live || live.status !== "cancelled") continue;
    const ledger = live.depositExternalReference
      ? findLedgerByExternalReference(live.depositExternalReference)
      : undefined;
    if (ledger?.status === "paid") continue;
    await updateReservation(item.id, {
      status: "pending_deposit",
      notes: item.notes ?? "",
    });
  }
}

/**
 * Cancela holds já conferidos. Sem rede: a trava do dia não espera o Itaú.
 * Se a ficha já tiver sido paga, não cancela.
 */
export async function cancelProvedUnpaidHolds(
  reservationIds: string[],
): Promise<{ ok: true; releasedIds: string[] } | { ok: false; error: string }> {
  const stillUnpaid = ownHoldsStillUnpaid(reservationIds);
  if (!stillUnpaid.ok) return stillUnpaid;

  const released: { id: string; notes?: string }[] = [];
  for (const reservationId of reservationIds) {
    const reservation = getReservation(reservationId);
    if (!reservation) continue;
    if (reservation.status === "confirmed" || reservation.status === "completed") {
      await restoreReleasedHolds(released);
      return { ok: false, error: PAID_HOLD_ERROR };
    }
    if (reservation.status !== "pending_deposit") continue;

    const ledger = reservation.depositExternalReference
      ? findLedgerByExternalReference(reservation.depositExternalReference)
      : undefined;
    if (ledger?.status === "paid") {
      await restoreReleasedHolds(released);
      return { ok: false, error: PAID_HOLD_ERROR };
    }

    const previousNotes = reservation.notes;
    const cancelled = await cancelPendingReservation(reservationId, {
      note: REPLACED_BY_CUSTOMER_NOTE,
    });
    if (!cancelled) {
      const live = getReservation(reservationId);
      if (live?.status === "confirmed" || live?.status === "completed") {
        await restoreReleasedHolds(released);
        return { ok: false, error: PAID_HOLD_ERROR };
      }
      continue;
    }
    released.push({ id: reservationId, notes: previousNotes });
  }
  return { ok: true, releasedIds: released.map((item) => item.id) };
}

/** Atalho de teste: confere e cancela em seguida. A rota separa as duas etapas. */
export async function releaseOwnUnpaidHolds(
  reservationIds: string[],
  prove: ProveDeposit = proveSiteDeposit,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const proved = await proveOwnUnpaidHolds(reservationIds, prove);
  if (!proved.ok) return proved;
  const cancelled = await cancelProvedUnpaidHolds(proved.unpaidIds);
  if (!cancelled.ok) return cancelled;
  return { ok: true };
}

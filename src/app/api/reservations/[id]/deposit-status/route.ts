import { NextResponse } from "next/server";
import { holdExpiresAtMs, pixExpiresAtMs } from "@/lib/booking-hold";
import { alertDepositAmountShort } from "@/lib/email/payment-alerts";
import { expireUnpaidDeposits, isUnpaidDepositExpired } from "@/lib/payments/expire-deposit";
import { proveItauDepositPaid } from "@/lib/payments/itau/client";
import {
  applyItauPaymentEvent,
  confirmReservationAfterPaidDeposit,
} from "@/lib/payments/reconcile";
import {
  ensureStoreReady,
  findLedgerByExternalReference,
  getReservation,
} from "@/lib/store";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * Status público do sinal (sem PII) — usado pelo formulário para
 * mostrar "Pagamento realizado!" assim que o PIX confirma.
 * Se ainda estiver pending, consulta a cob no Itaú (fallback do webhook).
 */
export async function GET(_request: Request, context: RouteContext) {
  await ensureStoreReady();

  const { id } = await context.params;
  let reservation = getReservation(id);
  if (!reservation) {
    return NextResponse.json({ error: "Reserva não encontrada" }, { status: 404 });
  }

  let ledger = reservation.depositExternalReference
    ? findLedgerByExternalReference(reservation.depositExternalReference)
    : undefined;

  let status = ledger?.status ?? "pending";
  let amountCents = ledger?.amountCents ?? reservation.depositCents;
  let paidAt = ledger?.paidAt ?? null;
  let bankCheck: "paid" | "unpaid" | "unknown" | "short" | "skipped" = "skipped";
  let paidCents: number | null = null;

  if (reservation.depositExternalReference && ledger?.channel !== "paypal" && ledger?.channel !== "card_machine" && ledger?.channel !== "pix_rede") {
    const proof = await proveItauDepositPaid(
      reservation.depositExternalReference,
      reservation.depositCents,
    );
    bankCheck = proof.state;
    if (proof.state === "short") {
      paidCents = proof.cob.amountCents;
      await alertDepositAmountShort(reservation, paidCents);
    }
    if (proof.state === "paid") {
      const cob = proof.cob;
      const result = await applyItauPaymentEvent({
        status: "paid",
        externalReference: reservation.depositExternalReference,
        providerPaymentId: cob.endToEndId || cob.txid,
        nsu: cob.endToEndId || undefined,
        amountCents: cob.amountCents ?? amountCents,
        paidAt: cob.paidAt || new Date().toISOString(),
        channel: "pix_conta",
      });
      if (result.ok && result.entry) {
        status = result.entry.status;
        amountCents = result.entry.amountCents;
        paidAt = result.entry.paidAt;
      }
    }
  }

  reservation = getReservation(id) ?? reservation;
  ledger = reservation.depositExternalReference
    ? findLedgerByExternalReference(reservation.depositExternalReference)
    : ledger;
  status = ledger?.status ?? status;

  if (
    status === "paid" &&
    ledger?.channel !== "pix_conta" &&
    (reservation.status === "pending_deposit" || reservation.status === "cancelled")
  ) {
    await confirmReservationAfterPaidDeposit(reservation.id, amountCents);
    reservation = getReservation(id) ?? reservation;
  }

  if (
    (status !== "paid" && isUnpaidDepositExpired(reservation)) ||
    (reservation.status === "cancelled" && status !== "paid")
  ) {
    await expireUnpaidDeposits({ reservationId: id, repairCancelled: true });
    reservation = getReservation(id) ?? reservation;
    const refreshedLedger = reservation.depositExternalReference
      ? findLedgerByExternalReference(reservation.depositExternalReference)
      : undefined;
    status = refreshedLedger?.status ?? status;
    paidAt = refreshedLedger?.paidAt ?? paidAt;
    amountCents = refreshedLedger?.amountCents ?? amountCents;
  }

  const refreshed = getReservation(id) ?? reservation;
  const confirmed =
    status === "paid" &&
    (refreshed.status === "confirmed" || refreshed.status === "completed");
  const paidUnconfirmed = status === "paid" && !confirmed;

  return NextResponse.json(
    {
      reservationId: id,
      reservationStatus: refreshed.status,
      deposit: {
        status,
        amountCents,
        paidAt,
        externalReference: reservation.depositExternalReference ?? null,
      },
      confirmed,
      paidUnconfirmed,
      amountMismatch: bankCheck === "short",
      paidCents,
      bankCheck,
      expired:
        Boolean(refreshed.status === "cancelled") &&
        status !== "paid" &&
        refreshed.status !== "confirmed",
      preReservation: refreshed.status === "pending_deposit" && status !== "paid",
      pixExpiresAt: pixExpiresAtMs(refreshed)
        ? new Date(pixExpiresAtMs(refreshed)!).toISOString()
        : null,
      holdExpiresAt: holdExpiresAtMs(refreshed)
        ? new Date(holdExpiresAtMs(refreshed)!).toISOString()
        : null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

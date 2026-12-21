import { sendReservationConfirmationEmail } from "@/lib/email/reservation-confirmation";
import { ensureRestanteEntry } from "@/lib/payments/reconcile";
import type { PayPalCaptureResult } from "@/lib/paypal/client";
import {
  claimInternationalPaymentPaid,
  findInternationalPaymentByOrderId,
  saveInternationalPayment,
  type InternationalPayment,
} from "@/lib/paypal/international-payments";
import { normalizeUsdAmount } from "@/lib/paypal/money";
import {
  findLedgerByExternalReference,
  getReservation,
  updateLedgerStatus,
  updateReservation,
} from "@/lib/store";

async function confirmPaidReservation(payment: InternationalPayment, paidAt: string): Promise<void> {
  if (!payment.bookingId) return;

  const reservation = getReservation(payment.bookingId);
  const ledger = reservation?.depositExternalReference
    ? findLedgerByExternalReference(reservation.depositExternalReference)
    : undefined;
  if (ledger && ledger.status !== "paid") {
    await updateLedgerStatus(ledger.id, "paid", {
      paidAt,
      providerPaymentId: payment.paypalCaptureId,
      channel: "paypal",
      amountCents: payment.chargeBrlCents,
    });
  }
  if (reservation && reservation.status !== "confirmed" && reservation.status !== "completed") {
    await updateReservation(reservation.id, {
      status: "confirmed",
      depositCents: payment.chargeBrlCents,
    });
  }
  const refreshed = getReservation(payment.bookingId);
  if (refreshed?.totalCents != null) {
    await ensureRestanteEntry(refreshed.id, refreshed.totalCents, payment.chargeBrlCents);
  }
  if (refreshed && reservation?.status === "pending_deposit") {
    await sendReservationConfirmationEmail({
      reservation: refreshed,
      depositCents: payment.chargeBrlCents,
    });
  }
}

export async function markInternationalPaymentPaid(input: {
  orderId: string;
  capture: PayPalCaptureResult;
}): Promise<
  | { ok: true; payment: InternationalPayment; alreadyPaid: boolean }
  | { ok: false; error: string }
> {
  const payment = await findInternationalPaymentByOrderId(input.orderId);
  if (!payment) return { ok: false, error: "Pedido internacional não encontrado." };

  if (payment.status === "PAID") {
    await confirmPaidReservation(payment, payment.updatedAt);
    return { ok: true, payment, alreadyPaid: true };
  }

  if (input.capture.currency !== "USD") {
    return { ok: false, error: "Moeda capturada diferente de USD." };
  }
  const capturedAmount = normalizeUsdAmount(input.capture.amountUsd);
  const expectedAmount = normalizeUsdAmount(payment.amountUsd);
  if (!capturedAmount || capturedAmount !== expectedAmount) {
    return { ok: false, error: "Valor capturado diferente do pedido." };
  }
  if (input.capture.status !== "COMPLETED") {
    return { ok: false, error: "Pagamento PayPal ainda não concluído." };
  }
  if (input.capture.customId && input.capture.customId !== payment.id) {
    return { ok: false, error: "Pedido PayPal não confere com a reserva." };
  }

  const now = new Date().toISOString();
  const paid: InternationalPayment = {
    ...payment,
    status: "PAID",
    paypalCaptureId: input.capture.captureId ?? payment.paypalCaptureId,
    payerEmail: input.capture.payerEmail ?? payment.payerEmail,
    rawPayload: input.capture.raw,
    updatedAt: now,
  };

  const claim = await claimInternationalPaymentPaid(paid);
  if (!claim.claimed) {
    await confirmPaidReservation(claim.payment, claim.payment.updatedAt);
    return { ok: true, payment: claim.payment, alreadyPaid: true };
  }

  await confirmPaidReservation(claim.payment, now);
  return { ok: true, payment: claim.payment, alreadyPaid: false };
}

export async function markInternationalPaymentStatus(
  orderId: string,
  status: InternationalPayment["status"],
  raw: unknown,
): Promise<void> {
  const payment = await findInternationalPaymentByOrderId(orderId);
  if (!payment) return;
  if (payment.status === "PAID" && status !== "REFUNDED") return;
  await saveInternationalPayment({
    ...payment,
    status,
    rawPayload: raw,
    updatedAt: new Date().toISOString(),
  });

  if (status === "REFUNDED" && payment.bookingId) {
    await updateReservation(payment.bookingId, { status: "cancelled", depositCents: 0 });
  }
  if (status === "FAILED" && payment.bookingId) {
    const reservation = getReservation(payment.bookingId);
    if (reservation?.status === "pending_deposit") {
      await updateReservation(payment.bookingId, { status: "cancelled" });
    }
  }
}

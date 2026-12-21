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
import { assertSlotAvailable } from "@/lib/scheduling";
import {
  findLedgerByExternalReference,
  getReservation,
  listLedgerEntries,
  listReservations,
  updateLedgerStatus,
  updateReservation,
} from "@/lib/store";

async function cancelPendingPayPalLedger(reservationId: string): Promise<void> {
  for (const entry of listLedgerEntries()) {
    if (entry.reservationId !== reservationId) continue;
    if (entry.status !== "pending") continue;
    await updateLedgerStatus(entry.id, "cancelled");
  }
}

async function confirmPaidReservation(
  payment: InternationalPayment,
  paidAt: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!payment.bookingId) return { ok: true };

  const reservation = getReservation(payment.bookingId);
  if (!reservation) return { ok: false, error: "Reserva do pagamento não encontrada." };

  if (reservation.status === "cancelled" || reservation.status === "no_show") {
    const slot = assertSlotAvailable({
      date: reservation.date,
      startTime: reservation.startTime,
      serviceIds: reservation.serviceIds,
      reservations: listReservations(),
      excludeReservationId: reservation.id,
      drawKey: reservation.id,
    });
    if (!slot.ok) {
      const notes = [reservation.notes, "PayPal pago sem horário livre — conferir estorno"]
        .filter(Boolean)
        .join(" — ");
      await updateReservation(reservation.id, { notes });
      return {
        ok: false,
        error: "O horário não está mais disponível. O pagamento precisa de estorno.",
      };
    }
  }

  const ledger = reservation.depositExternalReference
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

  const shouldConfirm =
    reservation.status === "pending_deposit" ||
    reservation.status === "cancelled" ||
    reservation.status === "no_show";
  if (shouldConfirm) {
    await updateReservation(reservation.id, {
      status: "confirmed",
      depositCents: payment.chargeBrlCents,
    });
  }

  const refreshed = getReservation(payment.bookingId);
  if (refreshed?.totalCents != null) {
    await ensureRestanteEntry(refreshed.id, refreshed.totalCents, payment.chargeBrlCents);
  }
  if (refreshed && shouldConfirm) {
    const paidInFull = payment.paymentType === "FULL_SERVICE";
    await sendReservationConfirmationEmail({
      reservation: refreshed,
      depositCents: payment.chargeBrlCents,
      variant: paidInFull ? "paid_in_full" : "deposit",
      paidUsd: payment.amountUsd,
    });
  }

  return { ok: true };
}

export async function repairPaidInternationalPayment(
  orderId: string,
): Promise<
  | { ok: true; payment: InternationalPayment; alreadyPaid: boolean }
  | { ok: false; error: string }
> {
  const payment = await findInternationalPaymentByOrderId(orderId);
  if (!payment) return { ok: false, error: "Pedido internacional não encontrado." };
  if (payment.status === "REFUNDED") {
    return { ok: false, error: "Este pagamento PayPal foi estornado." };
  }
  if (payment.status !== "PAID") {
    return { ok: false, error: "Pagamento PayPal ainda não concluído." };
  }
  const confirmed = await confirmPaidReservation(payment, payment.updatedAt);
  if (!confirmed.ok) return confirmed;
  return { ok: true, payment, alreadyPaid: true };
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

  if (payment.status === "REFUNDED") {
    return { ok: false, error: "Este pagamento PayPal foi estornado." };
  }

  if (payment.status === "PAID") {
    return repairPaidInternationalPayment(input.orderId);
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
    if (claim.payment.status === "PAID") {
      const confirmed = await confirmPaidReservation(claim.payment, claim.payment.updatedAt);
      if (!confirmed.ok) return confirmed;
      return { ok: true, payment: claim.payment, alreadyPaid: true };
    }
    return { ok: false, error: "Este pagamento PayPal não pode ser confirmado." };
  }

  const confirmed = await confirmPaidReservation(claim.payment, now);
  if (!confirmed.ok) return confirmed;
  return { ok: true, payment: claim.payment, alreadyPaid: false };
}

export async function applyInternationalRefund(input: {
  orderId: string;
  refundedUsd: string | null;
  totalRefundedUsd: string | null;
  raw: unknown;
}): Promise<void> {
  const payment = await findInternationalPaymentByOrderId(input.orderId);
  if (!payment) return;

  const captured = normalizeUsdAmount(payment.amountUsd);
  const refunded =
    normalizeUsdAmount(input.totalRefundedUsd) ?? normalizeUsdAmount(input.refundedUsd);
  const fullRefund = Boolean(captured && refunded && refunded === captured);

  await saveInternationalPayment({
    ...payment,
    status: fullRefund ? "REFUNDED" : payment.status,
    rawPayload: input.raw,
    updatedAt: new Date().toISOString(),
  });

  if (!fullRefund || !payment.bookingId) return;

  const reservation = getReservation(payment.bookingId);
  if (reservation && reservation.status !== "cancelled") {
    await updateReservation(payment.bookingId, { status: "cancelled", depositCents: 0 });
  }

  const sinal = reservation?.depositExternalReference
    ? findLedgerByExternalReference(reservation.depositExternalReference)
    : undefined;
  if (sinal && sinal.status === "paid") {
    await updateLedgerStatus(sinal.id, "refunded");
  }
  await cancelPendingPayPalLedger(payment.bookingId);
}

export async function markInternationalPaymentStatus(
  orderId: string,
  status: InternationalPayment["status"],
  raw: unknown,
): Promise<void> {
  const payment = await findInternationalPaymentByOrderId(orderId);
  if (!payment) return;
  if (payment.status === "PAID" && status !== "REFUNDED") return;
  if (payment.status === "REFUNDED") return;
  await saveInternationalPayment({
    ...payment,
    status,
    rawPayload: raw,
    updatedAt: new Date().toISOString(),
  });

  if (status === "FAILED" && payment.bookingId) {
    const reservation = getReservation(payment.bookingId);
    if (reservation?.status === "pending_deposit") {
      await updateReservation(payment.bookingId, { status: "cancelled" });
    }
    await cancelPendingPayPalLedger(payment.bookingId);
  }
}

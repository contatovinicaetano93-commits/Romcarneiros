import { sendPaymentNotCompletedEmail } from "@/lib/email/payment-not-completed";
import { sendReservationConfirmationEmail } from "@/lib/email/reservation-confirmation";
import { isValidEmail } from "@/lib/email/resend";
import { listReservations } from "@/lib/store";

const RETRY_WINDOW_MS = 20 * 60 * 60 * 1000;

function withinRetryWindow(createdAt: string, nowMs: number): boolean {
  const created = Date.parse(createdAt);
  if (!Number.isFinite(created)) return false;
  return nowMs - created <= RETRY_WINDOW_MS;
}

/** Reenvia confirmações e avisos de pagamento que falharam nas últimas horas. */
export async function retryFailedReservationEmails(nowMs = Date.now()): Promise<{
  confirmations: number;
  unpaid: number;
}> {
  let confirmations = 0;
  let unpaid = 0;

  for (const reservation of listReservations()) {
    const email = reservation.customerEmail?.trim() ?? "";
    if (!email || !isValidEmail(email)) continue;
    if (!withinRetryWindow(reservation.createdAt, nowMs)) continue;

    if (
      (reservation.status === "confirmed" || reservation.status === "completed") &&
      !reservation.confirmationEmailSentAt
    ) {
      const result = await sendReservationConfirmationEmail({
        reservation,
        depositCents: reservation.depositCents,
        variant: reservation.depositCents > 0 ? "deposit" : "pay_on_day",
      });
      if (result.sent) confirmations += 1;
      continue;
    }

    if (
      reservation.status === "cancelled" &&
      !reservation.unpaidEmailSentAt &&
      !reservation.notes?.includes("Cancelada no painel")
    ) {
      const result = await sendPaymentNotCompletedEmail({ reservation });
      if (result.sent) unpaid += 1;
    }
  }

  return { confirmations, unpaid };
}

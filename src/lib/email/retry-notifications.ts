import { sendPaymentNotCompletedEmail } from "@/lib/email/payment-not-completed";
import { sendReservationConfirmationEmail } from "@/lib/email/reservation-confirmation";
import { sendReservationRescheduleEmail } from "@/lib/email/reservation-reschedule";
import { listReservations, updateReservation } from "@/lib/store";

/** A chave de idempotência do Resend vale 24h; depois disso reenviar poderia duplicar. */
const RETRY_WINDOW_MS = 20 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 8;

/** Reenvia apenas os e-mails que ficaram marcados como falha. */
export async function retryFailedReservationEmails(nowMs = Date.now()): Promise<{
  confirmations: number;
  unpaid: number;
}> {
  let confirmations = 0;
  let unpaid = 0;

  for (const reservation of listReservations()) {
    const failed = reservation.failedEmail;
    if (!failed) continue;

    const age = nowMs - Date.parse(failed.failedAt);
    if (!Number.isFinite(age) || age > RETRY_WINDOW_MS || failed.attempts >= MAX_ATTEMPTS) {
      await updateReservation(reservation.id, { failedEmail: null });
      continue;
    }

    switch (failed.kind) {
      case "confirmation": {
        if (reservation.status !== "confirmed" && reservation.status !== "completed") {
          await updateReservation(reservation.id, { failedEmail: null });
          break;
        }
        const result = await sendReservationConfirmationEmail({
          reservation,
          depositCents: reservation.depositCents,
          variant: failed.variant,
          paidUsd: failed.paidUsd,
        });
        if (result.sent) confirmations += 1;
        else if (result.skipped) await updateReservation(reservation.id, { failedEmail: null });
        break;
      }
      case "unpaid": {
        if (reservation.status !== "cancelled" || reservation.notes?.includes("Cancelada no painel")) {
          await updateReservation(reservation.id, { failedEmail: null });
          break;
        }
        const result = await sendPaymentNotCompletedEmail({ reservation });
        if (result.sent) unpaid += 1;
        else if (result.skipped) await updateReservation(reservation.id, { failedEmail: null });
        break;
      }
      case "reschedule": {
        if (reservation.status !== "confirmed" && reservation.status !== "completed") {
          await updateReservation(reservation.id, { failedEmail: null });
          break;
        }
        const result = await sendReservationRescheduleEmail({
          reservation,
          previousDate: failed.previousDate ?? reservation.date,
          previousStartTime: failed.previousStartTime ?? reservation.startTime,
        });
        if (result.sent) confirmations += 1;
        else if (result.skipped) await updateReservation(reservation.id, { failedEmail: null });
        break;
      }
      default: {
        const _never: never = failed.kind;
        void _never;
      }
    }
  }

  return { confirmations, unpaid };
}

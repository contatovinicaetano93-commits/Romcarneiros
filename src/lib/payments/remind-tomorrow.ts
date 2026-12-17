import { sendReservationReminderEmail } from "@/lib/email/reservation-reminder";
import { todayIsoSaoPaulo } from "@/lib/payments/rede/sync";
import { listReservations } from "@/lib/store";

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d) + days * 24 * 60 * 60 * 1000;
  const next = new Date(utc);
  const yy = next.getUTCFullYear();
  const mm = String(next.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(next.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/**
 * Envia lembrete por e-mail para fichas confirmadas do dia seguinte (TZ SP).
 */
export async function remindTomorrowReservations(now = new Date()): Promise<{
  date: string;
  considered: number;
  sent: number;
  skipped: number;
  failed: number;
}> {
  const tomorrow = addDaysIso(todayIsoSaoPaulo(now), 1);
  const candidates = listReservations().filter((reservation) => {
    if (reservation.date !== tomorrow) return false;
    switch (reservation.status) {
      case "confirmed":
        return true;
      case "completed":
      case "pending_deposit":
      case "cancelled":
      case "no_show":
        return false;
      default: {
        const _never: never = reservation.status;
        return Boolean(_never && false);
      }
    }
  });

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const reservation of candidates) {
    const result = await sendReservationReminderEmail({ reservation });
    if (result.sent) {
      sent += 1;
    } else if (result.error) {
      failed += 1;
    } else {
      skipped += 1;
    }
  }

  return {
    date: tomorrow,
    considered: candidates.length,
    sent,
    skipped,
    failed,
  };
}

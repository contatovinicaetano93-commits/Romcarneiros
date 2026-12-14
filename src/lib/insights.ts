import { formatBRL } from "@/lib/format";
import { PAYMENT_CHANNEL_LABEL } from "@/lib/labels";
import { listAgendaForProfessional } from "@/lib/professional-agenda";
import { listProfessionals } from "@/lib/professionals";
import { listLedgerEntries, listReservations } from "@/lib/store";
import type { PaymentChannel, ReservationStatus } from "@/lib/types";

export type InsightsSnapshot = {
  reservationsTotal: number;
  byStatus: Record<ReservationStatus, number>;
  sinalPaidCents: number;
  sinalPaidLabel: string;
  restantePaidCents: number;
  restantePaidLabel: string;
  restantePendingCents: number;
  restantePendingLabel: string;
  cancelledSinalCents: number;
  cancelledSinalLabel: string;
  byChannelPaid: Array<{ channel: PaymentChannel; cents: number; label: string; count: number }>;
  byDay: Array<{ date: string; reservations: number; paidCents: number; paidLabel: string }>;
  byProfessional: Array<{
    id: string;
    name: string;
    appointments: number;
    nextDate: string | null;
  }>;
};

export function buildInsightsSnapshot(): InsightsSnapshot {
  const reservations = listReservations();
  const ledger = listLedgerEntries();

  const byStatus = {
    pending_deposit: 0,
    confirmed: 0,
    cancelled: 0,
    completed: 0,
    no_show: 0,
  } satisfies Record<ReservationStatus, number>;

  for (const reservation of reservations) {
    byStatus[reservation.status] += 1;
  }

  let sinalPaidCents = 0;
  let restantePaidCents = 0;
  let restantePendingCents = 0;
  let cancelledSinalCents = 0;
  const channelMap = new Map<PaymentChannel, { cents: number; count: number }>();
  const dayMap = new Map<string, { reservations: number; paidCents: number }>();

  for (const reservation of reservations) {
    const day = dayMap.get(reservation.date) ?? { reservations: 0, paidCents: 0 };
    day.reservations += 1;
    dayMap.set(reservation.date, day);
  }

  for (const entry of ledger) {
    if (entry.kind === "sinal" && entry.status === "paid") sinalPaidCents += entry.amountCents;
    if (entry.kind === "restante" && entry.status === "paid") {
      restantePaidCents += entry.amountCents;
    }
    if (entry.kind === "restante" && entry.status === "pending") {
      restantePendingCents += entry.amountCents;
    }
    if (entry.kind === "sinal" && entry.status === "cancelled") {
      cancelledSinalCents += entry.amountCents;
    }

    if (entry.status === "paid") {
      const current = channelMap.get(entry.channel) ?? { cents: 0, count: 0 };
      current.cents += entry.amountCents;
      current.count += 1;
      channelMap.set(entry.channel, current);

      const reservation = reservations.find((r) => r.id === entry.reservationId);
      if (reservation) {
        const day = dayMap.get(reservation.date) ?? { reservations: 0, paidCents: 0 };
        day.paidCents += entry.amountCents;
        dayMap.set(reservation.date, day);
      }
    }
  }

  const byChannelPaid = [...channelMap.entries()]
    .map(([channel, value]) => ({
      channel,
      cents: value.cents,
      count: value.count,
      label: PAYMENT_CHANNEL_LABEL[channel],
    }))
    .sort((a, b) => b.cents - a.cents);

  const byDay = [...dayMap.entries()]
    .map(([date, value]) => ({
      date,
      reservations: value.reservations,
      paidCents: value.paidCents,
      paidLabel: formatBRL(value.paidCents),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const byProfessional = listProfessionals().map((pro) => {
    const agenda = listAgendaForProfessional(pro.id);
    return {
      id: pro.id,
      name: pro.name,
      appointments: agenda.length,
      nextDate: agenda[0]?.date ?? null,
    };
  });

  return {
    reservationsTotal: reservations.length,
    byStatus,
    sinalPaidCents,
    sinalPaidLabel: formatBRL(sinalPaidCents),
    restantePaidCents,
    restantePaidLabel: formatBRL(restantePaidCents),
    restantePendingCents,
    restantePendingLabel: formatBRL(restantePendingCents),
    cancelledSinalCents,
    cancelledSinalLabel: formatBRL(cancelledSinalCents),
    byChannelPaid,
    byDay,
    byProfessional,
  };
}

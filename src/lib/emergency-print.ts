import { OPERATION } from "@/lib/constants";
import { buildDayOverview, type DayOverview } from "@/lib/day-overview";
import { formatBRL } from "@/lib/format";
import { RESERVATION_STATUS_LABEL } from "@/lib/labels";
import { buildReservationDetail, type ReservationDetailModel } from "@/lib/reservation-detail";
import { findPendingRestante, listLedgerEntries, listReservations } from "@/lib/store";
import type { ReservationStatus } from "@/lib/types";

export type EmergencyPrintMode = "preenchida" | "branco";

export type EmergencyBlankSlot = {
  time: string;
};

export type EmergencyFilledRow = {
  reservationId: string;
  startTime: string;
  endTime: string | null;
  customerName: string;
  customerPhone: string;
  status: ReservationStatus;
  statusLabel: string;
  serviceLines: string[];
  totalLabel: string;
  depositLabel: string;
  remainingLabel: string;
  notes?: string;
};

export type EmergencyDaySheet = {
  date: string;
  mode: EmergencyPrintMode;
  overview: DayOverview;
  blankSlots: EmergencyBlankSlot[];
  rows: EmergencyFilledRow[];
};

function isFloorStatus(status: ReservationStatus): boolean {
  switch (status) {
    case "confirmed":
    case "completed":
    case "no_show":
      return true;
    case "pending_deposit":
    case "cancelled":
      return false;
    default: {
      const _never: never = status;
      return Boolean(_never && false);
    }
  }
}

/** Grade vazia 10:00–21:30 (passo 30 min) — horário de início possível. */
export function buildBlankDaySlots(
  openHour = OPERATION.openHour,
  closeHour = OPERATION.closeHour,
): EmergencyBlankSlot[] {
  const slots: EmergencyBlankSlot[] = [];
  for (let hour = openHour; hour < closeHour; hour += 1) {
    for (const minute of [0, 30]) {
      const start = hour * 60 + minute;
      const endLimit = closeHour * 60;
      if (start >= endLimit) continue;
      const hh = String(hour).padStart(2, "0");
      const mm = String(minute).padStart(2, "0");
      slots.push({ time: `${hh}:${mm}` });
    }
  }
  return slots;
}

export function buildEmergencyDaySheet(
  date: string,
  mode: EmergencyPrintMode,
): EmergencyDaySheet {
  const overview = buildDayOverview(date);
  const blankSlots = buildBlankDaySlots();

  if (mode === "branco") {
    return { date, mode, overview, blankSlots, rows: [] };
  }

  const dayReservations = listReservations().filter((reservation) => reservation.date === date);
  const floor = dayReservations
    .filter((reservation) => isFloorStatus(reservation.status))
    .slice()
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const rows: EmergencyFilledRow[] = floor.map((reservation) => {
    const detail: ReservationDetailModel = buildReservationDetail(reservation, dayReservations);
    return {
      reservationId: reservation.id,
      startTime: detail.startTime,
      endTime: detail.endTime,
      customerName: detail.customerName,
      customerPhone: detail.customerPhone,
      status: detail.status,
      statusLabel: RESERVATION_STATUS_LABEL[detail.status],
      serviceLines: detail.windows.map((window) => {
        const price =
          window.priceCents != null && window.priceCents > 0
            ? ` · ${formatBRL(window.priceCents)}`
            : "";
        return `${window.name} (${window.startTime}–${window.endTime}) · ${window.professionalName}${price}`;
      }),
      totalLabel: detail.money.totalLabel,
      depositLabel: detail.money.depositLabel,
      remainingLabel: detail.money.remainingLabel,
      notes: detail.notes,
    };
  });

  const floorIds = new Set(floor.map((reservation) => reservation.id));
  let expectedTotalCents = 0;
  let pendingRestanteCents = 0;
  let pendingRestanteReservations = 0;
  for (const reservation of floor) {
    if (reservation.totalCents != null) {
      expectedTotalCents += reservation.totalCents;
    }
    if (reservation.status !== "completed") {
      const pending = findPendingRestante(reservation.id);
      if (pending && pending.amountCents > 0) {
        pendingRestanteCents += pending.amountCents;
        pendingRestanteReservations += 1;
      }
    }
  }

  let paidCents = 0;
  for (const entry of listLedgerEntries()) {
    if (!floorIds.has(entry.reservationId)) continue;
    if (entry.status !== "paid") continue;
    paidCents += entry.amountCents;
  }

  const floorOverview: DayOverview = {
    ...overview,
    reservationCount: floor.length,
    expectedTotalCents,
    expectedTotalLabel: formatBRL(expectedTotalCents),
    paidCents,
    paidLabel: formatBRL(paidCents),
    pendingRestanteCents,
    pendingRestanteLabel: formatBRL(pendingRestanteCents),
    pendingRestanteReservations,
  };

  return { date, mode, overview: floorOverview, blankSlots, rows };
}

export function parseEmergencyPrintMode(raw: string | undefined): EmergencyPrintMode {
  if (raw === "branco") return "branco";
  return "preenchida";
}

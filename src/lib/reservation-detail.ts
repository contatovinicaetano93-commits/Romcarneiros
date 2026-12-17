import { formatBRL } from "@/lib/format";
import { FALLBACK_CHAIR_ID, getProfessional } from "@/lib/professionals";
import {
  expandReservationServiceWindows,
  formatMinutesToTime,
  parseTimeToMinutes,
  reservationEndTime,
  resolveReservationAssignments,
  sumServicesDurationMinutes,
  type ServiceWindow,
} from "@/lib/scheduling";
import { findPendingRestante, listReservations } from "@/lib/store";
import type { Reservation } from "@/lib/types";

export type ReservationMoneyDetail = {
  totalLabel: string;
  depositLabel: string;
  remainingCents: number | null;
  remainingLabel: string;
  remainingSource: "ledger" | "suggested" | "none" | "settled";
};

export type ReservationServiceLine = ServiceWindow & {
  professionalId: string | null;
  professionalName: string;
};

export type ReservationDetailModel = {
  id: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  date: string;
  startTime: string;
  endTime: string | null;
  status: Reservation["status"];
  durationMinutes: number;
  windows: ReservationServiceLine[];
  money: ReservationMoneyDetail;
  notes?: string;
};

function suggestedRestanteCents(totalCents: number | null, depositCents: number): number | null {
  if (totalCents == null) return null;
  return Math.max(totalCents - depositCents, 0);
}

function professionalLabel(professionalId: string | null | undefined): string {
  if (!professionalId || professionalId === FALLBACK_CHAIR_ID) {
    return "Equipe (a definir)";
  }
  return getProfessional(professionalId)?.name ?? "Equipe (a definir)";
}

export function buildReservationMoneyDetail(reservation: Reservation): ReservationMoneyDetail {
  if (reservation.status === "completed") {
    return {
      totalLabel:
        reservation.totalCents != null ? formatBRL(reservation.totalCents) : "Sob consulta",
      depositLabel: formatBRL(reservation.depositCents),
      remainingCents: 0,
      remainingLabel: "Quitado",
      remainingSource: "settled",
    };
  }

  const pending = findPendingRestante(reservation.id);
  if (pending && pending.amountCents > 0) {
    return {
      totalLabel:
        reservation.totalCents != null ? formatBRL(reservation.totalCents) : "Sob consulta",
      depositLabel: formatBRL(reservation.depositCents),
      remainingCents: pending.amountCents,
      remainingLabel: formatBRL(pending.amountCents),
      remainingSource: "ledger",
    };
  }

  const suggested = suggestedRestanteCents(reservation.totalCents, reservation.depositCents);
  if (suggested != null && suggested > 0 && reservation.status !== "cancelled") {
    return {
      totalLabel:
        reservation.totalCents != null ? formatBRL(reservation.totalCents) : "Sob consulta",
      depositLabel: formatBRL(reservation.depositCents),
      remainingCents: suggested,
      remainingLabel: formatBRL(suggested),
      remainingSource: "suggested",
    };
  }

  return {
    totalLabel:
      reservation.totalCents != null ? formatBRL(reservation.totalCents) : "Sob consulta",
    depositLabel: formatBRL(reservation.depositCents),
    remainingCents: suggested === 0 ? 0 : null,
    remainingLabel: suggested === 0 ? "Quitado" : "—",
    remainingSource: suggested === 0 ? "settled" : "none",
  };
}

export function buildReservationDetail(
  reservation: Reservation,
  dayReservations?: Reservation[],
): ReservationDetailModel {
  const peers =
    dayReservations ??
    listReservations().filter((item) => item.date === reservation.date);

  const assignments = resolveReservationAssignments(reservation, peers);
  const byService = new Map(assignments.map((assignment) => [assignment.serviceId, assignment]));

  const windowsBase = expandReservationServiceWindows(
    reservation.startTime,
    reservation.serviceIds,
  );

  const windows: ReservationServiceLine[] = windowsBase.map((window) => {
    const assignment = byService.get(window.serviceId);
    const startTime = assignment?.startTime ?? window.startTime;
    const endTime = assignment?.endTime ?? window.endTime;
    const startMin = parseTimeToMinutes(startTime);
    const endMin = parseTimeToMinutes(endTime);
    return {
      ...window,
      startTime,
      endTime,
      durationMinutes:
        startMin != null && endMin != null && endMin > startMin
          ? endMin - startMin
          : window.durationMinutes,
      professionalId: assignment?.professionalId ?? null,
      professionalName: professionalLabel(assignment?.professionalId),
    };
  });

  const windowEndMinutes = windows
    .map((window) => parseTimeToMinutes(window.endTime))
    .filter((minutes): minutes is number => minutes != null);
  const maxEndMinutes =
    windowEndMinutes.length > 0 ? Math.max(...windowEndMinutes) : null;
  const startMinutes = parseTimeToMinutes(reservation.startTime);

  const endTime =
    maxEndMinutes != null
      ? formatMinutesToTime(maxEndMinutes)
      : reservationEndTime(reservation.startTime, reservation.serviceIds);

  const durationMinutes =
    maxEndMinutes != null && startMinutes != null && maxEndMinutes > startMinutes
      ? maxEndMinutes - startMinutes
      : windows.length > 0
        ? windows.reduce((sum, window) => sum + window.durationMinutes, 0)
        : sumServicesDurationMinutes(reservation.serviceIds);

  return {
    id: reservation.id,
    customerName: reservation.customerName,
    customerPhone: reservation.customerPhone,
    customerEmail: reservation.customerEmail,
    date: reservation.date,
    startTime: reservation.startTime,
    endTime,
    status: reservation.status,
    durationMinutes,
    windows,
    money: buildReservationMoneyDetail(reservation),
    notes: reservation.notes,
  };
}

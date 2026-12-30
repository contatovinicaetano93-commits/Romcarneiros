import { priceMultiplierForDate } from "@/lib/constants";
import { formatBRL } from "@/lib/format";
import { preferenceLabelForService } from "@/lib/preference-label";
import { FALLBACK_CHAIR_ID, getProfessional } from "@/lib/professionals";
import {
  expandReservationServiceWindows,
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
  preferenceLabel: string;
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
  if (
    suggested != null &&
    suggested > 0 &&
    reservation.status !== "cancelled" &&
    reservation.status !== "no_show"
  ) {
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

function resolveWindowPriceCents(
  reservation: Reservation,
  windowsBase: ServiceWindow[],
): Array<number | null> {
  if (reservation.servicePricesCents) {
    return windowsBase.map((window) => reservation.servicePricesCents?.[window.serviceId] ?? null);
  }

  if (windowsBase.length === 1 && reservation.totalCents != null) {
    return [reservation.totalCents];
  }

  if (reservation.totalCents != null) {
    const multiplier = priceMultiplierForDate(reservation.date);
    let rawSum = 0;
    let allKnown = true;
    for (const window of windowsBase) {
      if (window.priceCents == null) {
        allKnown = false;
        break;
      }
      rawSum += window.priceCents;
    }
    if (allKnown && Math.round(rawSum * multiplier) === reservation.totalCents) {
      return windowsBase.map((window) => Math.round((window.priceCents ?? 0) * multiplier));
    }
  }

  return windowsBase.map(() => null);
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
  const resolvedPrices = resolveWindowPriceCents(reservation, windowsBase);

  const windows: ReservationServiceLine[] = windowsBase.map((window, index) => {
    const assignment = byService.get(window.serviceId);
    return {
      ...window,
      priceCents: resolvedPrices[index] ?? null,
      startTime: assignment?.startTime ?? window.startTime,
      endTime: assignment?.endTime ?? window.endTime,
      professionalId: assignment?.professionalId ?? null,
      professionalName: professionalLabel(assignment?.professionalId),
      preferenceLabel: preferenceLabelForService(reservation, window.serviceId),
    };
  });

  return {
    id: reservation.id,
    customerName: reservation.customerName,
    customerPhone: reservation.customerPhone,
    customerEmail: reservation.customerEmail,
    date: reservation.date,
    startTime: reservation.startTime,
    endTime:
      assignments.length > 0
        ? assignments.reduce((latest, item) => (item.endTime > latest ? item.endTime : latest), "")
        : reservationEndTime(reservation.startTime, reservation.serviceIds),
    status: reservation.status,
    durationMinutes:
      assignments.length > 0
        ? assignments.reduce((sum, item) => {
            const start = parseTimeToMinutes(item.startTime);
            const end = parseTimeToMinutes(item.endTime);
            return start == null || end == null ? sum : sum + (end - start);
          }, 0)
        : sumServicesDurationMinutes(reservation.serviceIds),
    windows,
    money: buildReservationMoneyDetail(reservation),
    notes: reservation.notes,
  };
}

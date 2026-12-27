import { formatDate } from "@/lib/format";
import {
  expandReservationServiceWindows,
  intervalsOverlap,
  parseTimeToMinutes,
  reservationHoldsSlot,
} from "@/lib/scheduling";
import type { Reservation } from "@/lib/types";

export function phoneKey(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) return digits.slice(2);
  return digits;
}

function windowsFor(reservation: Reservation): Array<{ start: number; end: number }> {
  if (reservation.assignments && reservation.assignments.length > 0) {
    return reservation.assignments.flatMap((assignment) => {
      const start = parseTimeToMinutes(assignment.startTime);
      const end = parseTimeToMinutes(assignment.endTime);
      if (start == null || end == null) return [];
      return [{ start, end }];
    });
  }

  return expandReservationServiceWindows(reservation.startTime, reservation.serviceIds).flatMap(
    (window) => {
      const start = parseTimeToMinutes(window.startTime);
      const end = parseTimeToMinutes(window.endTime);
      if (start == null || end == null) return [];
      return [{ start, end }];
    },
  );
}

/** Impede a mesma cliente de ficar em dois atendimentos ao mesmo tempo. */
export function assertCustomerAvailable(input: {
  phone: string;
  date: string;
  startTime: string;
  serviceIds: string[];
  reservations: Reservation[];
  excludeReservationId?: string;
  nowMs?: number;
}): { ok: true } | { ok: false; error: string } {
  const key = phoneKey(input.phone);
  if (key.length < 10) return { ok: true };

  const nextWindows = expandReservationServiceWindows(input.startTime, input.serviceIds).flatMap(
    (window) => {
      const start = parseTimeToMinutes(window.startTime);
      const end = parseTimeToMinutes(window.endTime);
      if (start == null || end == null) return [];
      return [{ start, end }];
    },
  );
  if (nextWindows.length === 0) return { ok: true };

  for (const reservation of input.reservations) {
    if (reservation.date !== input.date) continue;
    if (input.excludeReservationId && reservation.id === input.excludeReservationId) continue;
    if (!reservationHoldsSlot(reservation, input.nowMs)) continue;
    if (phoneKey(reservation.customerPhone) !== key) continue;

    const busy = windowsFor(reservation);
    const overlaps = nextWindows.some((next) =>
      busy.some((current) => intervalsOverlap(next.start, next.end, current.start, current.end)),
    );
    if (!overlaps) continue;

    return {
      ok: false,
      error: `Essa cliente já tem horário em ${formatDate(reservation.date)} às ${reservation.startTime}. Os serviços precisam ficar em sequência, sem sobrepor.`,
    };
  }

  return { ok: true };
}

export function listCustomerScheduleClashes(
  reservations: Reservation[],
  date: string,
): Array<{ customerName: string; detail: string }> {
  const active = reservations.filter(
    (reservation) => reservation.date === date && reservationHoldsSlot(reservation),
  );
  const clashes: Array<{ customerName: string; detail: string }> = [];

  for (let i = 0; i < active.length; i += 1) {
    const current = active[i];
    const key = phoneKey(current.customerPhone);
    if (key.length < 10) continue;
    const currentWindows = windowsFor(current);
    for (const other of active.slice(i + 1)) {
      if (phoneKey(other.customerPhone) !== key) continue;
      const otherWindows = windowsFor(other);
      const overlaps = currentWindows.some((left) =>
        otherWindows.some((right) =>
          intervalsOverlap(left.start, left.end, right.start, right.end),
        ),
      );
      if (!overlaps) continue;
      clashes.push({
        customerName: current.customerName.trim() || other.customerName.trim(),
        detail: `${current.startTime} e ${other.startTime}`,
      });
    }
  }

  return clashes;
}

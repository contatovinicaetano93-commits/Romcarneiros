import { isSameCustomer } from "@/lib/customer-identity";
import { formatDate } from "@/lib/format";
import {
  expandReservationServiceWindows,
  intervalsOverlap,
  parseTimeToMinutes,
  reservationHoldsSlot,
} from "@/lib/scheduling";
import type { Reservation } from "@/lib/types";

type Window = { serviceId: string; start: number; end: number };

function toWindows(items: Array<{ serviceId: string; startTime: string; endTime: string }>): Window[] {
  return items.flatMap((item) => {
    const start = parseTimeToMinutes(item.startTime);
    const end = parseTimeToMinutes(item.endTime);
    if (start == null || end == null) return [];
    return [{ serviceId: item.serviceId, start, end }];
  });
}

function windowsFor(reservation: Reservation): Window[] {
  if (reservation.assignments && reservation.assignments.length > 0) {
    return toWindows(reservation.assignments);
  }
  return toWindows(expandReservationServiceWindows(reservation.startTime, reservation.serviceIds));
}

/** Impede a mesma pessoa de reservar o mesmo serviço duas vezes no mesmo horário. */
export function assertCustomerAvailable(input: {
  name: string;
  phone: string;
  date: string;
  startTime: string;
  serviceIds: string[];
  reservations: Reservation[];
  excludeReservationId?: string;
  excludeReservationIds?: readonly string[];
  nowMs?: number;
}): { ok: true } | { ok: false; error: string } {
  const customer = { customerName: input.name, customerPhone: input.phone };
  const nextWindows = toWindows(expandReservationServiceWindows(input.startTime, input.serviceIds));

  for (const reservation of input.reservations) {
    if (reservation.date !== input.date) continue;
    if (input.excludeReservationId && reservation.id === input.excludeReservationId) continue;
    if (input.excludeReservationIds?.includes(reservation.id)) continue;
    if (!reservationHoldsSlot(reservation, input.nowMs)) continue;
    if (!isSameCustomer(customer, reservation)) continue;

    const busy = windowsFor(reservation);
    const repeated = nextWindows.some((next) =>
      busy.some(
        (current) =>
          current.serviceId === next.serviceId &&
          intervalsOverlap(next.start, next.end, current.start, current.end),
      ),
    );
    if (!repeated) continue;

    return {
      ok: false,
      error: `${reservation.customerName.trim()} já tem esse serviço reservado em ${formatDate(reservation.date)} às ${reservation.startTime}.`,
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
    const currentWindows = windowsFor(current);
    for (const other of active.slice(i + 1)) {
      if (!isSameCustomer(current, other)) continue;
      const otherWindows = windowsFor(other);
      const overlaps = currentWindows.some((left) =>
        otherWindows.some((right) =>
          intervalsOverlap(left.start, left.end, right.start, right.end),
        ),
      );
      if (!overlaps) continue;
      clashes.push({
        customerName: current.customerName.trim(),
        detail: `${current.startTime} e ${other.startTime}`,
      });
    }
  }

  return clashes;
}

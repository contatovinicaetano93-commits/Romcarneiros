import { withBookingDateLock } from "@/lib/booking-lock";
import { OPERATION } from "@/lib/constants";
import { isSameCustomer } from "@/lib/customer-identity";
import { FALLBACK_CHAIR_ID } from "@/lib/professionals";
import {
  assignmentLabel,
  busyBlocksForDate,
  expandReservationServiceWindows,
  formatMinutesToTime,
  intervalsOverlap,
  parseTimeToMinutes,
  reservationHoldsSlot,
  resolveReservationAssignments,
  SLOT_STEP_MINUTES,
  type BusyBlock,
} from "@/lib/scheduling";
import {
  ensureStoreReady,
  getReservation,
  listReservations,
  updateReservation,
} from "@/lib/store";
import type { Reservation, ReservationStatus, ServiceAssignment } from "@/lib/types";

export type RescheduleResult =
  | { ok: true; customerName: string; startTime: string }
  | { ok: false; error: string };

type Window = { serviceId: string; professionalId: string; start: number; end: number };

type RescheduleContext = {
  reservation: Reservation;
  currentStart: number;
  windows: Window[];
  busy: BusyBlock[];
  customerBusy: Array<{ startTime: string; windows: Window[] }>;
};

export function canRescheduleReservation(status: ReservationStatus): boolean {
  switch (status) {
    case "pending_deposit":
    case "confirmed":
      return true;
    case "completed":
    case "cancelled":
    case "no_show":
      return false;
    default: {
      const _never: never = status;
      return _never;
    }
  }
}

function assignmentsFor(reservation: Reservation, dayReservations: Reservation[]): ServiceAssignment[] {
  const resolved = resolveReservationAssignments(reservation, dayReservations);
  if (resolved.length > 0) return resolved;
  return expandReservationServiceWindows(reservation.startTime, reservation.serviceIds).map(
    (window) => ({
      serviceId: window.serviceId,
      professionalId: FALLBACK_CHAIR_ID,
      startTime: window.startTime,
      endTime: window.endTime,
    }),
  );
}

function toWindows(assignments: ServiceAssignment[]): Window[] | null {
  const windows: Window[] = [];
  for (const assignment of assignments) {
    const start = parseTimeToMinutes(assignment.startTime);
    const end = parseTimeToMinutes(assignment.endTime);
    if (start == null || end == null || end <= start) return null;
    windows.push({
      serviceId: assignment.serviceId,
      professionalId: assignment.professionalId,
      start,
      end,
    });
  }
  return windows;
}

function buildContext(reservation: Reservation, reservations: Reservation[]): RescheduleContext | null {
  const currentStart = parseTimeToMinutes(reservation.startTime);
  if (currentStart == null) return null;
  const dayReservations = reservations.filter((item) => item.date === reservation.date);
  const windows = toWindows(assignmentsFor(reservation, dayReservations));
  if (!windows || windows.length === 0) return null;

  const customerBusy = dayReservations
    .filter(
      (item) =>
        item.id !== reservation.id && reservationHoldsSlot(item) && isSameCustomer(reservation, item),
    )
    .map((item) => ({
      startTime: item.startTime,
      windows: toWindows(assignmentsFor(item, dayReservations)) ?? [],
    }));

  return {
    reservation,
    currentStart,
    windows,
    busy: busyBlocksForDate(dayReservations, reservation.date, {
      excludeReservationId: reservation.id,
    }),
    customerBusy,
  };
}

function planShift(
  context: RescheduleContext,
  nextStart: number,
): { ok: true; assignments: ServiceAssignment[] } | { ok: false; error: string } {
  const delta = nextStart - context.currentStart;
  const shifted = context.windows.map((window) => ({
    ...window,
    start: window.start + delta,
    end: window.end + delta,
  }));

  const dayStart = OPERATION.openHour * 60;
  const dayEnd = OPERATION.closeHour * 60;
  if (shifted.some((window) => window.start < dayStart || window.end > dayEnd)) {
    return {
      ok: false,
      error: `Esse horário fica fora do expediente (${OPERATION.openHour}h–${OPERATION.closeHour}h).`,
    };
  }

  const assignments = shifted.map((window) => ({
    serviceId: window.serviceId,
    professionalId: window.professionalId,
    startTime: formatMinutesToTime(window.start),
    endTime: formatMinutesToTime(window.end),
  }));

  for (const [index, window] of shifted.entries()) {
    const conflict = context.busy.find(
      (block) =>
        block.professionalId === window.professionalId &&
        intervalsOverlap(window.start, window.end, block.startMinutes, block.endMinutes),
    );
    if (conflict) {
      const who = getReservation(conflict.reservationId)?.customerName.trim() || "outra cliente";
      return {
        ok: false,
        error: `${assignmentLabel(assignments[index])} já tem ${who} nesse horário. Escolha outro horário ou troque o profissional antes.`,
      };
    }
  }

  for (const other of context.customerBusy) {
    const repeated = shifted.some((next) =>
      other.windows.some(
        (current) =>
          current.serviceId === next.serviceId &&
          intervalsOverlap(next.start, next.end, current.start, current.end),
      ),
    );
    if (repeated) {
      return {
        ok: false,
        error: `${context.reservation.customerName.trim()} já tem esse serviço reservado às ${other.startTime}.`,
      };
    }
  }

  return { ok: true, assignments };
}

/** Horários livres no mesmo dia, mantendo os profissionais e a duração já gravados. */
export function listRescheduleSlots(reservation: Reservation, reservations: Reservation[]): string[] {
  if (!canRescheduleReservation(reservation.status)) return [];
  const context = buildContext(reservation, reservations);
  if (!context) return [];

  const slots: string[] = [];
  const dayEnd = OPERATION.closeHour * 60;
  for (let cursor = OPERATION.openHour * 60; cursor < dayEnd; cursor += SLOT_STEP_MINUTES) {
    if (cursor === context.currentStart) continue;
    if (planShift(context, cursor).ok) slots.push(formatMinutesToTime(cursor));
  }
  return slots;
}

export function rescheduleSlotsById(
  reservations: Reservation[],
  date?: string,
): Record<string, string[]> {
  const slots: Record<string, string[]> = {};
  for (const reservation of reservations) {
    if (date && reservation.date !== date) continue;
    if (canRescheduleReservation(reservation.status)) {
      slots[reservation.id] = listRescheduleSlots(reservation, reservations);
    }
  }
  return slots;
}

type RescheduleInput = { reservationId: string; startTime: string };

/** Muda o horário de início da mesma reserva, sem mexer em pagamento ou profissionais. */
export async function rescheduleReservation(input: RescheduleInput): Promise<RescheduleResult> {
  await ensureStoreReady();
  const current = getReservation(input.reservationId.trim());
  if (!current) return { ok: false, error: "Reserva não encontrada." };
  try {
    return await withBookingDateLock(current.date, () => rescheduleLocked(input));
  } catch (error) {
    if (error instanceof Error && error.message === "BOOKING_LOCK_BUSY") {
      return { ok: false, error: "Este horário está sendo reservado agora. Tente de novo em instantes." };
    }
    throw error;
  }
}

async function rescheduleLocked(input: RescheduleInput): Promise<RescheduleResult> {
  await ensureStoreReady();
  const reservation = getReservation(input.reservationId.trim());
  if (!reservation) return { ok: false, error: "Reserva não encontrada." };
  if (!canRescheduleReservation(reservation.status)) {
    return { ok: false, error: "Esta reserva não permite ajustar o horário." };
  }

  const nextStart = parseTimeToMinutes(input.startTime);
  if (nextStart == null) return { ok: false, error: "Escolha um horário válido." };

  const context = buildContext(reservation, listReservations());
  if (!context) return { ok: false, error: "Não achei o horário desta reserva." };
  if (nextStart === context.currentStart) {
    return { ok: false, error: "Escolha um horário diferente do atual." };
  }

  const plan = planShift(context, nextStart);
  if (!plan.ok) return plan;

  const startTime = formatMinutesToTime(nextStart);
  const updated = await updateReservation(reservation.id, {
    startTime,
    assignments: plan.assignments,
  });
  if (!updated) return { ok: false, error: "Não foi possível salvar o novo horário." };

  return { ok: true, customerName: reservation.customerName, startTime };
}

import { OPERATION } from "@/lib/constants";
import { listPricedServices } from "@/lib/pricing";
import type { Reservation, ServiceCategory } from "@/lib/types";

/** Intervalo entre horários oferecidos no formulário. */
export const SLOT_STEP_MINUTES = 30;

/** Sinal pendente segura o horário por este prazo (alinha ao PIX ~1h + folga). */
export const PENDING_DEPOSIT_HOLD_MS = 2 * 60 * 60 * 1000;

const DEFAULT_DURATION_BY_CATEGORY: Record<ServiceCategory, number> = {
  cabelo: 60,
  barbearia: 45,
  rosto: 75,
  unhas: 60,
};

const FALLBACK_DURATION_MINUTES = 60;

export function parseTimeToMinutes(time: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function formatMinutesToTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function durationForServiceId(serviceId: string): number {
  const service = listPricedServices().find((s) => s.id === serviceId);
  if (service?.durationMinutes != null && service.durationMinutes > 0) {
    return service.durationMinutes;
  }
  if (service) {
    return DEFAULT_DURATION_BY_CATEGORY[service.category] ?? FALLBACK_DURATION_MINUTES;
  }
  return FALLBACK_DURATION_MINUTES;
}

export function sumServicesDurationMinutes(serviceIds: string[]): number {
  if (serviceIds.length === 0) return FALLBACK_DURATION_MINUTES;
  const total = serviceIds.reduce((sum, id) => sum + durationForServiceId(id), 0);
  return Math.max(total, SLOT_STEP_MINUTES);
}

export function reservationHoldsSlot(
  reservation: Reservation,
  nowMs = Date.now(),
): boolean {
  if (reservation.status === "cancelled" || reservation.status === "no_show") {
    return false;
  }
  if (reservation.status === "pending_deposit") {
    const created = Date.parse(reservation.createdAt);
    if (!Number.isFinite(created)) return true;
    return nowMs - created < PENDING_DEPOSIT_HOLD_MS;
  }
  return true;
}

function intervalsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
): boolean {
  return startA < endB && startB < endA;
}

export type BusyBlock = {
  reservationId: string;
  startMinutes: number;
  endMinutes: number;
};

export function busyBlocksForDate(
  reservations: Reservation[],
  date: string,
  options?: { excludeReservationId?: string; nowMs?: number },
): BusyBlock[] {
  const blocks: BusyBlock[] = [];

  for (const reservation of reservations) {
    if (reservation.date !== date) continue;
    if (options?.excludeReservationId && reservation.id === options.excludeReservationId) {
      continue;
    }
    if (!reservationHoldsSlot(reservation, options?.nowMs)) continue;

    const start = parseTimeToMinutes(reservation.startTime);
    if (start == null) continue;
    const duration = sumServicesDurationMinutes(reservation.serviceIds);
    blocks.push({
      reservationId: reservation.id,
      startMinutes: start,
      endMinutes: start + duration,
    });
  }

  return blocks;
}

export function slotConflictsWithBusy(
  startMinutes: number,
  durationMinutes: number,
  busy: BusyBlock[],
): boolean {
  const endMinutes = startMinutes + durationMinutes;
  return busy.some((block) =>
    intervalsOverlap(startMinutes, endMinutes, block.startMinutes, block.endMinutes),
  );
}

/**
 * Horários livres no dia: do openHour até caber a duração antes do closeHour.
 */
export function listAvailableSlots(input: {
  date: string;
  serviceIds: string[];
  reservations: Reservation[];
  excludeReservationId?: string;
  nowMs?: number;
}): string[] {
  const duration = sumServicesDurationMinutes(input.serviceIds);
  const busy = busyBlocksForDate(input.reservations, input.date, {
    excludeReservationId: input.excludeReservationId,
    nowMs: input.nowMs,
  });

  const dayStart = OPERATION.openHour * 60;
  const dayEnd = OPERATION.closeHour * 60;
  const slots: string[] = [];

  for (let cursor = dayStart; cursor + duration <= dayEnd; cursor += SLOT_STEP_MINUTES) {
    if (!slotConflictsWithBusy(cursor, duration, busy)) {
      slots.push(formatMinutesToTime(cursor));
    }
  }

  return slots;
}

export function assertSlotAvailable(input: {
  date: string;
  startTime: string;
  serviceIds: string[];
  reservations: Reservation[];
  excludeReservationId?: string;
  nowMs?: number;
}): { ok: true } | { ok: false; error: string } {
  const start = parseTimeToMinutes(input.startTime);
  if (start == null) {
    return { ok: false, error: "Horário inválido" };
  }

  const duration = sumServicesDurationMinutes(input.serviceIds);
  const dayStart = OPERATION.openHour * 60;
  const dayEnd = OPERATION.closeHour * 60;

  if (start < dayStart || start + duration > dayEnd) {
    return {
      ok: false,
      error: `Horário fora do expediente (${OPERATION.openHour}h–${OPERATION.closeHour}h) ou duração não cabe.`,
    };
  }

  const busy = busyBlocksForDate(input.reservations, input.date, {
    excludeReservationId: input.excludeReservationId,
    nowMs: input.nowMs,
  });

  if (slotConflictsWithBusy(start, duration, busy)) {
    return {
      ok: false,
      error: "Este horário já está reservado. Escolha outro na lista de disponíveis.",
    };
  }

  return { ok: true };
}

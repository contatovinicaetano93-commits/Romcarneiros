import { withBookingDatesLock } from "@/lib/booking-lock";
import { OPERATION, isOperationOpenDate, priceMultiplierForDate } from "@/lib/constants";
import { isSameCustomer } from "@/lib/customer-identity";
import { sendReservationRescheduleEmail } from "@/lib/email/reservation-reschedule";
import { formatBRL, formatDate } from "@/lib/format";
import { ensureRestanteEntry } from "@/lib/payments/reconcile";
import { todayIsoSaoPaulo } from "@/lib/payments/rede/sync";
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
  findPendingRestante,
  getReservation,
  listLedgerEntries,
  listReservations,
  updateLedgerStatus,
  updateReservation,
} from "@/lib/store";
import type {
  RescheduleDayOption,
  RescheduleOptions,
  ReschedulePricePreview,
} from "@/lib/reschedule-types";
import type { Reservation, ReservationStatus, ServiceAssignment } from "@/lib/types";

export type { RescheduleDayOption, RescheduleOptions, ReschedulePricePreview };

export type RescheduleResult =
  | {
      ok: true;
      customerName: string;
      date: string;
      startTime: string;
      emailSent: boolean;
      emailNote: string | null;
    }
  | { ok: false; error: string };

type Window = { serviceId: string; professionalId: string; start: number; end: number };

type RescheduleContext = {
  reservation: Reservation;
  date: string;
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

function paidCentsFor(reservationId: string): number {
  return listLedgerEntries()
    .filter((entry) => entry.reservationId === reservationId && entry.status === "paid")
    .reduce((sum, entry) => sum + entry.amountCents, 0);
}

function restanteOf(reservationId: string) {
  return listLedgerEntries().find(
    (entry) => entry.reservationId === reservationId && entry.kind === "restante",
  );
}

function currentRemainingCents(reservation: Reservation): number {
  const pending = findPendingRestante(reservation.id);
  if (pending) return pending.amountCents;
  if (reservation.totalCents == null) return 0;
  return Math.max(reservation.totalCents - paidCentsFor(reservation.id), 0);
}

function multiplierChanged(reservation: Reservation, nextDate: string): boolean {
  return priceMultiplierForDate(reservation.date) !== priceMultiplierForDate(nextDate);
}

function nextPricesForDate(
  reservation: Reservation,
  nextDate: string,
): { totalCents: number | null; servicePricesCents: Record<string, number | null> | undefined } {
  if (!multiplierChanged(reservation, nextDate)) {
    return {
      totalCents: reservation.totalCents,
      servicePricesCents: reservation.servicePricesCents,
    };
  }

  const oldMultiplier = priceMultiplierForDate(reservation.date);
  const newMultiplier = priceMultiplierForDate(nextDate);
  if (reservation.totalCents == null || oldMultiplier <= 0) {
    return {
      totalCents: reservation.totalCents,
      servicePricesCents: reservation.servicePricesCents,
    };
  }

  const snapshot: Record<string, number | null> | undefined = reservation.servicePricesCents
    ? Object.fromEntries(
        reservation.serviceIds.map((serviceId) => {
          const stored = reservation.servicePricesCents?.[serviceId];
          return [
            serviceId,
            stored == null ? null : Math.round((stored / oldMultiplier) * newMultiplier),
          ];
        }),
      )
    : undefined;

  return {
    totalCents: Math.round((reservation.totalCents / oldMultiplier) * newMultiplier),
    servicePricesCents: snapshot,
  };
}

export function previewReschedulePrice(
  reservation: Reservation,
  nextDate: string,
): ReschedulePricePreview {
  const paidCents = paidCentsFor(reservation.id);
  const currentRemaining = currentRemainingCents(reservation);
  const nextPrices = nextPricesForDate(reservation, nextDate);
  const nextTotal = nextPrices.totalCents;
  const priceChanged = multiplierChanged(reservation, nextDate);
  const nextRemaining = !priceChanged
    ? currentRemaining
    : nextTotal == null
      ? currentRemaining
      : Math.max(nextTotal - paidCents, 0);
  const overpaidCents = nextTotal == null ? 0 : Math.max(paidCents - nextTotal, 0);
  const restante = restanteOf(reservation.id);
  let blockedReason: string | null = null;

  if (reservation.status === "pending_deposit" && reservation.date !== nextDate) {
    blockedReason =
      "Espere o pagamento do sinal ou cancele e faça de novo. O PIX já gerado não muda de valor.";
  } else if (
    reservation.status === "confirmed" &&
    restante?.status === "paid" &&
    nextTotal != null &&
    paidCents < nextTotal
  ) {
    blockedReason =
      "O restante desta ficha já foi baixado e o novo dia custa mais. Ajuste o caixa antes de mudar o dia.";
  } else if (reservation.status === "completed") {
    blockedReason = "Reserva já quitada não muda de dia por aqui.";
  }

  const parts = [
    `Total atual ${formatBRL(reservation.totalCents)}; no novo dia ${formatBRL(nextTotal)}.`,
    `Já pago ${formatBRL(paidCents)}. O sinal pago permanece.`,
    `Restante atual ${formatBRL(currentRemaining)}; depois da mudança ${formatBRL(nextRemaining)}.`,
  ];
  if (overpaidCents > 0) {
    parts.push(
      `O valor já pago supera o novo total em ${formatBRL(overpaidCents)}. Esse valor fica no caixa, sem estorno automático.`,
    );
  }
  if (nextDate === "2026-12-31" || reservation.date === "2026-12-31") {
    parts.push("Em 31/12 os serviços têm acréscimo de 20%.");
  }

  return {
    date: nextDate,
    dateLabel: formatDate(nextDate),
    currentTotalCents: reservation.totalCents,
    nextTotalCents: nextTotal,
    paidCents,
    currentRemainingCents: currentRemaining,
    nextRemainingCents: nextRemaining,
    remainingDeltaCents: nextRemaining - currentRemaining,
    overpaidCents,
    priceChanged,
    blockedReason,
    summary: parts.join(" "),
  };
}

function buildContext(
  reservation: Reservation,
  reservations: Reservation[],
  date: string,
): RescheduleContext | null {
  const currentStart = parseTimeToMinutes(reservation.startTime);
  if (currentStart == null) return null;
  const sourceDay = reservations.filter((item) => item.date === reservation.date);
  const windows = toWindows(assignmentsFor(reservation, sourceDay));
  if (!windows || windows.length === 0) return null;

  const dayReservations = reservations.filter((item) => item.date === date);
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
    date,
    currentStart,
    windows,
    busy: busyBlocksForDate(dayReservations, date, {
      excludeReservationId: reservation.id,
    }),
    customerBusy,
  };
}

function planShift(
  context: RescheduleContext,
  nextStart: number,
): { ok: true; assignments: ServiceAssignment[] } | { ok: false; error: string } {
  const origin = context.windows[0]?.start ?? context.currentStart;
  const delta = nextStart - origin;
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

function operationOpenDates(reservationDate: string): string[] {
  const today = todayIsoSaoPaulo();
  const dates: string[] = [];
  const cursor = new Date(`${OPERATION.startDate}T12:00:00Z`);
  const end = new Date(`${OPERATION.endDate}T12:00:00Z`);
  while (cursor <= end) {
    const iso = cursor.toISOString().slice(0, 10);
    if (isOperationOpenDate(iso) && (iso >= today || iso === reservationDate)) dates.push(iso);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

function dayAlreadyPassed(date: string, reservationDate: string): boolean {
  return date < todayIsoSaoPaulo() && date !== reservationDate;
}

/** Horários livres no dia pedido, mantendo os profissionais e a duração já gravados. */
export function listRescheduleSlots(
  reservation: Reservation,
  reservations: Reservation[],
  date = reservation.date,
): string[] {
  if (!canRescheduleReservation(reservation.status)) return [];
  if (!isOperationOpenDate(date) || dayAlreadyPassed(date, reservation.date)) return [];
  const preview = previewReschedulePrice(reservation, date);
  if (preview.blockedReason) return [];
  const context = buildContext(reservation, reservations, date);
  if (!context) return [];

  const slots: string[] = [];
  const dayEnd = OPERATION.closeHour * 60;
  for (let cursor = OPERATION.openHour * 60; cursor < dayEnd; cursor += SLOT_STEP_MINUTES) {
    if (date === reservation.date && cursor === context.currentStart) continue;
    if (planShift(context, cursor).ok) slots.push(formatMinutesToTime(cursor));
  }
  return slots;
}

export function rescheduleOptionsFor(
  reservation: Reservation,
  reservations: Reservation[],
): RescheduleOptions | null {
  if (!canRescheduleReservation(reservation.status)) return null;
  return {
    reservationId: reservation.id,
    currentDate: reservation.date,
    currentDateLabel: formatDate(reservation.date),
    currentStartTime: reservation.startTime,
    days: operationOpenDates(reservation.date).map((date) => ({
      date,
      dateLabel: formatDate(date),
      slots: listRescheduleSlots(reservation, reservations, date),
      preview: previewReschedulePrice(reservation, date),
    })),
  };
}

export function rescheduleOptionsById(
  reservations: Reservation[],
  date?: string,
): Record<string, RescheduleOptions> {
  const options: Record<string, RescheduleOptions> = {};
  for (const reservation of reservations) {
    if (date && reservation.date !== date) continue;
    const item = rescheduleOptionsFor(reservation, reservations);
    if (item) options[reservation.id] = item;
  }
  return options;
}

/** @deprecated Use rescheduleOptionsById — mantido só se alguma tela ainda pedir horários do mesmo dia. */
export function rescheduleSlotsById(
  reservations: Reservation[],
  date?: string,
): Record<string, string[]> {
  const slots: Record<string, string[]> = {};
  for (const reservation of reservations) {
    if (date && reservation.date !== date) continue;
    if (canRescheduleReservation(reservation.status)) {
      slots[reservation.id] = listRescheduleSlots(reservation, reservations, reservation.date);
    }
  }
  return slots;
}

async function applyRemainingAfterPriceChange(
  reservation: Reservation,
  nextTotalCents: number | null,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (nextTotalCents == null) return { ok: true };
  const paidCents = paidCentsFor(reservation.id);
  const nextRemaining = Math.max(nextTotalCents - paidCents, 0);
  const pending = findPendingRestante(reservation.id);
  const restante = restanteOf(reservation.id);

  if (pending) {
    if (nextRemaining <= 0) {
      await updateLedgerStatus(pending.id, "cancelled");
      return { ok: true };
    }
    await updateLedgerStatus(pending.id, "pending", { amountCents: nextRemaining });
    return { ok: true };
  }

  if (restante?.status === "paid") {
    if (paidCents < nextTotalCents) {
      return {
        ok: false,
        error:
          "O restante desta ficha já foi baixado e o novo dia custa mais. Ajuste o caixa antes de mudar o dia.",
      };
    }
    return { ok: true };
  }

  if (restante?.status === "cancelled" && nextRemaining > 0) {
    await updateLedgerStatus(restante.id, "pending", { amountCents: nextRemaining });
    return { ok: true };
  }

  if (nextRemaining > 0) {
    await ensureRestanteEntry(reservation.id, nextTotalCents, paidCents);
  }
  return { ok: true };
}

type RescheduleInput = { reservationId: string; date?: string; startTime: string };

/** Muda dia e horário da mesma reserva. O sinal já pago permanece. */
export async function rescheduleReservation(input: RescheduleInput): Promise<RescheduleResult> {
  await ensureStoreReady();
  const current = getReservation(input.reservationId.trim());
  if (!current) return { ok: false, error: "Reserva não encontrada." };
  const nextDate = (input.date?.trim() || current.date).trim();
  try {
    return await withBookingDatesLock([current.date, nextDate], () => rescheduleLocked(input));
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
    return { ok: false, error: "Esta reserva não permite ajustar o agendamento." };
  }

  const nextDate = (input.date?.trim() || reservation.date).trim();
  if (!isOperationOpenDate(nextDate) || dayAlreadyPassed(nextDate, reservation.date)) {
    return { ok: false, error: "Escolha um dia aberto que ainda não passou." };
  }

  const nextStart = parseTimeToMinutes(input.startTime);
  if (nextStart == null) return { ok: false, error: "Escolha um horário válido." };

  const preview = previewReschedulePrice(reservation, nextDate);
  if (preview.blockedReason) return { ok: false, error: preview.blockedReason };

  const context = buildContext(reservation, listReservations(), nextDate);
  if (!context) return { ok: false, error: "Não achei o horário desta reserva." };
  if (nextDate === reservation.date && nextStart === context.currentStart) {
    return { ok: false, error: "Escolha um dia ou horário diferente do atual." };
  }

  const plan = planShift(context, nextStart);
  if (!plan.ok) return plan;

  const startTime = formatMinutesToTime(nextStart);
  const previousDate = reservation.date;
  const previousStartTime = reservation.startTime;
  const previousAssignments = reservation.assignments;
  const previousTotalCents = reservation.totalCents;
  const previousServicePrices = reservation.servicePricesCents;
  const priceChanges = multiplierChanged(reservation, nextDate);
  const nextPrices = nextPricesForDate(reservation, nextDate);
  const previousRestante = restanteOf(reservation.id);
  const previousLedger = previousRestante ? { ...previousRestante } : null;

  const updated = await updateReservation(reservation.id, {
    date: nextDate,
    startTime,
    assignments: plan.assignments,
    ...(priceChanges
      ? {
          totalCents: nextPrices.totalCents,
          servicePricesCents: nextPrices.servicePricesCents,
        }
      : {}),
  });
  if (!updated) return { ok: false, error: "Não foi possível salvar o novo agendamento." };

  if (priceChanges) {
    try {
      const remainingUpdate = await applyRemainingAfterPriceChange(
        { ...reservation, id: reservation.id },
        nextPrices.totalCents,
      );
      if (!remainingUpdate.ok) {
        await updateReservation(reservation.id, {
          date: previousDate,
          startTime: previousStartTime,
          assignments: previousAssignments,
          totalCents: previousTotalCents,
          servicePricesCents: previousServicePrices,
        });
        return remainingUpdate;
      }
    } catch (error) {
      if (previousLedger) {
        await updateLedgerStatus(previousLedger.id, previousLedger.status, {
          amountCents: previousLedger.amountCents,
        });
      } else {
        const created = restanteOf(reservation.id);
        if (created?.status === "pending") await updateLedgerStatus(created.id, "cancelled");
      }
      await updateReservation(reservation.id, {
        date: previousDate,
        startTime: previousStartTime,
        assignments: previousAssignments,
        totalCents: previousTotalCents,
        servicePricesCents: previousServicePrices,
      });
      console.error("[reagendar] falha ao atualizar o restante", error);
      return { ok: false, error: "Não foi possível atualizar o restante. A ficha voltou ao horário anterior." };
    }
  }

  let emailSent = false;
  let emailNote: string | null = null;
  if (updated.status === "confirmed") {
    const email = await sendReservationRescheduleEmail({
      reservation: updated,
      previousDate,
      previousStartTime,
    });
    emailSent = email.sent;
    if (!email.sent) {
      emailNote = email.skipped ?? email.error ?? "Não foi possível enviar o e-mail agora.";
    }
  }

  return {
    ok: true,
    customerName: reservation.customerName,
    date: nextDate,
    startTime,
    emailSent,
    emailNote,
  };
}

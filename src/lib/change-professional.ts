import { withBookingDateLock } from "@/lib/booking-lock";
import { getServiceById } from "@/lib/catalog";
import { FALLBACK_CHAIR_ID, getProfessional, professionalIdsForService } from "@/lib/professionals";
import {
  busyBlocksForDate,
  expandReservationServiceWindows,
  intervalsOverlap,
  parseTimeToMinutes,
  resolveReservationAssignments,
} from "@/lib/scheduling";
import {
  ensureStoreReady,
  getReservation,
  listReservations,
  updateReservation,
} from "@/lib/store";
import type { Reservation, ReservationStatus, ServiceAssignment } from "@/lib/types";

export type ChangeProfessionalResult =
  | { ok: true; customerName: string; professionalName: string }
  | { ok: false; error: string };

function canChangeProfessional(status: ReservationStatus): boolean {
  switch (status) {
    case "pending_deposit":
    case "confirmed":
    case "completed":
      return true;
    case "cancelled":
    case "no_show":
      return false;
    default: {
      const _never: never = status;
      return _never;
    }
  }
}

function assignmentsFor(reservation: Reservation): ServiceAssignment[] {
  const resolved = resolveReservationAssignments(
    reservation,
    listReservations().filter((item) => item.date === reservation.date),
  );
  if (resolved.length > 0) return resolved.map((item) => ({ ...item }));

  return expandReservationServiceWindows(reservation.startTime, reservation.serviceIds).map(
    (window) => ({
      serviceId: window.serviceId,
      professionalId: FALLBACK_CHAIR_ID,
      startTime: window.startTime,
      endTime: window.endTime,
    }),
  );
}

/**
 * Troca o profissional de um serviço numa reserva já feita.
 * O novo profissional precisa estar livre naquele horário.
 * Sobreposição já gravada continua visível; esta troca não cria outra.
 */
type ChangeProfessionalInput = {
  reservationId: string;
  serviceId: string;
  professionalId: string;
};

export async function changeReservationProfessional(
  input: ChangeProfessionalInput,
): Promise<ChangeProfessionalResult> {
  await ensureStoreReady();
  const current = getReservation(input.reservationId.trim());
  if (!current) return { ok: false, error: "Reserva não encontrada." };
  try {
    return await withBookingDateLock(current.date, () => changeReservationProfessionalLocked(input));
  } catch (error) {
    if (error instanceof Error && error.message === "BOOKING_LOCK_BUSY") {
      return { ok: false, error: "Este horário está sendo reservado agora. Tente de novo em instantes." };
    }
    throw error;
  }
}

async function changeReservationProfessionalLocked(
  input: ChangeProfessionalInput,
): Promise<ChangeProfessionalResult> {
  await ensureStoreReady();

  const reservation = getReservation(input.reservationId.trim());
  if (!reservation) return { ok: false, error: "Reserva não encontrada." };
  if (!canChangeProfessional(reservation.status)) {
    return { ok: false, error: "Esta reserva não permite trocar o profissional." };
  }

  const serviceId = input.serviceId.trim();
  if (!reservation.serviceIds.includes(serviceId)) {
    return { ok: false, error: "Este serviço não está nesta reserva." };
  }

  const professionalId = input.professionalId.trim();
  const professional = getProfessional(professionalId);
  if (!professional || !professionalIdsForService(serviceId).includes(professionalId)) {
    const serviceName = getServiceById(serviceId)?.name ?? "este serviço";
    return {
      ok: false,
      error: `${professional?.name ?? "Esse profissional"} não realiza ${serviceName}.`,
    };
  }

  const assignments = assignmentsFor(reservation);
  const current = assignments.find((item) => item.serviceId === serviceId);
  if (!current) return { ok: false, error: "Não achei o horário deste serviço." };
  if (current.professionalId === professionalId) {
    return { ok: true, customerName: reservation.customerName, professionalName: professional.name };
  }

  const start = parseTimeToMinutes(current.startTime);
  const end = parseTimeToMinutes(current.endTime);
  if (start == null || end == null) {
    return { ok: false, error: "Horário do serviço inválido." };
  }

  const busy = busyBlocksForDate(listReservations(), reservation.date, {
    excludeReservationId: reservation.id,
  });
  const conflict = busy.find(
    (block) =>
      block.professionalId === professionalId &&
      intervalsOverlap(start, end, block.startMinutes, block.endMinutes),
  );
  if (conflict) {
    const other = getReservation(conflict.reservationId);
    const who = other?.customerName.trim() || "outra cliente";
    return {
      ok: false,
      error: `${professional.name} já tem ${who} nesse horário.`,
    };
  }

  const nextAssignments = assignments.map((item) =>
    item.serviceId === serviceId ? { ...item, professionalId } : item,
  );
  const updated = await updateReservation(reservation.id, { assignments: nextAssignments });
  if (!updated) return { ok: false, error: "Não foi possível salvar a troca." };

  return {
    ok: true,
    customerName: reservation.customerName,
    professionalName: professional.name,
  };
}

import { getServiceById } from "@/lib/catalog";
import { OPERATION, isOperationOpenDate } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { unpaidReservationMessage } from "@/lib/unpaid-reservation-message";
import { buildReservationDetail } from "@/lib/reservation-detail";
import {
  resolveReservationAssignments,
  reservationAppearsOnAgenda,
  reservationHoldsAgendaSlotWithoutVisit,
  SLOT_STEP_MINUTES,
} from "@/lib/scheduling";
import {
  formatMinutesToTime,
  intervalsOverlap,
  parseTimeToMinutes,
} from "@/lib/service-windows";
import { FALLBACK_CHAIR_ID, listProfessionals, professionalsForService } from "@/lib/professionals";
import type { Reservation, ReservationStatus } from "@/lib/types";

export type OpsBoardCard = {
  reservationId: string;
  customerName: string;
  customerPhone: string;
  startTime: string;
  endTime: string;
  reservationStartTime: string;
  serviceCount: number;
  services: string;
  status: ReservationStatus;
  remainingLabel: string;
  awaitingPayment: boolean;
  unpaidMessage: string;
  serviceId: string;
  professionalId: string;
  professionalOptions: Array<{ id: string; name: string }>;
};

export type OpsBoardCell =
  | { kind: "free"; time: string }
  | { kind: "held"; time: string; label: string; reservationIds: string[] }
  | { kind: "busy"; time: string; cards: OpsBoardCard[]; continues: boolean };

export type OpsBoardColumn = {
  professionalId: string;
  name: string;
  roleLabel: string;
  freeSlots: number;
  cells: OpsBoardCell[];
};

export type OpsDayBoard = {
  date: string;
  dateLabel: string;
  slots: string[];
  columns: OpsBoardColumn[];
  reservationCount: number;
  awaitingPaymentCount: number;
  freeSlotCount: number;
};

export function operationDates(): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${OPERATION.startDate}T12:00:00Z`);
  const end = new Date(`${OPERATION.endDate}T12:00:00Z`);
  while (cursor <= end) {
    const iso = cursor.toISOString().slice(0, 10);
    if (isOperationOpenDate(iso)) dates.push(iso);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export function agendaSlots(): string[] {
  const slots: string[] = [];
  const start = OPERATION.openHour * 60;
  const end = OPERATION.closeHour * 60;
  for (let minutes = start; minutes < end; minutes += SLOT_STEP_MINUTES) {
    slots.push(formatMinutesToTime(minutes));
  }
  return slots;
}

export function buildOpsDayBoard(date: string, reservations: Reservation[]): OpsDayBoard {
  const dayReservations = reservations.filter(
    (reservation) => reservation.date === date && reservationAppearsOnAgenda(reservation),
  );
  const heldReservations = reservations.filter(
    (reservation) => reservation.date === date && reservationHoldsAgendaSlotWithoutVisit(reservation),
  );
  const slots = agendaSlots();
  const professionals = [
    ...listProfessionals(),
    {
      id: FALLBACK_CHAIR_ID,
      name: "Equipe",
      roleLabel: "Sem profissional definido",
    },
  ];

  const columns: OpsBoardColumn[] = professionals.map((professional) => {
    const blocks: Array<{ start: number; end: number; card: OpsBoardCard }> = [];

    for (const reservation of dayReservations) {
      const resolved = resolveReservationAssignments(reservation, dayReservations);
      const assignments =
        resolved.length > 0
          ? resolved
          : [
              {
                serviceId: reservation.serviceIds[0] ?? "servico",
                professionalId: FALLBACK_CHAIR_ID,
                startTime: reservation.startTime,
                endTime:
                  buildReservationDetail(reservation, dayReservations).endTime ??
                  reservation.startTime,
              },
            ];
      const detail = buildReservationDetail(reservation, dayReservations);
      for (const assignment of assignments) {
        if (assignment.professionalId !== professional.id) continue;
        const start = parseTimeToMinutes(assignment.startTime);
        const end = parseTimeToMinutes(assignment.endTime);
        if (start == null || end == null) continue;
        const serviceName = getServiceById(assignment.serviceId)?.name ?? assignment.serviceId;
        blocks.push({
          start,
          end,
          card: {
            reservationId: reservation.id,
            customerName: reservation.customerName,
            customerPhone: reservation.customerPhone,
            startTime: assignment.startTime,
            endTime: assignment.endTime,
            reservationStartTime: reservation.startTime,
            serviceCount: assignments.length,
            services: serviceName,
            status: reservation.status,
            remainingLabel: detail.money.remainingLabel,
            awaitingPayment: reservation.status === "pending_deposit",
            unpaidMessage: unpaidReservationMessage({
              date: reservation.date,
              startTime: reservation.startTime,
              customerName: reservation.customerName,
              professionalNames: detail.windows.map((window) => window.professionalName),
            }),
            serviceId: assignment.serviceId,
            professionalId: assignment.professionalId,
            professionalOptions: professionalsForService(assignment.serviceId).map((pro) => ({
              id: pro.id,
              name: pro.name,
            })),
          },
        });
      }
    }

    const heldBlocks: Array<{ start: number; end: number; reservationId: string }> = [];
    for (const reservation of heldReservations) {
      const resolved = resolveReservationAssignments(reservation, heldReservations);
      const assignments =
        resolved.length > 0
          ? resolved
          : [
              {
                professionalId: FALLBACK_CHAIR_ID,
                startTime: reservation.startTime,
                endTime:
                  buildReservationDetail(reservation, heldReservations).endTime ??
                  reservation.startTime,
              },
            ];
      for (const assignment of assignments) {
        if (assignment.professionalId !== professional.id) continue;
        const start = parseTimeToMinutes(assignment.startTime);
        const end = parseTimeToMinutes(assignment.endTime);
        if (start == null || end == null) continue;
        heldBlocks.push({ start, end, reservationId: reservation.id });
      }
    }

    const cells: OpsBoardCell[] = slots.map((time) => {
      const slotStart = parseTimeToMinutes(time) ?? 0;
      const slotEnd = slotStart + SLOT_STEP_MINUTES;
      const hits = blocks
        .filter((block) => intervalsOverlap(slotStart, slotEnd, block.start, block.end))
        .sort((a, b) => a.start - b.start || a.card.customerName.localeCompare(b.card.customerName));
      if (hits.length === 0) {
        const heldIds = [
          ...new Set(
            heldBlocks
              .filter((block) => intervalsOverlap(slotStart, slotEnd, block.start, block.end))
              .map((block) => block.reservationId),
          ),
        ];
        if (heldIds.length > 0) {
          return {
            kind: "held",
            time,
            label: "Horário reservado — aguardando PIX. Não atender e não encaixar.",
            reservationIds: heldIds,
          };
        }
        return { kind: "free", time };
      }
      const starting = hits.filter((block) => block.start >= slotStart);
      const visible = starting.length > 0 ? starting : hits;
      return {
        kind: "busy",
        time,
        cards: visible.map((block) => block.card),
        continues: starting.length === 0,
      };
    });

    return {
      professionalId: professional.id,
      name: professional.name,
      roleLabel: professional.roleLabel,
      freeSlots: cells.filter((cell) => cell.kind === "free").length,
      cells,
    };
  });

  const visibleColumns = columns.filter(
    (column) =>
      column.professionalId !== FALLBACK_CHAIR_ID ||
      column.cells.some((cell) => cell.kind === "busy" || cell.kind === "held"),
  );

  return {
    date,
    dateLabel: formatDate(date),
    slots,
    columns: visibleColumns,
    reservationCount: dayReservations.length,
    awaitingPaymentCount: dayReservations.filter(
      (reservation) => reservation.status === "pending_deposit",
    ).length,
    freeSlotCount: visibleColumns.reduce((sum, column) => sum + column.freeSlots, 0),
  };
}

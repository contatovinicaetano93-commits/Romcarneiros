import { listActiveServices, SERVICE_CATEGORIES, SERVICES } from "@/lib/catalog";
import { formatBRL } from "@/lib/format";
import { RESERVATION_STATUS_LABEL } from "@/lib/labels";
import { findPendingRestante, listLedgerEntries, listReservations } from "@/lib/store";
import type { Reservation, ReservationStatus, ServiceCategory } from "@/lib/types";

export type DayOverviewSlot = {
  reservationId: string;
  startTime: string;
  customerName: string;
  status: ReservationStatus;
  statusLabel: string;
  serviceCount: number;
  serviceNames: string[];
  pendingRestanteCents: number | null;
  pendingRestanteLabel: string | null;
};

export type DayOverviewCategoryRow = {
  id: ServiceCategory;
  label: string;
  count: number;
};

export type DayOverview = {
  date: string;
  /** Fichas do dia (sem canceladas). */
  reservationCount: number;
  /** Serviços individuais agendados (soma dos itens). */
  serviceCount: number;
  confirmedCount: number;
  pendingDepositCount: number;
  completedCount: number;
  noShowCount: number;
  cancelledCount: number;
  /** Soma dos totais conhecidos das fichas ativas. */
  expectedTotalCents: number;
  expectedTotalLabel: string;
  /** Já pago (sinal + restante) nas fichas do dia. */
  paidCents: number;
  paidLabel: string;
  /** Restante ainda em aberto nas fichas do dia. */
  pendingRestanteCents: number;
  pendingRestanteLabel: string;
  /** Quantas fichas ainda têm restante a receber. */
  pendingRestanteReservations: number;
  byCategory: DayOverviewCategoryRow[];
  timeline: DayOverviewSlot[];
};

function isActiveForFloor(status: ReservationStatus): boolean {
  switch (status) {
    case "pending_deposit":
    case "confirmed":
    case "completed":
    case "no_show":
      return true;
    case "cancelled":
      return false;
    default: {
      const _never: never = status;
      return _never;
    }
  }
}

/**
 * Resumo operacional de um dia: fichas, serviços, caixa pendente e timeline.
 */
export function buildDayOverview(date: string): DayOverview {
  const services = listActiveServices();
  const serviceById = new Map(SERVICES.map((service) => [service.id, service]));
  const categoryLabel = new Map(SERVICE_CATEGORIES.map((category) => [category.id, category.label]));

  const dayReservations = listReservations().filter((reservation) => reservation.date === date);
  const floorReservations = dayReservations.filter((reservation) =>
    isActiveForFloor(reservation.status),
  );

  let confirmedCount = 0;
  let pendingDepositCount = 0;
  let completedCount = 0;
  let noShowCount = 0;
  let cancelledCount = 0;
  let expectedTotalCents = 0;
  let serviceCount = 0;
  const categoryCounts = new Map<ServiceCategory, number>();

  for (const reservation of dayReservations) {
    switch (reservation.status) {
      case "confirmed":
        confirmedCount += 1;
        break;
      case "pending_deposit":
        pendingDepositCount += 1;
        break;
      case "completed":
        completedCount += 1;
        break;
      case "no_show":
        noShowCount += 1;
        break;
      case "cancelled":
        cancelledCount += 1;
        break;
      default: {
        const _never: never = reservation.status;
        void _never;
        break;
      }
    }
  }

  for (const reservation of floorReservations) {
    if (reservation.totalCents != null) {
      expectedTotalCents += reservation.totalCents;
    }
    serviceCount += reservation.serviceIds.length;
    for (const serviceId of reservation.serviceIds) {
      const service = serviceById.get(serviceId);
      if (!service) continue;
      categoryCounts.set(service.category, (categoryCounts.get(service.category) ?? 0) + 1);
    }
  }

  const reservationIds = new Set(floorReservations.map((reservation) => reservation.id));
  let paidCents = 0;
  for (const entry of listLedgerEntries()) {
    if (!reservationIds.has(entry.reservationId)) continue;
    if (entry.status !== "paid") continue;
    paidCents += entry.amountCents;
  }

  let pendingRestanteCents = 0;
  let pendingRestanteReservations = 0;
  const timeline: DayOverviewSlot[] = floorReservations
    .slice()
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .map((reservation) => slotFromReservation(reservation, serviceById));

  for (const slot of timeline) {
    if (slot.pendingRestanteCents != null && slot.pendingRestanteCents > 0) {
      pendingRestanteCents += slot.pendingRestanteCents;
      pendingRestanteReservations += 1;
    }
  }

  const byCategory = SERVICE_CATEGORIES.map((category) => ({
    id: category.id,
    label: categoryLabel.get(category.id) ?? category.label,
    count: categoryCounts.get(category.id) ?? 0,
  })).filter((row) => row.count > 0);

  return {
    date,
    reservationCount: floorReservations.length,
    serviceCount,
    confirmedCount,
    pendingDepositCount,
    completedCount,
    noShowCount,
    cancelledCount,
    expectedTotalCents,
    expectedTotalLabel: formatBRL(expectedTotalCents),
    paidCents,
    paidLabel: formatBRL(paidCents),
    pendingRestanteCents,
    pendingRestanteLabel: formatBRL(pendingRestanteCents),
    pendingRestanteReservations,
    byCategory,
    timeline,
  };
}

function slotFromReservation(
  reservation: Reservation,
  serviceById: Map<string, { name: string }>,
): DayOverviewSlot {
  const pending = findPendingRestante(reservation.id);
  const pendingCents =
    pending && pending.amountCents > 0 && reservation.status !== "completed"
      ? pending.amountCents
      : null;

  return {
    reservationId: reservation.id,
    startTime: reservation.startTime,
    customerName: reservation.customerName,
    status: reservation.status,
    statusLabel: RESERVATION_STATUS_LABEL[reservation.status],
    serviceCount: reservation.serviceIds.length,
    serviceNames: reservation.serviceIds.map(
      (id) => serviceById.get(id)?.name ?? id,
    ),
    pendingRestanteCents: pendingCents,
    pendingRestanteLabel: pendingCents != null ? formatBRL(pendingCents) : null,
  };
}

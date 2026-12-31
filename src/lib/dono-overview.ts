import { OPERATION, isOperationOpenDate, priceMultiplierForDate } from "@/lib/constants";
import { buildDayOverview, type DayOverview } from "@/lib/day-overview";
import { formatBRL } from "@/lib/format";
import { listPricedServices } from "@/lib/pricing";
import { listAgendaForProfessional } from "@/lib/professional-agenda";
import { listProfessionals } from "@/lib/professionals";
import { todayIsoSaoPaulo } from "@/lib/payments/rede/sync";
import { reservationAppearsOnAgenda, resolveReservationAssignments } from "@/lib/scheduling";
import { findPendingRestante, listLedgerEntries, listReservations } from "@/lib/store";
import type { Reservation, ServiceAssignment } from "@/lib/types";

export type DonoSeasonPhase = "before" | "during" | "after";

export type DonoTeamRow = {
  id: string;
  name: string;
  roleLabel: string;
  imageSrc?: string;
  dayCount: number;
  seasonCount: number;
};

export type DonoDayChip = {
  date: string;
  closed: boolean;
  clientCount: number;
};

export type DonoSeasonDayRow = {
  date: string;
  closed: boolean;
  reservationCount: number;
  paidCents: number;
  paidLabel: string;
  pendingCents: number;
  pendingLabel: string;
  expectedCents: number;
  expectedLabel: string;
};

export type DonoSeasonProfessionalRow = {
  id: string;
  name: string;
  roleLabel: string;
  appointments: number;
  reservationCount: number;
  valueCents: number;
  valueLabel: string;
};

export type DonoSeasonOverview = {
  reservationCount: number;
  paidCents: number;
  paidLabel: string;
  pendingCents: number;
  pendingLabel: string;
  expectedCents: number;
  expectedLabel: string;
  cancelledCount: number;
  cancelledWithRetainedCount: number;
  cancelledRetainedCents: number;
  cancelledRetainedLabel: string;
  cancelledRetainedSinalCents: number;
  cancelledRetainedSinalLabel: string;
  cancelledRetainedRestanteCents: number;
  cancelledRetainedRestanteLabel: string;
  noShowCount: number;
  noShowPaidCents: number;
  noShowPaidLabel: string;
  days: DonoSeasonDayRow[];
  professionals: DonoSeasonProfessionalRow[];
};

export type DonoSnapshot = {
  greeting: string;
  today: string;
  date: string;
  phase: DonoSeasonPhase;
  day: DayOverview;
  seasonClients: number;
  seasonPaidCents: number;
  seasonPaidLabel: string;
  seasonPendingCents: number;
  seasonPendingLabel: string;
  season: DonoSeasonOverview;
  team: DonoTeamRow[];
  days: DonoDayChip[];
};

const TEST_SERVICE_ID = "svc_teste";

function greetingSaoPaulo(now = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Sao_Paulo",
      hour: "numeric",
      hour12: false,
    }).format(now),
  );
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

function seasonPhase(today: string): DonoSeasonPhase {
  if (today < OPERATION.startDate) return "before";
  if (today > OPERATION.endDate) return "after";
  return "during";
}

export function listSeasonDates(): string[] {
  const dates: string[] = [];
  let cursor: string = OPERATION.startDate;
  while (cursor <= OPERATION.endDate) {
    dates.push(cursor);
    const next = new Date(`${cursor}T12:00:00-03:00`);
    next.setDate(next.getDate() + 1);
    cursor = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(next);
  }
  return dates;
}

export function resolveDonoDate(raw: string | undefined, today = todayIsoSaoPaulo()): string {
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) && raw >= OPERATION.startDate && raw <= OPERATION.endDate) {
    return raw;
  }
  if (today >= OPERATION.startDate && today <= OPERATION.endDate && isOperationOpenDate(today)) {
    return today;
  }
  if (today > OPERATION.endDate) return OPERATION.endDate;
  return OPERATION.startDate;
}

function isTestReservation(reservation: Reservation): boolean {
  return reservation.serviceIds.includes(TEST_SERVICE_ID);
}

/** Mesma regra do chão de loja em `buildDayOverview`: falta ou ficha que aparece na agenda. */
function isActiveForFloor(reservation: Reservation): boolean {
  if (reservation.status === "no_show") return true;
  return reservationAppearsOnAgenda(reservation);
}

function isDonoDayClient(reservation: Reservation): boolean {
  return reservation.status === "confirmed" || reservation.status === "completed";
}

function pendingRestanteCentsForDay(reservation: Reservation): number {
  const pending = findPendingRestante(reservation.id);
  if (!pending || pending.amountCents <= 0 || reservation.status === "completed") return 0;
  return pending.amountCents;
}

function pricedWeightCents(
  serviceId: string,
  date: string,
  pricedById: Map<string, number | null>,
): number {
  const base = pricedById.get(serviceId);
  if (base == null) return 0;
  return Math.round(base * priceMultiplierForDate(date));
}

function assignmentWeightCents(
  reservation: Reservation,
  serviceId: string,
  pricedById: Map<string, number | null>,
): number {
  const stored = reservation.servicePricesCents?.[serviceId];
  if (typeof stored === "number") return stored;
  return pricedWeightCents(serviceId, reservation.date, pricedById);
}

function assignmentsForReservation(
  reservation: Reservation,
  peers: Reservation[],
): ServiceAssignment[] {
  return resolveReservationAssignments(reservation, peers);
}

/** Rateia o total gravado na ficha entre os profissionais alocados. */
function allocateReservationValue(
  reservation: Reservation,
  assignments: ServiceAssignment[],
  pricedById: Map<string, number | null>,
): Array<{ professionalId: string; cents: number }> {
  const total = reservation.totalCents ?? 0;
  if (assignments.length === 0 || total <= 0) return [];
  if (assignments.length === 1) {
    return [{ professionalId: assignments[0].professionalId, cents: total }];
  }

  const weights = assignments.map((assignment) =>
    Math.max(0, assignmentWeightCents(reservation, assignment.serviceId, pricedById)),
  );
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const shares =
    weightSum > 0
      ? weights.map((weight) => Math.floor((total * weight) / weightSum))
      : assignments.map(() => Math.floor(total / assignments.length));
  const allocated = shares.reduce((sum, cents) => sum + cents, 0);
  shares[shares.length - 1] += total - allocated;

  return assignments.map((assignment, index) => ({
    professionalId: assignment.professionalId,
    cents: shares[index] ?? 0,
  }));
}

function emptySeasonDay(date: string): DonoSeasonDayRow {
  return {
    date,
    closed: !isOperationOpenDate(date),
    reservationCount: 0,
    paidCents: 0,
    paidLabel: formatBRL(0),
    pendingCents: 0,
    pendingLabel: formatBRL(0),
    expectedCents: 0,
    expectedLabel: formatBRL(0),
  };
}

/**
 * Consolida a temporada com as mesmas regras do painel diário do sócio:
 * clientes = confirmadas + concluídas; caixa = fichas do chão de loja.
 * Holds sem pagamento e o serviço de teste ficam de fora. Canceladas entram só no retido.
 */
export function buildDonoSeasonOverview(): DonoSeasonOverview {
  const reservations = listReservations().filter((reservation) => !isTestReservation(reservation));
  const ledger = listLedgerEntries();
  const seasonDates = listSeasonDates();
  const days = new Map(seasonDates.map((date) => [date, emptySeasonDay(date)]));

  const floorByDate = new Map<string, Reservation[]>();
  for (const reservation of reservations) {
    const day = days.get(reservation.date);
    if (!day) continue;
    if (!isActiveForFloor(reservation)) continue;
    const list = floorByDate.get(reservation.date) ?? [];
    list.push(reservation);
    floorByDate.set(reservation.date, list);
    if (isDonoDayClient(reservation)) {
      day.reservationCount += 1;
    }
    if (reservation.totalCents != null) {
      day.expectedCents += reservation.totalCents;
    }
    day.pendingCents += pendingRestanteCentsForDay(reservation);
  }

  const floorIds = new Set(
    [...floorByDate.values()].flatMap((list) => list.map((reservation) => reservation.id)),
  );
  const reservationById = new Map(reservations.map((reservation) => [reservation.id, reservation]));

  for (const entry of ledger) {
    if (entry.status !== "paid") continue;
    if (!floorIds.has(entry.reservationId)) continue;
    const reservation = reservationById.get(entry.reservationId);
    if (!reservation) continue;
    const day = days.get(reservation.date);
    if (!day) continue;
    day.paidCents += entry.amountCents;
  }

  let cancelledCount = 0;
  let cancelledWithRetainedCount = 0;
  let cancelledRetainedCents = 0;
  let cancelledRetainedSinalCents = 0;
  let cancelledRetainedRestanteCents = 0;
  const cancelledIds = new Set<string>();

  for (const reservation of reservations) {
    if (reservation.status !== "cancelled") continue;
    if (!days.has(reservation.date)) continue;
    cancelledCount += 1;
    cancelledIds.add(reservation.id);
  }

  const cancelledPaidIds = new Set<string>();
  for (const entry of ledger) {
    if (!cancelledIds.has(entry.reservationId)) continue;
    if (entry.status !== "paid") continue;
    cancelledPaidIds.add(entry.reservationId);
    cancelledRetainedCents += entry.amountCents;
    if (entry.kind === "sinal") cancelledRetainedSinalCents += entry.amountCents;
    if (entry.kind === "restante") cancelledRetainedRestanteCents += entry.amountCents;
  }
  cancelledWithRetainedCount = cancelledPaidIds.size;

  const noShowReservations = reservations.filter(
    (reservation) => reservation.status === "no_show" && days.has(reservation.date),
  );
  const noShowCount = noShowReservations.length;
  const noShowIds = new Set(noShowReservations.map((reservation) => reservation.id));
  let noShowPaidCents = 0;
  for (const entry of ledger) {
    if (!noShowIds.has(entry.reservationId)) continue;
    if (entry.status !== "paid") continue;
    noShowPaidCents += entry.amountCents;
  }

  const dayRows = seasonDates.map((date) => {
    const day = days.get(date) ?? emptySeasonDay(date);
    return {
      ...day,
      paidLabel: formatBRL(day.paidCents),
      pendingLabel: formatBRL(day.pendingCents),
      expectedLabel: formatBRL(day.expectedCents),
    };
  });

  const reservationCount = dayRows.reduce((sum, day) => sum + day.reservationCount, 0);
  const paidCents = dayRows.reduce((sum, day) => sum + day.paidCents, 0);
  const pendingCents = dayRows.reduce((sum, day) => sum + day.pendingCents, 0);
  const expectedCents = dayRows.reduce((sum, day) => sum + day.expectedCents, 0);

  const pricedById = new Map(
    listPricedServices().map((service) => [service.id, service.priceCents]),
  );
  const clientReservations = reservations.filter(
    (reservation) => isDonoDayClient(reservation) && days.has(reservation.date),
  );
  const peersByDate = new Map<string, Reservation[]>();
  for (const reservation of clientReservations) {
    const list = peersByDate.get(reservation.date) ?? [];
    list.push(reservation);
    peersByDate.set(reservation.date, list);
  }

  const professionalValue = new Map<string, number>();
  const countedReservationIds = new Set<string>();
  for (const reservation of clientReservations) {
    countedReservationIds.add(reservation.id);
    const assignments = assignmentsForReservation(
      reservation,
      peersByDate.get(reservation.date) ?? [reservation],
    );
    for (const part of allocateReservationValue(reservation, assignments, pricedById)) {
      professionalValue.set(
        part.professionalId,
        (professionalValue.get(part.professionalId) ?? 0) + part.cents,
      );
    }
  }

  const professionals = listProfessionals()
    .map((pro) => {
      const agenda = listAgendaForProfessional(pro.id).filter((item) =>
        countedReservationIds.has(item.reservationId),
      );
      const valueCents = professionalValue.get(pro.id) ?? 0;
      return {
        id: pro.id,
        name: pro.name,
        roleLabel: pro.roleLabel,
        appointments: agenda.length,
        reservationCount: new Set(agenda.map((item) => item.reservationId)).size,
        valueCents,
        valueLabel: formatBRL(valueCents),
      };
    })
    .sort(
      (a, b) =>
        b.valueCents - a.valueCents ||
        b.appointments - a.appointments ||
        a.name.localeCompare(b.name, "pt-BR"),
    );

  return {
    reservationCount,
    paidCents,
    paidLabel: formatBRL(paidCents),
    pendingCents,
    pendingLabel: formatBRL(pendingCents),
    expectedCents,
    expectedLabel: formatBRL(expectedCents),
    cancelledCount,
    cancelledWithRetainedCount,
    cancelledRetainedCents,
    cancelledRetainedLabel: formatBRL(cancelledRetainedCents),
    cancelledRetainedSinalCents,
    cancelledRetainedSinalLabel: formatBRL(cancelledRetainedSinalCents),
    cancelledRetainedRestanteCents,
    cancelledRetainedRestanteLabel: formatBRL(cancelledRetainedRestanteCents),
    noShowCount,
    noShowPaidCents,
    noShowPaidLabel: formatBRL(noShowPaidCents),
    days: dayRows,
    professionals,
  };
}

export function buildDonoSnapshot(date: string, now = new Date()): DonoSnapshot {
  const today = todayIsoSaoPaulo(now);
  const day = buildDayOverview(date);
  const reservations = listReservations();
  const active = reservations.filter(
    (reservation) =>
      reservation.status === "confirmed" ||
      reservation.status === "completed" ||
      reservation.status === "no_show",
  );
  const season = buildDonoSeasonOverview();

  const team = listProfessionals()
    .map((pro) => {
      const agenda = listAgendaForProfessional(pro.id);
      return {
        id: pro.id,
        name: pro.name,
        roleLabel: pro.roleLabel,
        imageSrc: pro.imageSrc,
        dayCount: agenda.filter((item) => item.date === date).length,
        seasonCount: agenda.length,
      };
    })
    .sort((a, b) => b.dayCount - a.dayCount || a.name.localeCompare(b.name, "pt-BR"));

  const days = listSeasonDates().map((seasonDate) => ({
    date: seasonDate,
    closed: !isOperationOpenDate(seasonDate),
    clientCount: active.filter((reservation) => reservation.date === seasonDate).length,
  }));

  return {
    greeting: greetingSaoPaulo(now),
    today,
    date,
    phase: seasonPhase(today),
    day,
    seasonClients: season.reservationCount,
    seasonPaidCents: season.paidCents,
    seasonPaidLabel: season.paidLabel,
    seasonPendingCents: season.pendingCents,
    seasonPendingLabel: season.pendingLabel,
    season,
    team,
    days,
  };
}

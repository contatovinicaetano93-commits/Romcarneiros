import { pendingDepositHoldMs } from "@/lib/booking-hold";
import { OPERATION } from "@/lib/constants";
import { listPricedServices } from "@/lib/pricing";
import {
  FALLBACK_CHAIR_ID,
  getProfessional,
  professionalIdsForService,
} from "@/lib/professionals";
import {
  expandServiceWindowsFromItems,
  formatMinutesToTime,
  intervalsOverlap,
  parseTimeToMinutes,
  type ServiceWindow,
} from "@/lib/service-windows";
import { findLedgerByExternalReference } from "@/lib/store";
import type { Reservation, ServiceAssignment, ServiceCategory } from "@/lib/types";

export {
  expandServiceWindowsFromItems,
  formatMinutesToTime,
  intervalsOverlap,
  parseTimeToMinutes,
  type ServiceWindow,
} from "@/lib/service-windows";

/** Intervalo entre horários oferecidos no formulário. */
export const SLOT_STEP_MINUTES = 30;

/** Hold antigo do sinal pendente. Fichas novas usam o prazo gravado + folga. */
export const PENDING_DEPOSIT_HOLD_MS = 2 * 60 * 60 * 1000;

export type SlotQueryOptions = {
  excludeReservationId?: string;
  excludeReservationIds?: readonly string[];
  nowMs?: number;
};

function isExcludedReservation(reservationId: string, options?: SlotQueryOptions): boolean {
  if (options?.excludeReservationId && reservationId === options.excludeReservationId) return true;
  return Boolean(options?.excludeReservationIds?.includes(reservationId));
}

const DEFAULT_DURATION_BY_CATEGORY: Record<ServiceCategory, number> = {
  cabelo: 60,
  barbearia: 45,
  rosto: 75,
  unhas: 60,
};

const FALLBACK_DURATION_MINUTES = 60;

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

/**
 * Orquestra serviços em sequência a partir de um único horário de início.
 * Ex.: corte 60min + barba 45min às 10:00 → 10:00–11:00 e 11:00–11:45.
 */
export function expandReservationServiceWindows(
  startTime: string,
  serviceIds: string[],
): ServiceWindow[] {
  const items = serviceIds.map((id) => {
    const service = listPricedServices().find((s) => s.id === id);
    return {
      id,
      name: service?.name ?? id,
      durationMinutes: durationForServiceId(id),
      priceCents: service?.priceCents ?? null,
    };
  });
  return expandServiceWindowsFromItems(startTime, items);
}

export function reservationEndTime(startTime: string, serviceIds: string[]): string | null {
  const start = parseTimeToMinutes(startTime);
  if (start == null) return null;
  return formatMinutesToTime(start + sumServicesDurationMinutes(serviceIds));
}

export function reservationHoldsSlot(
  reservation: Reservation,
  nowMs = Date.now(),
): boolean {
  if (reservation.status === "cancelled" || reservation.status === "no_show") {
    return false;
  }
  if (reservation.status === "pending_deposit") {
    const ledger = reservation.depositExternalReference
      ? findLedgerByExternalReference(reservation.depositExternalReference)
      : undefined;
    // Maquininha fica presa até a Amanda confirmar ou cancelar. O pagamento
    // pode ter sido aprovado na máquina mesmo se ela esquecer de marcar.
    if (ledger?.channel === "card_machine" || ledger?.channel === "pix_rede") {
      return true;
    }
    // Sinal já pago segura a cadeira até a ficha confirmar.
    if (ledger?.kind === "sinal" && ledger.status === "paid") return true;
    const created = Date.parse(reservation.createdAt);
    if (!Number.isFinite(created)) return true;
    return nowMs - created < pendingDepositHoldMs(reservation);
  }
  return true;
}

function depositLedger(reservation: Reservation) {
  if (!reservation.depositExternalReference) return undefined;
  return findLedgerByExternalReference(reservation.depositExternalReference);
}

/**
 * A agenda do chão de loja mostra quem já pode ser atendida.
 * Encaixe na maquininha continua visível para a operação confirmar o pagamento.
 * PIX ainda não pago segura o horário, mas não entra como cliente agendada.
 */
export function reservationAppearsOnAgenda(reservation: Reservation): boolean {
  switch (reservation.status) {
    case "confirmed":
    case "completed":
      return true;
    case "pending_deposit": {
      const ledger = depositLedger(reservation);
      if (ledger?.status === "paid") return true;
      return ledger?.channel === "card_machine" || ledger?.channel === "pix_rede";
    }
    case "cancelled":
    case "no_show":
      return false;
    default: {
      const _never: never = reservation.status;
      return _never;
    }
  }
}

/** Horário preso por PIX ainda não pago — não é atendimento, mas não pode parecer livre. */
export function reservationHoldsAgendaSlotWithoutVisit(reservation: Reservation): boolean {
  return (
    reservation.status === "pending_deposit" &&
    reservationHoldsSlot(reservation) &&
    !reservationAppearsOnAgenda(reservation)
  );
}

export type BusyBlock = {
  reservationId: string;
  professionalId: string;
  startMinutes: number;
  endMinutes: number;
  serviceId: string;
};

function isProFree(
  professionalId: string,
  startMinutes: number,
  endMinutes: number,
  busy: BusyBlock[],
): boolean {
  return !busy.some(
    (block) =>
      block.professionalId === professionalId &&
      intervalsOverlap(startMinutes, endMinutes, block.startMinutes, block.endMinutes),
  );
}

function loadForProfessional(professionalId: string, busy: BusyBlock[]): number {
  return busy.filter((block) => block.professionalId === professionalId).length;
}

/** Hash estável para “sorteio” entre empates (não fica sempre no primeiro da lista). */
function drawRank(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Escolhe profissional livre para o serviço:
 * 1) só quem faz aquele serviço e está livre na faixa
 * 2) prioriza quem tem menos atendimentos no dia (rodízio por carga)
 * 3) empate → sorteio estável (drawKey), não ordem fixa da lista
 *
 * A ordem de chegada dos clientes já entra pelo busy: reservas anteriores
 * (createdAt) ocupam profissionais antes da nova alocação.
 */
export function pickProfessionalForService(input: {
  serviceId: string;
  startMinutes: number;
  endMinutes: number;
  busy: BusyBlock[];
  drawKey: string;
  /** Se a cliente escolheu alguém, só aloca essa pessoa (e só se estiver livre). */
  preferredProfessionalId?: string | null;
}): string | null {
  const eligible = professionalIdsForService(input.serviceId);

  if (input.preferredProfessionalId) {
    if (!eligible.includes(input.preferredProfessionalId)) return null;
    return isProFree(
      input.preferredProfessionalId,
      input.startMinutes,
      input.endMinutes,
      input.busy,
    )
      ? input.preferredProfessionalId
      : null;
  }

  const free = eligible.filter((proId) =>
    isProFree(proId, input.startMinutes, input.endMinutes, input.busy),
  );
  if (free.length === 0) return null;

  const scored = free.map((id) => ({
    id,
    load: loadForProfessional(id, input.busy),
    draw: drawRank(`${input.drawKey}|${input.serviceId}|${id}`),
  }));

  scored.sort((a, b) => a.load - b.load || a.draw - b.draw || a.id.localeCompare(b.id));
  return scored[0]?.id ?? null;
}

/**
 * Aloca um profissional elegível e livre para cada serviço em sequência.
 * Vários clientes podem ocupar o mesmo horário se houver profissionais diferentes.
 * O mesmo cliente nunca fica em dois serviços ao mesmo tempo (janelas em sequência).
 */
export function assignProfessionalsForWindows(
  windows: ServiceWindow[],
  busy: BusyBlock[],
  drawKey = "default",
  preferredByService: Readonly<Record<string, string>> = {},
): ServiceAssignment[] | null {
  const localBusy = [...busy];
  const assignments: ServiceAssignment[] = [];

  for (const window of windows) {
    const start = parseTimeToMinutes(window.startTime);
    const end = parseTimeToMinutes(window.endTime);
    if (start == null || end == null) return null;

    const freePro = pickProfessionalForService({
      serviceId: window.serviceId,
      startMinutes: start,
      endMinutes: end,
      busy: localBusy,
      drawKey: `${drawKey}|${window.startTime}`,
      preferredProfessionalId: preferredByService[window.serviceId] ?? null,
    });
    if (!freePro) return null;

    assignments.push({
      serviceId: window.serviceId,
      professionalId: freePro,
      startTime: window.startTime,
      endTime: window.endTime,
    });
    localBusy.push({
      reservationId: "pending",
      professionalId: freePro,
      startMinutes: start,
      endMinutes: end,
      serviceId: window.serviceId,
    });
  }

  return assignments;
}

function busyFromAssignments(
  reservationId: string,
  assignments: ServiceAssignment[],
): BusyBlock[] {
  const blocks: BusyBlock[] = [];
  for (const assignment of assignments) {
    const start = parseTimeToMinutes(assignment.startTime);
    const end = parseTimeToMinutes(assignment.endTime);
    if (start == null || end == null) continue;
    blocks.push({
      reservationId,
      professionalId: assignment.professionalId,
      startMinutes: start,
      endMinutes: end,
      serviceId: assignment.serviceId,
    });
  }
  return blocks;
}

/**
 * Resolve quem faz cada serviço.
 * Preferência: assignments salvos na reserva.
 * Senão: reconstrói o dia por ordem de chegada (createdAt) para exibir o mesmo
 * profissional que a orquestração teria escolhido.
 */
export function resolveReservationAssignments(
  reservation: Reservation,
  dayReservations: Reservation[] = [],
): ServiceAssignment[] {
  if (reservation.assignments && reservation.assignments.length > 0) {
    return reservation.assignments;
  }

  const peers = (dayReservations.length > 0 ? dayReservations : [reservation])
    .filter((item) => item.date === reservation.date)
    .filter((item) => reservationHoldsSlot(item) || item.id === reservation.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));

  let busy: BusyBlock[] = [];
  let resolved: ServiceAssignment[] = [];

  for (const item of peers) {
    if (item.assignments && item.assignments.length > 0) {
      busy = [...busy, ...busyFromAssignments(item.id, item.assignments)];
      if (item.id === reservation.id) resolved = item.assignments;
      continue;
    }

    const windows = expandReservationServiceWindows(item.startTime, item.serviceIds);
    const assigned = assignProfessionalsForWindows(windows, busy, item.id);
    if (!assigned) {
      if (item.id === reservation.id) resolved = [];
      continue;
    }
    busy = [...busy, ...busyFromAssignments(item.id, assigned)];
    if (item.id === reservation.id) resolved = assigned;
  }

  return resolved;
}

export function busyBlocksForDate(
  reservations: Reservation[],
  date: string,
  options?: SlotQueryOptions,
): BusyBlock[] {
  const holding = reservations
    .filter((reservation) => reservation.date === date)
    .filter((reservation) => !isExcludedReservation(reservation.id, options))
    .filter((reservation) => reservationHoldsSlot(reservation, options?.nowMs))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));

  const blocks: BusyBlock[] = [];

  for (const reservation of holding) {
    if (reservation.assignments && reservation.assignments.length > 0) {
      blocks.push(...busyFromAssignments(reservation.id, reservation.assignments));
      continue;
    }

    const windows = expandReservationServiceWindows(
      reservation.startTime,
      reservation.serviceIds,
    );
    const assigned = assignProfessionalsForWindows(windows, blocks, reservation.id);
    if (assigned) {
      blocks.push(...busyFromAssignments(reservation.id, assigned));
      continue;
    }

    // Fallback raro: marca bloco no chair virtual se não couber na escala
    const start = parseTimeToMinutes(reservation.startTime);
    if (start == null) continue;
    const duration = sumServicesDurationMinutes(reservation.serviceIds);
    blocks.push({
      reservationId: reservation.id,
      professionalId: FALLBACK_CHAIR_ID,
      startMinutes: start,
      endMinutes: start + duration,
      serviceId: reservation.serviceIds[0] ?? "unknown",
    });
  }

  return blocks;
}

/** @deprecated Prefer busy por profissional; mantido para compat de leituras simples. */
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

/** Mesma semente da prévia em /reservar, para o profissional mostrado bater com a ficha. */
export function slotAssignmentDrawKey(
  date: string,
  startTime: string,
  serviceIds: readonly string[],
): string {
  return `${date}|${startTime}|${serviceIds.join(",")}`;
}

export function planReservationAssignments(input: {
  startTime: string;
  serviceIds: string[];
  reservations: Reservation[];
  date: string;
  excludeReservationId?: string;
  excludeReservationIds?: readonly string[];
  nowMs?: number;
  /** Semente do sorteio (ex.: id da reserva) — estável entre tentativas. */
  drawKey?: string;
  /** Preferência da cliente: serviceId → professionalId. */
  preferredByService?: Readonly<Record<string, string>>;
}): ServiceAssignment[] | null {
  const windows = expandReservationServiceWindows(input.startTime, input.serviceIds);
  if (windows.length === 0) return null;
  const busy = busyBlocksForDate(input.reservations, input.date, {
    excludeReservationId: input.excludeReservationId,
    excludeReservationIds: input.excludeReservationIds,
    nowMs: input.nowMs,
  });
  const drawKey =
    input.drawKey ??
    `${input.date}|${input.startTime}|${input.serviceIds.join(",")}|${busy.length}`;
  return assignProfessionalsForWindows(
    windows,
    busy,
    drawKey,
    input.preferredByService ?? {},
  );
}

/**
 * Horários livres no dia: cabe a sequência do cliente e há profissional livre
 * para cada serviço na janela correspondente.
 */
export function listAvailableSlots(input: {
  date: string;
  serviceIds: string[];
  reservations: Reservation[];
  excludeReservationId?: string;
  excludeReservationIds?: readonly string[];
  nowMs?: number;
  preferredByService?: Readonly<Record<string, string>>;
}): string[] {
  const duration = sumServicesDurationMinutes(input.serviceIds);
  const dayStart = OPERATION.openHour * 60;
  const dayEnd = OPERATION.closeHour * 60;
  const slots: string[] = [];

  for (let cursor = dayStart; cursor + duration <= dayEnd; cursor += SLOT_STEP_MINUTES) {
    const startTime = formatMinutesToTime(cursor);
    const plan = planReservationAssignments({
      startTime,
      serviceIds: input.serviceIds,
      reservations: input.reservations,
      date: input.date,
      excludeReservationId: input.excludeReservationId,
      excludeReservationIds: input.excludeReservationIds,
      nowMs: input.nowMs,
      preferredByService: input.preferredByService,
    });
    if (plan) slots.push(startTime);
  }

  return slots;
}

export function assertSlotAvailable(input: {
  date: string;
  startTime: string;
  serviceIds: string[];
  reservations: Reservation[];
  excludeReservationId?: string;
  excludeReservationIds?: readonly string[];
  nowMs?: number;
  drawKey?: string;
  preferredByService?: Readonly<Record<string, string>>;
}): { ok: true; assignments: ServiceAssignment[] } | { ok: false; error: string } {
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

  const assignments = planReservationAssignments(input);
  if (!assignments) {
    const hasPreference =
      input.preferredByService != null && Object.keys(input.preferredByService).length > 0;
    return {
      ok: false,
      error: hasPreference
        ? "Neste horário o profissional escolhido não está livre para todos os serviços. Troque o horário ou a preferência."
        : "Neste horário não há profissional livre para todos os serviços. Escolha outro na lista.",
    };
  }

  return { ok: true, assignments };
}

/** Valida mapa serviceId → professionalId (só quem faz o serviço). */
export function assertProfessionalPreferences(
  serviceIds: string[],
  preferredByService: Readonly<Record<string, string>> | undefined | null,
): { ok: true; preferredByService: Record<string, string> } | { ok: false; error: string } {
  const cleaned: Record<string, string> = {};
  if (!preferredByService) return { ok: true, preferredByService: cleaned };

  const allowedServices = new Set(serviceIds);
  for (const [serviceId, professionalIdRaw] of Object.entries(preferredByService)) {
    const professionalId = professionalIdRaw?.trim();
    if (!professionalId) continue;
    if (!allowedServices.has(serviceId)) {
      return { ok: false, error: "Preferência de profissional para serviço não selecionado." };
    }
    const eligible = professionalIdsForService(serviceId);
    if (!eligible.includes(professionalId)) {
      const pro = getProfessional(professionalId);
      return {
        ok: false,
        error: `${pro?.name ?? "Profissional"} não realiza um dos serviços escolhidos.`,
      };
    }
    cleaned[serviceId] = professionalId;
  }

  return { ok: true, preferredByService: cleaned };
}

export function assignmentLabel(assignment: ServiceAssignment): string {
  const pro = getProfessional(assignment.professionalId);
  if (pro) return pro.name;
  if (assignment.professionalId === FALLBACK_CHAIR_ID) return "Equipe (a definir)";
  return assignment.professionalId;
}

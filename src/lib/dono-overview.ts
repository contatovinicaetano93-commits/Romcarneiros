import { OPERATION, isOperationOpenDate } from "@/lib/constants";
import { buildDayOverview, type DayOverview, type DayOverviewSlot } from "@/lib/day-overview";
import { formatBRL } from "@/lib/format";
import { listAgendaForProfessional } from "@/lib/professional-agenda";
import { listProfessionals } from "@/lib/professionals";
import { todayIsoSaoPaulo } from "@/lib/payments/rede/sync";
import { listLedgerEntries, listReservations } from "@/lib/store";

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

export type DonoSnapshot = {
  greeting: string;
  today: string;
  date: string;
  isClosed: boolean;
  phase: DonoSeasonPhase;
  day: DayOverview;
  nextSlot: DayOverviewSlot | null;
  seasonClients: number;
  seasonPaidCents: number;
  seasonPaidLabel: string;
  seasonPendingCents: number;
  seasonPendingLabel: string;
  team: DonoTeamRow[];
  days: DonoDayChip[];
};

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

function currentTimeSaoPaulo(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
}

function findNextSlot(
  timeline: DayOverviewSlot[],
  date: string,
  today: string,
  nowTime: string,
): DayOverviewSlot | null {
  if (date < today) return null;
  return (
    timeline.find(
      (slot) =>
        (slot.status === "confirmed" || slot.status === "pending_deposit") &&
        (date > today || slot.startTime >= nowTime),
    ) ?? null
  );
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
  if (today >= OPERATION.startDate && today <= OPERATION.endDate) {
    if (isOperationOpenDate(today)) return today;
    const nextOpen = listSeasonDates().find((d) => d > today && isOperationOpenDate(d));
    return nextOpen ?? today;
  }
  if (today > OPERATION.endDate) return OPERATION.endDate;
  return OPERATION.startDate;
}

export function buildDonoSnapshot(date: string, now = new Date()): DonoSnapshot {
  const today = todayIsoSaoPaulo(now);
  const day = buildDayOverview(date);
  const nextSlot = findNextSlot(day.timeline, date, today, currentTimeSaoPaulo(now));
  const reservations = listReservations();
  const active = reservations.filter((reservation) => reservation.status !== "cancelled");
  const activeIds = new Set(active.map((reservation) => reservation.id));

  let seasonPaidCents = 0;
  let seasonPendingCents = 0;
  for (const entry of listLedgerEntries()) {
    if (!activeIds.has(entry.reservationId)) continue;
    if (entry.status === "paid") seasonPaidCents += entry.amountCents;
    if (entry.kind === "restante" && entry.status === "pending") {
      seasonPendingCents += entry.amountCents;
    }
  }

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
    isClosed: !isOperationOpenDate(date),
    phase: seasonPhase(today),
    day,
    nextSlot,
    seasonClients: active.length,
    seasonPaidCents,
    seasonPaidLabel: formatBRL(seasonPaidCents),
    seasonPendingCents,
    seasonPendingLabel: formatBRL(seasonPendingCents),
    team,
    days,
  };
}

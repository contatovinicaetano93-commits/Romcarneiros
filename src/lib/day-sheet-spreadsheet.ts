import { isFloorStatus } from "@/lib/emergency-print";
import { formatPhoneDisplay } from "@/lib/format";
import {
  PAYMENT_CHANNEL_LABEL,
  PAYMENT_STATUS_LABEL,
  RESERVATION_STATUS_LABEL,
} from "@/lib/labels";
import { buildReservationDetail } from "@/lib/reservation-detail";
import {
  buildSpreadsheetTable,
  centsToSpreadsheet,
  isoDateToBr,
  type SpreadsheetTable,
} from "@/lib/spreadsheet";
import { listLedgerEntries, listReservations } from "@/lib/store";
import type { LedgerEntry, PaymentKind, Reservation } from "@/lib/types";

const DAY_SHEET_HEADERS = [
  "Data",
  "Início",
  "Fim",
  "Cliente",
  "WhatsApp",
  "Status",
  "Serviços",
  "Profissionais",
  "Total",
  "Sinal",
  "Restante",
  "Sinal lançado",
  "Status sinal",
  "Canal sinal",
  "Restante lançado",
  "Status restante",
  "Canal restante",
  "Observação",
];

function ledgerFor(reservationId: string, kind: PaymentKind): LedgerEntry | undefined {
  return listLedgerEntries().find(
    (entry) => entry.reservationId === reservationId && entry.kind === kind,
  );
}

function uniqueJoin(values: string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out.join(" · ");
}

function rowFromReservation(
  reservation: Reservation,
  dayReservations: Reservation[],
): string[] {
  const detail = buildReservationDetail(reservation, dayReservations);
  const sinal = ledgerFor(reservation.id, "sinal");
  const restante = ledgerFor(reservation.id, "restante");

  return [
    isoDateToBr(reservation.date),
    detail.startTime,
    detail.endTime ?? "",
    detail.customerName,
    formatPhoneDisplay(detail.customerPhone),
    RESERVATION_STATUS_LABEL[detail.status],
    uniqueJoin(detail.windows.map((window) => window.name)),
    uniqueJoin(detail.windows.map((window) => window.professionalName)),
    centsToSpreadsheet(reservation.totalCents),
    centsToSpreadsheet(reservation.depositCents),
    centsToSpreadsheet(detail.money.remainingCents),
    sinal ? centsToSpreadsheet(sinal.amountCents) : "",
    sinal ? PAYMENT_STATUS_LABEL[sinal.status] : "",
    sinal ? PAYMENT_CHANNEL_LABEL[sinal.channel] : "",
    restante ? centsToSpreadsheet(restante.amountCents) : "",
    restante ? PAYMENT_STATUS_LABEL[restante.status] : "",
    restante ? PAYMENT_CHANNEL_LABEL[restante.channel] : "",
    detail.notes ?? "",
  ];
}

/** Fichas do dia em colunas — para copiar ou abrir no Excel. */
export function buildDaySheetSpreadsheet(date: string): SpreadsheetTable {
  const dayReservations = listReservations().filter((reservation) => reservation.date === date);
  const rows = dayReservations
    .filter((reservation) => isFloorStatus(reservation.status))
    .slice()
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .map((reservation) => rowFromReservation(reservation, dayReservations));

  return buildSpreadsheetTable(DAY_SHEET_HEADERS, rows);
}

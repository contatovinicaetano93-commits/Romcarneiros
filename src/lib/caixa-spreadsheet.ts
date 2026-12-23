import { formatPhoneDisplay } from "@/lib/format";
import {
  PAYMENT_CHANNEL_LABEL,
  PAYMENT_KIND_LABEL,
  PAYMENT_STATUS_LABEL,
} from "@/lib/labels";
import {
  buildSpreadsheetTable,
  centsToSpreadsheet,
  isoDateToBr,
  type SpreadsheetTable,
} from "@/lib/spreadsheet";
import { getReservation, listLedgerEntries } from "@/lib/store";

const CAIXA_HEADERS = [
  "Data",
  "Hora",
  "Cliente",
  "WhatsApp",
  "Tipo",
  "Canal",
  "Status",
  "Valor",
  "NSU",
  "Referência",
  "Pago em",
];

function paidAtLabel(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

/** Livro de lançamentos — para copiar no fechamento de caixa. */
export function buildCaixaSpreadsheet(): SpreadsheetTable {
  const rows = listLedgerEntries()
    .slice()
    .sort((a, b) => {
      const ra = getReservation(a.reservationId);
      const rb = getReservation(b.reservationId);
      const byDate = (ra?.date ?? "").localeCompare(rb?.date ?? "");
      if (byDate !== 0) return byDate;
      const byTime = (ra?.startTime ?? "").localeCompare(rb?.startTime ?? "");
      if (byTime !== 0) return byTime;
      return a.createdAt.localeCompare(b.createdAt);
    })
    .map((entry) => {
      const reservation = getReservation(entry.reservationId);
      return [
        reservation ? isoDateToBr(reservation.date) : "",
        reservation?.startTime ?? "",
        reservation?.customerName ?? entry.reservationId,
        reservation ? formatPhoneDisplay(reservation.customerPhone) : "",
        entry.kind === "sinal" &&
        reservation?.totalCents != null &&
        entry.amountCents >= reservation.totalCents
          ? "Pagamento integral"
          : PAYMENT_KIND_LABEL[entry.kind],
        PAYMENT_CHANNEL_LABEL[entry.channel],
        PAYMENT_STATUS_LABEL[entry.status],
        centsToSpreadsheet(entry.amountCents),
        entry.nsu ?? "",
        entry.externalReference,
        paidAtLabel(entry.paidAt),
      ];
    });

  return buildSpreadsheetTable(CAIXA_HEADERS, rows);
}

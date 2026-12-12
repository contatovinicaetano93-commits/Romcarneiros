import { settleRestanteManually } from "@/lib/payments/settle";
import {
  findLedgerByExternalReference,
  listLedgerEntries,
  listPendingRestante,
  markLedgerReconciled,
} from "@/lib/store";
import type { ExtractMatchResult, ExtractRow, LedgerEntry, PaymentChannel } from "@/lib/types";

function parseAmountToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/R\$\s?/i, "").replace(/\s/g, "");
  if (!cleaned) return null;

  if (cleaned.includes(",")) {
    const normalized = cleaned.replace(/\./g, "").replace(",", ".");
    const value = Number(normalized);
    return Number.isFinite(value) ? Math.round(value * 100) : null;
  }

  const value = Number(cleaned);
  if (!Number.isFinite(value)) return null;
  if (cleaned.includes(".")) return Math.round(value * 100);
  return Math.round(value * 100);
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if ((ch === "," || ch === ";") && !inQuotes) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function headerIndex(headers: string[], aliases: string[]): number {
  const normalized = headers.map((h) =>
    h.toLowerCase().normalize("NFD").replace(/\p{M}/gu, ""),
  );
  for (const alias of aliases) {
    const idx = normalized.findIndex((h) => h === alias || h.includes(alias));
    if (idx >= 0) return idx;
  }
  return -1;
}

export function mapSourceToChannel(source: string | null): PaymentChannel | null {
  if (!source) return null;
  const s = source.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

  if (s.includes("pix_conta") || s.includes("bkl") || (s.includes("pix") && s.includes("conta"))) {
    return "pix_conta";
  }
  if (
    s.includes("pix_rede") ||
    (s.includes("pix") && (s.includes("rede") || s.includes("maquina"))) ||
    s === "pix"
  ) {
    return "pix_rede";
  }
  if (s.includes("pix") || s.includes("chave")) {
    return "pix_conta";
  }
  if (
    s.includes("credito") ||
    s.includes("debito") ||
    s.includes("cartao") ||
    s.includes("card") ||
    s.includes("credit") ||
    s.includes("debit")
  ) {
    return "card_machine";
  }
  return null;
}

/**
 * CSV diário das 3 fontes (PIX conta, PIX Rede, crédito/débito).
 * Aceita cabeçalhos do nosso modelo e aliases comuns de export Rede/adquirente.
 */
export function parseExtractCsv(csvText: string): ExtractRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]!);
  const dateIdx = headerIndex(headers, [
    "data",
    "date",
    "dt",
    "data da venda",
    "data venda",
    "sale date",
  ]);
  const amountIdx = headerIndex(headers, [
    "valor",
    "amount",
    "value",
    "vl",
    "valor bruto",
    "valor da venda",
    "gross",
  ]);
  const nsuIdx = headerIndex(headers, [
    "nsu",
    "autorizacao",
    "authorization",
    "endtoend",
    "host nsu",
    "nsu host",
  ]);
  const refIdx = headerIndex(headers, [
    "referencia",
    "reference",
    "external_reference",
    "ref",
    "txid",
    "tid",
    "pedido",
  ]);
  const sourceIdx = headerIndex(headers, [
    "fonte",
    "source",
    "canal",
    "tipo",
    "modalidade",
    "produto",
    "forma de pagamento",
    "payment method",
  ]);

  if (amountIdx < 0) {
    throw new Error("CSV precisa de coluna de valor (valor / amount / valor bruto)");
  }

  const rows: ExtractRow[] = [];
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    const amountCents = parseAmountToCents(cells[amountIdx] ?? "");
    if (amountCents == null || amountCents === 0) continue;

    rows.push({
      date: dateIdx >= 0 ? cells[dateIdx] || null : null,
      amountCents,
      nsu: nsuIdx >= 0 ? cells[nsuIdx] || null : null,
      externalReference: refIdx >= 0 ? cells[refIdx] || null : null,
      source: sourceIdx >= 0 ? cells[sourceIdx] || null : null,
      raw: line,
    });
  }

  return rows;
}

function findPaidCandidate(row: ExtractRow, pool: LedgerEntry[]): LedgerEntry | undefined {
  const preferredChannel = mapSourceToChannel(row.source);

  if (row.externalReference) {
    const byRef = findLedgerByExternalReference(row.externalReference);
    if (byRef) return byRef;
  }

  if (row.nsu) {
    const byNsu = pool.find((e) => e.nsu && e.nsu === row.nsu);
    if (byNsu) return byNsu;
  }

  const channelPool = preferredChannel
    ? pool.filter((e) => e.channel === preferredChannel)
    : pool;

  const paidRestante = channelPool.find(
    (e) =>
      e.kind === "restante" &&
      e.status === "paid" &&
      !e.reconciledAt &&
      e.amountCents === row.amountCents,
  );
  if (paidRestante) return paidRestante;

  return channelPool.find(
    (e) => e.status === "paid" && !e.reconciledAt && e.amountCents === row.amountCents,
  );
}

function findPendingRestanteCandidate(
  row: ExtractRow,
  pendingPool: LedgerEntry[],
): LedgerEntry | undefined {
  const preferredChannel = mapSourceToChannel(row.source);
  const sameAmount = pendingPool.filter((e) => e.amountCents === row.amountCents);
  if (sameAmount.length === 0) return undefined;

  if (preferredChannel) {
    const channelMatch = sameAmount.filter(
      (e) => e.channel === preferredChannel || e.channel === "card_machine",
    );
    if (channelMatch.length === 1) return channelMatch[0];
    if (channelMatch.length > 1) return undefined;
  }

  return sameAmount.length === 1 ? sameAmount[0] : undefined;
}

export type ReconcileExtractOptions = {
  /** Se true, baixa restante pendente com valor único correspondente. */
  settlePendingRestante?: boolean;
};

/**
 * Concilia linhas de extrato (CSV ou API Rede) com o Caixa.
 */
export async function reconcileExtractRows(
  rows: ExtractRow[],
  options: ReconcileExtractOptions = {},
): Promise<{
  ok: boolean;
  results: ExtractMatchResult[];
  matched: number;
  settled: number;
  unmatched: number;
  error?: string;
}> {
  if (rows.length === 0) {
    return {
      ok: false,
      results: [],
      matched: 0,
      settled: 0,
      unmatched: 0,
      error: "Nenhuma linha útil no extrato",
    };
  }

  const pool = listLedgerEntries();
  const used = new Set<string>();
  const results: ExtractMatchResult[] = [];
  let matched = 0;
  let settled = 0;
  let unmatched = 0;

  for (const row of rows) {
    const available = pool.filter((e) => !used.has(e.id));
    const paidCandidate = findPaidCandidate(row, available);

    if (paidCandidate) {
      if (paidCandidate.reconciledAt) {
        used.add(paidCandidate.id);
        results.push({
          row,
          status: "already_reconciled",
          ledgerEntryId: paidCandidate.id,
          message: "Já conciliado anteriormente",
        });
        continue;
      }

      await markLedgerReconciled(paidCandidate.id);
      used.add(paidCandidate.id);
      matched += 1;
      results.push({
        row,
        status: "matched",
        ledgerEntryId: paidCandidate.id,
        message: `Conciliado com ${paidCandidate.externalReference}`,
      });
      continue;
    }

    if (options.settlePendingRestante) {
      const pendingAvailable = listPendingRestante().filter((e) => !used.has(e.id));
      const pending = findPendingRestanteCandidate(row, pendingAvailable);
      if (pending) {
        const channel = mapSourceToChannel(row.source) ?? "card_machine";
        const settledResult = await settleRestanteManually({
          reservationId: pending.reservationId,
          amountCents: row.amountCents,
          nsu: row.nsu || undefined,
          channel: channel === "pix_conta" ? "pix_rede" : channel,
        });

        if (settledResult.ok && settledResult.entry) {
          await markLedgerReconciled(settledResult.entry.id);
          used.add(settledResult.entry.id);
          settled += 1;
          matched += 1;
          results.push({
            row,
            status: "matched",
            ledgerEntryId: settledResult.entry.id,
            message: `Restante baixado e conciliado (${channel})`,
          });
          continue;
        }
      }
    }

    unmatched += 1;
    results.push({
      row,
      status: "unmatched",
      ledgerEntryId: null,
      message: `Sem correspondente${row.source ? ` (${row.source})` : ""}`,
    });
  }

  return { ok: true, results, matched, settled, unmatched };
}

/**
 * Concilia extrato CSV do dia (3 fontes) com o Caixa.
 */
export async function reconcileDailyExtract(csvText: string): Promise<{
  ok: boolean;
  results: ExtractMatchResult[];
  matched: number;
  settled: number;
  unmatched: number;
  error?: string;
}> {
  let rows: ExtractRow[];
  try {
    rows = parseExtractCsv(csvText);
  } catch (error) {
    return {
      ok: false,
      results: [],
      matched: 0,
      settled: 0,
      unmatched: 0,
      error: error instanceof Error ? error.message : "CSV inválido",
    };
  }

  return reconcileExtractRows(rows, { settlePendingRestante: true });
}

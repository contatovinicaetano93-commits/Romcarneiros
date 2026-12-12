import { reconcileExtractRows } from "@/lib/payments/extract";
import type { RedeSaleRow } from "@/lib/payments/rede/client";
import { fetchRedeDailySales } from "@/lib/payments/rede/client";
import type { ExtractMatchResult, ExtractRow } from "@/lib/types";

function modalityToSource(modality: string | null): string {
  const m = (modality || "").toLowerCase();
  if (m.includes("pix")) return "pix_rede";
  if (m.includes("debit") || m.includes("débito") || m.includes("debito")) return "debito";
  if (m.includes("credit") || m.includes("crédito") || m.includes("credito")) return "credito";
  return "card_machine";
}

export function redeSalesToExtractRows(sales: RedeSaleRow[]): ExtractRow[] {
  return sales.map((sale) => ({
    date: sale.date,
    amountCents: sale.amountCents,
    nsu: sale.nsu,
    externalReference: sale.tid,
    source: modalityToSource(sale.modality),
    raw: JSON.stringify(sale.raw),
  }));
}

/**
 * Puxa vendas Rede do dia e concilia com o caixa
 * (baixa pendências de restante + marca extrato).
 */
export async function syncRedeSalesForDate(dateIso: string): Promise<{
  ok: boolean;
  live: boolean;
  fetched: number;
  matched: number;
  settled: number;
  unmatched: number;
  results: ExtractMatchResult[];
  error?: string;
}> {
  const fetched = await fetchRedeDailySales(dateIso);
  if (!fetched.ok) {
    return {
      ok: false,
      live: fetched.live,
      fetched: 0,
      matched: 0,
      settled: 0,
      unmatched: 0,
      results: [],
      error: fetched.error,
    };
  }

  const rows = redeSalesToExtractRows(fetched.rows);
  const result = await reconcileExtractRows(rows, { settlePendingRestante: true });

  return {
    ok: result.ok,
    live: fetched.live,
    fetched: rows.length,
    matched: result.matched,
    settled: result.settled,
    unmatched: result.unmatched,
    results: result.results,
    error: result.error,
  };
}

/** Data de hoje em America/Sao_Paulo (YYYY-MM-DD). */
export function todayIsoSaoPaulo(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

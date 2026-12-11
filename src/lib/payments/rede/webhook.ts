import { applyItauPaymentEvent } from "@/lib/payments/reconcile";
import { getRedeTransactionByTid } from "@/lib/payments/rede/client";
import { listPendingRestante } from "@/lib/store";
import { settleRestanteManually } from "@/lib/payments/settle";
import type { LedgerEntry } from "@/lib/types";

export type RedePixWebhookBody = {
  id?: string;
  merchantId?: string;
  companyNumber?: string;
  events?: string[];
  data?: {
    txid?: string;
    txId?: string;
    id?: string;
    endToEndId?: string;
  };
  endToEndId?: string;
};

function hasPaidPixEvent(events: string[] | undefined): boolean {
  return Boolean(events?.some((e) => e.toUpperCase().includes("UPDATE_TRANSACTION_PIX")));
}

function hasRefundPixEvent(events: string[] | undefined): boolean {
  return Boolean(events?.some((e) => e.toUpperCase().includes("REFUND_PIX")));
}

/**
 * Aplica notificação e.Rede PIX (QR gerado via API).
 * Se não achar lançamento pelo reference/txid, tenta baixar restante pendente pelo valor.
 */
export async function applyRedePixWebhook(body: RedePixWebhookBody): Promise<{
  ok: boolean;
  entry?: LedgerEntry;
  error?: string;
}> {
  if (hasRefundPixEvent(body.events)) {
    const tid = body.data?.id?.trim();
    if (!tid) return { ok: false, error: "Refund PIX sem TID" };
    const result = applyItauPaymentEvent({
      status: "refunded",
      externalReference: tid,
      providerPaymentId: tid,
      channel: "pix_rede",
    });
    return result;
  }

  if (!hasPaidPixEvent(body.events)) {
    return { ok: false, error: "Evento Rede ignorado" };
  }

  const tid = body.data?.id?.trim();
  const txid = (body.data?.txid || body.data?.txId || "").trim();
  const endToEnd = body.data?.endToEndId || body.endToEndId;

  let amountCents: number | undefined;
  let reference = txid || undefined;
  let nsu: string | undefined = endToEnd || undefined;

  if (tid) {
    const details = await getRedeTransactionByTid(tid);
    if (details) {
      amountCents = details.amountCents ?? undefined;
      reference = details.reference || reference;
      nsu = details.nsu || nsu;
    }
  }

  if (reference) {
    const byRef = applyItauPaymentEvent({
      status: "paid",
      externalReference: reference,
      providerPaymentId: tid || reference,
      nsu,
      amountCents,
      channel: "pix_rede",
      paidAt: new Date().toISOString(),
    });
    if (byRef.ok) return byRef;
  }

  if (amountCents != null && amountCents > 0) {
    const pending = listPendingRestante().filter((e) => e.amountCents === amountCents);
    if (pending.length === 1) {
      const only = pending[0]!;
      const settled = settleRestanteManually({
        reservationId: only.reservationId,
        amountCents,
        nsu,
        channel: "pix_rede",
      });
      if (settled.ok) return { ok: true, entry: settled.entry };
      return { ok: false, error: settled.error };
    }
  }

  return {
    ok: false,
    error: "PIX Rede recebido sem lançamento correspondente (reference/valor)",
  };
}

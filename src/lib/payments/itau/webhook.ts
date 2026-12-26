import { NextResponse } from "next/server";
import { getItauCobStatus, isItauConfigured } from "@/lib/payments/itau/client";
import { applyItauPaymentEvent, parseItauPixWebhook } from "@/lib/payments/reconcile";
import { ensureStoreReady } from "@/lib/store";
import { assertWebhookToken } from "@/lib/webhook-auth";

/**
 * Confirma o PIX só depois de consultar a cob no Itaú.
 * O webhook nativo não traz assinatura nossa; a cob é a prova do pagamento.
 */
async function applyPaidPixFromCob(txid: string): Promise<{
  ok: boolean;
  retry: boolean;
  error?: string;
}> {
  if (!isItauConfigured()) {
    return { ok: false, retry: true, error: "Itaú não configurado" };
  }

  const cob = await getItauCobStatus(txid);
  if (!cob) {
    return { ok: false, retry: true, error: "Não foi possível consultar a cobrança" };
  }
  if (!cob.paid) {
    return { ok: false, retry: true, error: "Cobrança ainda não está paga" };
  }

  const result = await applyItauPaymentEvent({
    status: "paid",
    externalReference: txid,
    providerPaymentId: cob.endToEndId || cob.txid,
    nsu: cob.endToEndId || undefined,
    amountCents: cob.amountCents ?? undefined,
    paidAt: cob.paidAt || new Date().toISOString(),
    channel: "pix_conta",
  });

  if (!result.ok) {
    const missing = result.error?.includes("não encontrado") ?? false;
    return { ok: false, retry: !missing, error: result.error };
  }
  return { ok: true, retry: false };
}

export async function handleItauPixWebhookPost(request: Request): Promise<NextResponse> {
  await ensureStoreReady();

  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    // O Itaú pode sondar a URL no cadastro. 200 evita falhar o webhook.
    return NextResponse.json({ received: true, applied: 0 });
  }

  if ("pix" in payload) {
    console.info("[itau webhook] pix recebido", Array.isArray(payload.pix) ? payload.pix.length : 0);
    const events = parseItauPixWebhook(payload);
    if (events.length === 0) {
      return NextResponse.json({ received: true, applied: 0, warning: "pix[] vazio ou sem txid" });
    }

    const results = [];
    for (const event of events) {
      results.push(await applyPaidPixFromCob(event.externalReference));
    }

    const retry = results.some((result) => result.retry);
    const body = {
      received: true,
      applied: results.filter((result) => result.ok).length,
      failed: results.filter((result) => !result.ok).map((result) => result.error),
    };
    if (retry) {
      return NextResponse.json(body, { status: 503 });
    }
    return NextResponse.json(body);
  }

  const auth = assertWebhookToken({
    request,
    envName: "ITAU_WEBHOOK_TOKEN",
    headerNames: ["x-itau-webhook-token", "authorization"],
  });
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const normalized = payload as {
    status?: string;
    externalReference?: string;
    providerPaymentId?: string;
    nsu?: string;
    amountCents?: number;
    paidAt?: string;
  };

  if (!normalized.externalReference || !normalized.status) {
    return NextResponse.json({ error: "Payload inválido" }, { status: 400 });
  }

  const status = normalized.status;
  if (
    status !== "paid" &&
    status !== "failed" &&
    status !== "refunded" &&
    status !== "cancelled"
  ) {
    return NextResponse.json({ error: "Status inválido" }, { status: 400 });
  }

  const result = await applyItauPaymentEvent({
    status,
    externalReference: normalized.externalReference,
    providerPaymentId: normalized.providerPaymentId,
    nsu: normalized.nsu,
    amountCents: normalized.amountCents,
    paidAt: normalized.paidAt,
    channel: "pix_conta",
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 404 });
  }

  return NextResponse.json({ received: true, applied: 1 });
}

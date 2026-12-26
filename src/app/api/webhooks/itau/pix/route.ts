import { NextResponse } from "next/server";
import { applyItauPaymentEvent, parseItauPixWebhook } from "@/lib/payments/reconcile";
import { ensureStoreReady } from "@/lib/store";
import { assertWebhookToken } from "@/lib/webhook-auth";

/**
 * Webhook PIX Recebimentos Itaú (COM sufixo /pix).
 *
 * - Formato nativo `{ pix: [...] }` — aceito sem token (Itaú não envia header nosso).
 * - Formato interno normalizado — exige ITAU_WEBHOOK_TOKEN (fecha forge manual).
 */
export async function POST(request: Request) {
  await ensureStoreReady();

  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Payload inválido" }, { status: 400 });
  }

  // Formato nativo Itaú
  if ("pix" in payload) {
    console.info("[itau webhook] pix recebido", Array.isArray(payload.pix) ? payload.pix.length : 0);
    const events = parseItauPixWebhook(payload);
    if (events.length === 0) {
      return NextResponse.json({ received: true, applied: 0, warning: "pix[] vazio ou sem txid" });
    }

    const results = [];
    for (const event of events) {
      results.push(await applyItauPaymentEvent(event));
    }
    return NextResponse.json({
      received: true,
      applied: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).map((f) => f.error),
      entries: results.map((r) => r.entry).filter(Boolean),
    });
  }

  // Formato interno — só com token (evita confirmar/cancelar reserva à mão sem auth).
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

  return NextResponse.json({ received: true, entry: result.entry });
}

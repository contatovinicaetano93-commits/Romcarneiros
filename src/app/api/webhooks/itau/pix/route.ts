import { NextResponse } from "next/server";
import { applyItauPaymentEvent, parseItauPixWebhook } from "@/lib/payments/reconcile";
import { ensureStoreReady } from "@/lib/store";

/**
 * Webhook PIX Recebimentos Itaú (COM sufixo /pix).
 *
 * Payload esperado:
 * {
 *   "pix": [{
 *     "endToEndId": "...",
 *     "txid": "...",
 *     "valor": "100.00",
 *     "horario": "2020-09-10T13:03:33.902Z",
 *     "infoPagador": "..."
 *   }]
 * }
 */
export async function POST(request: Request) {
  await ensureStoreReady();

  const token = process.env.ITAU_WEBHOOK_TOKEN;
  if (token) {
    const header =
      request.headers.get("x-itau-webhook-token") ||
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (header !== token) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
  }

  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Payload inválido" }, { status: 400 });
  }

  // Formato nativo Itaú
  if ("pix" in payload) {
    const events = parseItauPixWebhook(payload);
    if (events.length === 0) {
      return NextResponse.json({ received: true, applied: 0, warning: "pix[] vazio ou sem txid" });
    }

    const results = [];
    for (const event of events) {
      results.push(await applyItauPaymentEvent(event));
    }
    const failed = results.filter((r) => !r.ok);
    return NextResponse.json({
      received: true,
      applied: results.filter((r) => r.ok).length,
      failed: failed.map((f) => f.error),
      entries: results.map((r) => r.entry).filter(Boolean),
    });
  }

  // Formato interno normalizado (testes / conciliação)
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

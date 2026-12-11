import { NextResponse } from "next/server";
import { applyRedePixWebhook } from "@/lib/payments/rede/webhook";
import { ensureStoreReady } from "@/lib/store";

/**
 * Webhook e.Rede PIX (PV.UPDATE_TRANSACTION_PIX / PV.REFUND_PIX).
 * Cadastre a URL no atendimento Rede (por CNPJ):
 * https://rom-carneiros.vercel.app/api/webhooks/rede
 */
export async function POST(request: Request) {
  await ensureStoreReady();

  const token = process.env.REDE_WEBHOOK_TOKEN;
  if (token) {
    const header =
      request.headers.get("authorization") ||
      request.headers.get("x-rede-webhook-token") ||
      "";
    const normalized = header.replace(/^Bearer\s+/i, "").trim();
    if (normalized !== token) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
  }

  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Payload inválido" }, { status: 400 });
  }

  const result = await applyRedePixWebhook(payload);
  if (!result.ok) {
    // 200 evita retries agressivos em eventos que só registramos
    return NextResponse.json({
      received: true,
      applied: false,
      error: result.error,
    });
  }

  return NextResponse.json({ received: true, applied: true, entry: result.entry });
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    webhook: "/api/webhooks/rede",
    events: ["PV.UPDATE_TRANSACTION_PIX", "PV.REFUND_PIX"],
  });
}

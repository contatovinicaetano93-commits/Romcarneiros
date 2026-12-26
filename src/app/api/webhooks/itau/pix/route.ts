import { NextResponse } from "next/server";
import { handleItauPixWebhookPost } from "@/lib/payments/itau/webhook";

/**
 * Webhook PIX Recebimentos Itaú (COM sufixo /pix).
 *
 * - Formato nativo `{ pix: [...] }` — aceito sem token (Itaú não envia header nosso).
 *   A confirmação só ocorre se a cob no Itaú estiver CONCLUIDA.
 * - Formato interno normalizado — exige ITAU_WEBHOOK_TOKEN (fecha forge manual).
 */
export async function GET() {
  return NextResponse.json({ ok: true, service: "rom-carneiros-itau-pix" });
}

export async function POST(request: Request) {
  return handleItauPixWebhookPost(request);
}

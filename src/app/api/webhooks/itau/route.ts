import { NextResponse } from "next/server";
import { handleItauPixWebhookPost } from "@/lib/payments/itau/webhook";

/**
 * URL cadastrada na API Itaú SEM o sufixo /pix
 * (ex.: https://www.romcarneiros.com.br/api/webhooks/itau)
 *
 * A notificação real chega em /api/webhooks/itau/pix
 * conforme orientação de Implantação Cash Itaú.
 * Se o banco postar na URL cadastrada, este POST também aplica o pagamento.
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "rom-carneiros-itau-webhook",
    notifyPath: "/api/webhooks/itau/pix",
  });
}

export async function POST(request: Request) {
  return handleItauPixWebhookPost(request);
}

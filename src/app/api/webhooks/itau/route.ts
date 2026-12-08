import { NextResponse } from "next/server";

/**
 * URL cadastrada na API Itaú SEM o sufixo /pix
 * (ex.: https://rom-carneiros.vercel.app/api/webhooks/itau)
 *
 * A notificação real chega em /api/webhooks/itau/pix
 * conforme orientação de Implantação Cash Itaú.
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "rom-carneiros-itau-webhook",
    notifyPath: "/api/webhooks/itau/pix",
  });
}

export async function POST() {
  return NextResponse.json({
    ok: true,
    hint: "Notificações PIX devem chegar em /api/webhooks/itau/pix",
  });
}

import { NextResponse } from "next/server";
import { isItauConfigured } from "@/lib/payments/itau/client";
import { isRedeConfigured } from "@/lib/payments/rede/client";

export function GET() {
  return NextResponse.json({
    ok: true,
    service: "rom-carneiros",
    sources: {
      pixContaItau: isItauConfigured(),
      pixRede: isRedeConfigured(),
      cardExtract: true,
    },
    webhooks: {
      itauRegister: "/api/webhooks/itau",
      itauPixNotify: "/api/webhooks/itau/pix",
    },
    timestamp: new Date().toISOString(),
  });
}

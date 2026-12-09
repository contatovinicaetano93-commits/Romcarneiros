import { NextResponse } from "next/server";
import { isItauConfigured } from "@/lib/payments/itau/client";
import { isRedeConfigured } from "@/lib/payments/rede/client";
import { isStoreDurable } from "@/lib/store";

export function GET() {
  return NextResponse.json({
    ok: true,
    service: "rom-carneiros",
    sources: {
      pixContaItau: isItauConfigured(),
      pixRede: isRedeConfigured(),
      cardExtract: true,
    },
    ops: {
      adminPassword: Boolean(process.env.ADMIN_PASSWORD),
      durableStore: isStoreDurable(),
      whatsappConfigured: Boolean(
        process.env.NEXT_PUBLIC_WHATSAPP &&
          process.env.NEXT_PUBLIC_WHATSAPP.replace(/\D/g, "") !== "5581999999999",
      ),
    },
    webhooks: {
      itauRegister: "/api/webhooks/itau",
      itauPixNotify: "/api/webhooks/itau/pix",
    },
    timestamp: new Date().toISOString(),
  });
}

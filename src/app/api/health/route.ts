import { NextResponse } from "next/server";
import { isResendConfigured } from "@/lib/email/resend";
import { isItauConfigured } from "@/lib/payments/itau/client";
import { hasItauMtls } from "@/lib/payments/itau/mtls";
import { isRedeConfigured, isRedeSalesConfigured } from "@/lib/payments/rede/client";
import { getDurableStoreCounts, isStoreDurable } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = await getDurableStoreCounts();

  return NextResponse.json({
    ok: true,
    service: "rom-carneiros",
    sources: {
      pixContaItau: isItauConfigured(),
      pixRede: isRedeConfigured(),
      redeSales: isRedeSalesConfigured(),
      cardExtract: true,
    },
    itau: {
      clientId: Boolean(process.env.ITAU_CLIENT_ID),
      clientSecret: Boolean(process.env.ITAU_CLIENT_SECRET),
      pixKey: Boolean(process.env.ITAU_PIX_KEY),
      mtls: hasItauMtls(),
      bklClientId: Boolean(process.env.ITAU_BKL_CLIENT_ID),
    },
    rede: {
      clientId: Boolean(process.env.REDE_CLIENT_ID),
      clientSecret: Boolean(process.env.REDE_CLIENT_SECRET),
      pv: Boolean(process.env.REDE_PV || process.env.REDE_COMPANY_NUMBER),
      salesReady: isRedeSalesConfigured(),
    },
    ops: {
      adminPassword: Boolean(process.env.ADMIN_PASSWORD),
      durableStore: isStoreDurable(),
      emailResend: isResendConfigured(),
      whatsappConfigured: Boolean(
        process.env.NEXT_PUBLIC_WHATSAPP &&
          process.env.NEXT_PUBLIC_WHATSAPP.replace(/\D/g, "") !== "5581999999999",
      ),
      store,
    },
    webhooks: {
      itauRegister: "/api/webhooks/itau",
      itauPixNotify: "/api/webhooks/itau/pix",
      redePixNotify: "/api/webhooks/rede",
      itauTokenConfigured: Boolean(process.env.ITAU_WEBHOOK_TOKEN?.trim()),
      redeTokenConfigured: Boolean(process.env.REDE_WEBHOOK_TOKEN?.trim()),
    },
    timestamp: new Date().toISOString(),
  });
}

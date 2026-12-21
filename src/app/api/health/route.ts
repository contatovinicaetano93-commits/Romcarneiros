import { NextResponse } from "next/server";
import { getBrand } from "@/lib/brand";
import { isResendConfigured } from "@/lib/email/resend";
import { isItauConfigured } from "@/lib/payments/itau/client";
import { hasItauMtls } from "@/lib/payments/itau/mtls";
import { isRedeConfigured, isRedeSalesConfigured } from "@/lib/payments/rede/client";
import { getDurableStoreCounts, isStoreDurable } from "@/lib/store";

/** Número de exemplo antigo — se ainda aparecer, WhatsApp não está configurado. */
const WHATSAPP_PLACEHOLDER = "5581999999999";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = await getDurableStoreCounts();
  const brand = getBrand();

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
        brand.whatsappE164 && brand.whatsappE164 !== WHATSAPP_PLACEHOLDER,
      ),
      store,
    },
    webhooks: {
      itauRegister: "/api/webhooks/itau",
      itauPixNotify: "/api/webhooks/itau/pix",
      redePixNotify: "/api/webhooks/rede",
      paypalNotify: "/api/webhooks/paypal",
      paypalConfigured: Boolean(
        process.env.PAYPAL_CLIENT_ID?.trim() &&
          process.env.PAYPAL_CLIENT_SECRET?.trim() &&
          process.env.PAYPAL_BRL_PER_USD?.trim() &&
          process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID?.trim(),
      ),
      paypalEnv: process.env.PAYPAL_ENV?.trim() === "live" ? "live" : "sandbox",
      paypalWebhookConfigured: Boolean(process.env.PAYPAL_WEBHOOK_ID?.trim()),
      itauTokenConfigured: Boolean(process.env.ITAU_WEBHOOK_TOKEN?.trim()),
      redeTokenConfigured: Boolean(process.env.REDE_WEBHOOK_TOKEN?.trim()),
    },
    timestamp: new Date().toISOString(),
  });
}

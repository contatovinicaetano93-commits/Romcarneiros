import { NextResponse } from "next/server";
import { retryFailedReservationEmails } from "@/lib/email/retry-notifications";
import { ensureItauWebhookRegistered } from "@/lib/payments/itau/client";
import {
  expireUnpaidDeposits,
  reconcileItauDeposits,
} from "@/lib/payments/expire-deposit";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Cron: cancela sinais não pagos e dispara e-mail de pagamento não realizado.
 * Auth: Authorization Bearer CRON_SECRET (ou x-cron-secret).
 */
export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected && process.env.VERCEL) {
    return NextResponse.json({ error: "Cron sem segredo configurado" }, { status: 503 });
  }
  if (expected) {
    const header =
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
      request.headers.get("x-cron-secret")?.trim() ||
      "";
    if (header !== expected) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
  }

  await ensureStoreReady();
  const webhook = await ensureItauWebhookRegistered();
  console.info("[itau webhook ensure]", webhook.ok, webhook.error || webhook.currentUrl || webhook.webhookUrl);
  const recovered = await reconcileItauDeposits({ includeCancelled: true });
  const result = await expireUnpaidDeposits({ repairCancelled: true });
  const confirmed = [...new Set([...recovered.confirmed, ...result.confirmed])];
  const retriedEmails = await retryFailedReservationEmails();

  return NextResponse.json(
    {
      ok: true,
      expiredCount: result.expired.length,
      expired: result.expired,
      confirmedCount: confirmed.length,
      confirmed,
      retriedEmails,
      webhook,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

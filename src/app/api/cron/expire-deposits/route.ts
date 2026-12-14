import { NextResponse } from "next/server";
import { expireUnpaidDeposits } from "@/lib/payments/expire-deposit";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Cron: cancela sinais não pagos e dispara e-mail de pagamento não realizado.
 * Auth: Authorization Bearer CRON_SECRET (ou x-cron-secret).
 */
export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET?.trim();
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
  const result = await expireUnpaidDeposits();

  return NextResponse.json(
    {
      ok: true,
      expiredCount: result.expired.length,
      expired: result.expired,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

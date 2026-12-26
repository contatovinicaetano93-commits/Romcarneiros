import { NextResponse } from "next/server";
import { remindTomorrowReservations } from "@/lib/payments/remind-tomorrow";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Cron diário: lembrete por e-mail das reservas de amanhã (America/Sao_Paulo).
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
  const result = await remindTomorrowReservations();

  return NextResponse.json(
    { ok: true, ...result },
    { headers: { "Cache-Control": "no-store" } },
  );
}

import { NextResponse } from "next/server";
import { releasePendingPayPalHold } from "@/lib/paypal/booking";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    reservationId?: string;
    customerEmail?: string;
  } | null;
  const reservationId = body?.reservationId?.trim() ?? "";
  const customerEmail = body?.customerEmail?.trim() ?? "";
  if (!reservationId || !customerEmail) {
    return NextResponse.json({ error: "Reserva ausente." }, { status: 400 });
  }

  await releasePendingPayPalHold(reservationId, customerEmail);
  return NextResponse.json({ ok: true });
}

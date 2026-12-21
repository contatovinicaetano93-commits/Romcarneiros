import { NextResponse } from "next/server";
import { capturePayPalOrder } from "@/lib/paypal/client";
import { findInternationalPaymentByOrderId } from "@/lib/paypal/international-payments";
import { markInternationalPaymentPaid } from "@/lib/paypal/settle";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await ensureStoreReady();
  const body = (await request.json().catch(() => null)) as { orderId?: string } | null;
  const orderId = body?.orderId?.trim() ?? "";
  if (!orderId) {
    return NextResponse.json({ error: "Pedido PayPal ausente." }, { status: 400 });
  }

  const existing = await findInternationalPaymentByOrderId(orderId);
  if (!existing) {
    return NextResponse.json({ error: "Pedido internacional não encontrado." }, { status: 404 });
  }
  if (existing.status === "PAID") {
    return NextResponse.json({
      ok: true,
      alreadyPaid: true,
      reservationId: existing.bookingId,
      amountUsd: existing.amountUsd,
      status: existing.status,
    });
  }

  try {
    const capture = await capturePayPalOrder(orderId);
    const settled = await markInternationalPaymentPaid({ orderId, capture });
    if (!settled.ok) {
      return NextResponse.json({ error: settled.error }, { status: 409 });
    }
    return NextResponse.json({
      ok: true,
      alreadyPaid: settled.alreadyPaid,
      reservationId: settled.payment.bookingId,
      amountUsd: settled.payment.amountUsd,
      status: settled.payment.status,
    });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível confirmar o PayPal. Se o valor foi cobrado, aguarde o recibo." },
      { status: 502 },
    );
  }
}

import { NextResponse } from "next/server";
import { expireUnpaidDeposits } from "@/lib/payments/expire-deposit";
import { capturePayPalOrder } from "@/lib/paypal/client";
import { findInternationalPaymentByOrderId } from "@/lib/paypal/international-payments";
import {
  markInternationalPaymentPaid,
  repairPaidInternationalPayment,
} from "@/lib/paypal/settle";
import { assertSlotAvailable } from "@/lib/scheduling";
import { ensureStoreReady, getReservation, listReservations } from "@/lib/store";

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
  if (existing.status === "REFUNDED") {
    return NextResponse.json({ error: "Este pagamento PayPal foi estornado." }, { status: 409 });
  }
  if (existing.status === "PAID") {
    const repaired = await repairPaidInternationalPayment(orderId);
    if (!repaired.ok) {
      return NextResponse.json({ error: repaired.error }, { status: 409 });
    }
    return NextResponse.json({
      ok: true,
      alreadyPaid: true,
      reservationId: repaired.payment.bookingId,
      amountUsd: repaired.payment.amountUsd,
      status: repaired.payment.status,
    });
  }

  await expireUnpaidDeposits();
  const reservation = existing.bookingId ? getReservation(existing.bookingId) : undefined;
  if (
    reservation &&
    (reservation.status === "cancelled" || reservation.status === "no_show")
  ) {
    const slot = assertSlotAvailable({
      date: reservation.date,
      startTime: reservation.startTime,
      serviceIds: reservation.serviceIds,
      reservations: listReservations(),
      excludeReservationId: reservation.id,
      drawKey: reservation.id,
    });
    if (!slot.ok) {
      return NextResponse.json(
        { error: "O horário não está mais disponível. O PayPal não foi cobrado." },
        { status: 409 },
      );
    }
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

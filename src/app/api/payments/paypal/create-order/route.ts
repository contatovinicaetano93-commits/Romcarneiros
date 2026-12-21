import { NextResponse } from "next/server";
import { createInternationalPayPalOrder } from "@/lib/paypal/booking";
import type { InternationalPaymentType } from "@/lib/paypal/money";

export const dynamic = "force-dynamic";

function parsePaymentType(raw: unknown): InternationalPaymentType | null {
  if (raw === "DEPOSIT" || raw === "FULL_SERVICE") return raw;
  return null;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ error: "Pedido inválido" }, { status: 400 });
  }

  const paymentType = parsePaymentType(body.paymentType);
  const serviceIds = Array.isArray(body.serviceIds)
    ? body.serviceIds.map((id) => String(id))
    : [];
  if (!paymentType) {
    return NextResponse.json({ error: "Escolha sinal ou valor integral." }, { status: 400 });
  }

  const professionalByService =
    body.professionalByService && typeof body.professionalByService === "object"
      ? (body.professionalByService as Record<string, string>)
      : undefined;

  const result = await createInternationalPayPalOrder({
    customerName: String(body.customerName ?? ""),
    customerPhone: String(body.customerPhone ?? ""),
    customerEmail: String(body.customerEmail ?? ""),
    serviceIds,
    date: String(body.date ?? ""),
    startTime: String(body.startTime ?? ""),
    paymentType,
    professionalByService,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    orderId: result.orderId,
    internalOrderId: result.internalOrderId,
    amountUsd: result.amountUsd,
    reservationId: result.reservationId,
  });
}

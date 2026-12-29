import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { createEncaixeCharge, loadEncaixeCharge } from "@/lib/encaixe-payment";
import type { EncaixePaymentMode } from "@/lib/encaixe-types";
import { expireUnpaidDeposits } from "@/lib/payments/expire-deposit";
import { ensureStoreReady } from "@/lib/store";

function parsePaymentMode(value: unknown): EncaixePaymentMode | null {
  if (value === "pix_whatsapp" || value === "rede_machine" || value === "pay_later") {
    return value;
  }
  return null;
}

export async function GET(request: Request) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  await ensureStoreReady();
  const reservationId = new URL(request.url).searchParams.get("reservationId")?.trim() ?? "";
  if (!reservationId) {
    return NextResponse.json({ error: "Reserva não informada." }, { status: 400 });
  }

  await expireUnpaidDeposits({ reservationId });
  const result = await loadEncaixeCharge(reservationId);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(result.view, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!(await hasAdminSession())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  await ensureStoreReady();

  const body = (await request.json().catch(() => null)) as {
    customerName?: string;
    customerPhone?: string;
    customerEmail?: string;
    serviceIds?: string[];
    date?: string;
    startTime?: string;
    professionalId?: string;
    paymentMode?: string;
  } | null;

  await expireUnpaidDeposits({ date: body?.date?.trim() || undefined });

  const paymentMode = parsePaymentMode(body?.paymentMode);
  if (!body || !paymentMode) {
    return NextResponse.json({ error: "Escolha como a cliente vai pagar o sinal." }, { status: 400 });
  }

  const result = await createEncaixeCharge({
    customerName: body.customerName ?? "",
    customerPhone: body.customerPhone ?? "",
    customerEmail: body.customerEmail,
    serviceIds: Array.isArray(body.serviceIds) ? body.serviceIds : [],
    date: body.date ?? "",
    startTime: body.startTime ?? "",
    professionalId: body.professionalId ?? "",
    paymentMode,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(result.view, { status: 201, headers: { "Cache-Control": "no-store" } });
}

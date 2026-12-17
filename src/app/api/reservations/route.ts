import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { assertBookableServiceIds } from "@/lib/catalog";
import { isOperationOpenDate } from "@/lib/constants";
import { isValidEmail } from "@/lib/email/resend";
import { createCharge, depositExternalReference } from "@/lib/payments";
import { expireUnpaidDeposits } from "@/lib/payments/expire-deposit";
import { depositFromTotalCents, sumServicesTotalCents } from "@/lib/pricing";
import { assertSlotAvailable } from "@/lib/scheduling";
import {
  addLedgerEntry,
  addReservation,
  ensureStoreReady,
  listReservations,
} from "@/lib/store";
import type { LedgerEntry, Reservation } from "@/lib/types";

export async function GET() {
  await ensureStoreReady();

  if (!(await hasAdminSession())) {
    return NextResponse.json(
      { error: "Não autorizado" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { reservations: listReservations() },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  await ensureStoreReady();
  await expireUnpaidDeposits();

  const body = (await request.json()) as Partial<Reservation> & {
    customerName?: string;
    customerPhone?: string;
    serviceIds?: string[];
    date?: string;
    startTime?: string;
    totalCents?: number | null;
  };

  if (!body.customerName || !body.customerPhone || !body.serviceIds?.length || !body.date) {
    return NextResponse.json({ error: "Dados incompletos" }, { status: 400 });
  }

  const customerEmail = body.customerEmail?.trim();
  if (!customerEmail || !isValidEmail(customerEmail)) {
    return NextResponse.json(
      { error: "Informe um e-mail válido para a confirmação da reserva." },
      { status: 400 },
    );
  }

  if (!isOperationOpenDate(body.date)) {
    return NextResponse.json(
      { error: "Data fora dos dias de atendimento (26/12–31/12 e 02/01)." },
      { status: 400 },
    );
  }

  const bookable = assertBookableServiceIds(body.serviceIds);
  if (!bookable.ok) {
    return NextResponse.json({ error: bookable.error }, { status: 400 });
  }

  const startTime = body.startTime?.trim() || "10:00";
  const reservationId = `res_${Date.now()}`;
  const slotCheck = assertSlotAvailable({
    date: body.date,
    startTime,
    serviceIds: body.serviceIds,
    reservations: listReservations(),
    drawKey: reservationId,
  });
  if (!slotCheck.ok) {
    return NextResponse.json({ error: slotCheck.error }, { status: 409 });
  }

  const totalCents = body.totalCents ?? sumServicesTotalCents(body.serviceIds, body.date);
  const depositCents = depositFromTotalCents(totalCents);
  const externalReference = depositExternalReference(reservationId);

  const charge = await createCharge({
    reservationId,
    kind: "sinal",
    channel: "pix_conta",
    amountCents: depositCents,
    customerName: body.customerName,
    customerPhone: body.customerPhone,
    externalReference,
  });

  const reservation: Reservation = {
    id: reservationId,
    customerName: body.customerName,
    customerPhone: body.customerPhone,
    customerEmail,
    serviceIds: body.serviceIds,
    date: body.date,
    startTime,
    status: "pending_deposit",
    depositCents,
    totalCents,
    depositExternalReference: externalReference,
    assignments: slotCheck.assignments,
    notes: body.notes,
    createdAt: new Date().toISOString(),
  };

  // Relê o banco e revalida (corrida entre dois clientes / isolates).
  await ensureStoreReady();
  const slotRecheck = assertSlotAvailable({
    date: body.date,
    startTime,
    serviceIds: body.serviceIds,
    reservations: listReservations(),
    drawKey: reservationId,
  });
  if (!slotRecheck.ok) {
    return NextResponse.json({ error: slotRecheck.error }, { status: 409 });
  }

  reservation.assignments = slotRecheck.assignments;
  await addReservation(reservation);

  const ledgerEntry: LedgerEntry = {
    id: `led_${Date.now()}`,
    reservationId,
    kind: "sinal",
    channel: "pix_conta",
    status: "pending",
    amountCents: depositCents,
    externalReference,
    providerPaymentId: charge.providerPaymentId,
    nsu: null,
    paidAt: null,
    reconciledAt: null,
    createdAt: new Date().toISOString(),
  };
  await addLedgerEntry(ledgerEntry);

  return NextResponse.json(
    {
      reservation,
      deposit: {
        reservationId,
        externalReference,
        providerPaymentId: charge.providerPaymentId,
        paymentUrl: charge.paymentUrl,
        amountCents: depositCents,
        live: charge.live,
        channel: "pix_conta",
      },
    },
    { status: 201 },
  );
}

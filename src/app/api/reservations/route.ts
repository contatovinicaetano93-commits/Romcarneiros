import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import {
  pixExpirationSecondsForNewSiteCharge,
  pixExpiresAtMs,
  holdExpiresAtMs,
} from "@/lib/booking-hold";
import {
  bookingTokenFromRequest,
  hashBookingToken,
  normalizeBookingToken,
} from "@/lib/booking-token";
import { assertBookableServiceIds } from "@/lib/catalog";
import { isOperationOpenDate } from "@/lib/constants";
import { findDuplicateWarning } from "@/lib/duplicate-warning";
import { isValidEmail } from "@/lib/email/resend";
import { withBookingDateLock } from "@/lib/booking-lock";
import { newLedgerId, newReservationId } from "@/lib/ids";
import {
  ownOverlappingHoldIds,
  ownUnpaidSiteHoldIds,
  REPLACE_HOLD_MESSAGE,
} from "@/lib/own-pending-hold";
import { createCharge, depositExternalReference } from "@/lib/payments";
import { expireUnpaidDeposits } from "@/lib/payments/expire-deposit";
import { preferenceRecordFromChoice } from "@/lib/preference-label";
import {
  depositFromTotalCents,
  snapshotServicePricesCents,
  sumServicesTotalCents,
} from "@/lib/pricing";
import { cancelProvedUnpaidHolds, proveOwnUnpaidHolds } from "@/lib/replace-own-holds";
import { assertCustomerAvailable } from "@/lib/customer-schedule";
import {
  assertProfessionalPreferences,
  assertSlotAvailable,
  slotAssignmentDrawKey,
} from "@/lib/scheduling";
import {
  addLedgerEntry,
  addReservation,
  cancelPendingReservation,
  ensureStoreReady,
  listReservations,
  updateLedgerStatus,
  updateReservation,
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

  const body = (await request.json()) as Partial<Reservation> & {
    customerName?: string;
    customerPhone?: string;
    serviceIds?: string[];
    date?: string;
    startTime?: string;
    totalCents?: number | null;
    /** Preferência da cliente: serviceId → professionalId. */
    professionalByService?: Record<string, string>;
    bookingToken?: string;
    confirmDuplicate?: boolean;
    confirmReplace?: boolean;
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

  await expireUnpaidDeposits({ date: body.date });

  const bookable = assertBookableServiceIds(body.serviceIds);
  if (!bookable.ok) {
    return NextResponse.json({ error: bookable.error }, { status: 400 });
  }

  const prefs = assertProfessionalPreferences(body.serviceIds, body.professionalByService);
  if (!prefs.ok) {
    return NextResponse.json({ error: prefs.error }, { status: 400 });
  }

  const startTime = body.startTime?.trim() || "10:00";
  const reservationId = newReservationId();
  const bookingToken =
    bookingTokenFromRequest(request) ?? normalizeBookingToken(body.bookingToken);
  const ownHoldIds = ownUnpaidSiteHoldIds(listReservations(), bookingToken, body.customerPhone);
  const overlappingHoldIds = ownOverlappingHoldIds({
    reservations: listReservations(),
    token: bookingToken,
    phone: body.customerPhone,
    date: body.date,
    startTime,
    serviceIds: body.serviceIds,
  });

  const slotCheck = assertSlotAvailable({
    date: body.date,
    startTime,
    serviceIds: body.serviceIds,
    reservations: listReservations(),
    drawKey: slotAssignmentDrawKey(body.date, startTime, body.serviceIds),
    preferredByService: prefs.preferredByService,
    excludeReservationIds: ownHoldIds,
  });
  if (!slotCheck.ok) {
    return NextResponse.json({ error: slotCheck.error }, { status: 409 });
  }
  const customerCheck = assertCustomerAvailable({
    name: body.customerName,
    phone: body.customerPhone,
    date: body.date,
    startTime,
    serviceIds: body.serviceIds,
    reservations: listReservations(),
    excludeReservationIds: overlappingHoldIds,
  });
  if (!customerCheck.ok) {
    return NextResponse.json({ error: customerCheck.error }, { status: 409 });
  }

  if (overlappingHoldIds.length > 0 && !body.confirmReplace) {
    return NextResponse.json(
      {
        needsConfirm: true,
        confirmReplace: true,
        message: REPLACE_HOLD_MESSAGE,
      },
      { status: 409 },
    );
  }

  if (!body.confirmDuplicate) {
    const duplicate = findDuplicateWarning({
      name: body.customerName,
      phone: body.customerPhone,
      date: body.date,
      startTime,
      serviceIds: body.serviceIds,
      reservations: listReservations(),
      ownReservationIds: ownHoldIds,
      audience: "public",
    });
    if (duplicate) {
      return NextResponse.json(duplicate, { status: 409 });
    }
  }

  // Nunca confiar em totalCents do cliente — só catálogo + overrides do admin.
  const totalCents = sumServicesTotalCents(body.serviceIds, body.date);
  if (totalCents == null || totalCents <= 0) {
    return NextResponse.json(
      { error: "Preços indisponíveis para estes serviços. Tente de novo ou fale no WhatsApp." },
      { status: 400 },
    );
  }
  const depositCents = depositFromTotalCents(totalCents);
  if (depositCents <= 0) {
    return NextResponse.json(
      { error: "Não foi possível calcular o sinal. Tente de novo." },
      { status: 400 },
    );
  }
  const externalReference = depositExternalReference(reservationId);
  const bookingDate = body.date;
  const bookingServices = body.serviceIds;
  const customerName = body.customerName;
  const customerPhone = body.customerPhone;
  const pixExpirationSeconds = pixExpirationSecondsForNewSiteCharge();
  if (!customerName || !customerPhone || !bookingServices?.length || !bookingDate) {
    return NextResponse.json({ error: "Dados incompletos" }, { status: 400 });
  }

  const overlappingToProve = body.confirmReplace
    ? ownOverlappingHoldIds({
        reservations: listReservations(),
        token: bookingToken,
        phone: customerPhone,
        date: bookingDate,
        startTime,
        serviceIds: bookingServices,
      })
    : [];
  const proved = await proveOwnUnpaidHolds(overlappingToProve);
  if (!proved.ok) {
    return NextResponse.json({ error: proved.error }, { status: 409 });
  }

  let created:
    | { ok: true; reservation: Reservation; ledgerId: string }
    | { ok: false; response: NextResponse };
  try {
    created = await withBookingDateLock(bookingDate, async () => {
      // Relê o banco e revalida (corrida entre dois clientes / isolates).
      await ensureStoreReady();

      const released = await cancelProvedUnpaidHolds(proved.unpaidIds);
      if (!released.ok) {
        return { ok: false as const, response: NextResponse.json({ error: released.error }, { status: 409 }) };
      }

      await ensureStoreReady();
      const slotRecheck = assertSlotAvailable({
        date: bookingDate,
        startTime,
        serviceIds: bookingServices,
        reservations: listReservations(),
        drawKey: slotAssignmentDrawKey(bookingDate, startTime, bookingServices),
        preferredByService: prefs.preferredByService,
        excludeReservationIds: released.releasedIds,
      });
      if (!slotRecheck.ok) {
        return { ok: false as const, response: NextResponse.json({ error: slotRecheck.error }, { status: 409 }) };
      }
      const customerRecheck = assertCustomerAvailable({
        name: customerName,
        phone: customerPhone,
        date: bookingDate,
        startTime,
        serviceIds: bookingServices,
        reservations: listReservations(),
        excludeReservationIds: released.releasedIds,
      });
      if (!customerRecheck.ok) {
        return {
          ok: false as const,
          response: NextResponse.json({ error: customerRecheck.error }, { status: 409 }),
        };
      }

      const reservation: Reservation = {
        id: reservationId,
        customerName,
        customerPhone,
        customerEmail,
        serviceIds: bookingServices,
        date: bookingDate,
        startTime,
        status: "pending_deposit",
        depositCents,
        totalCents,
        servicePricesCents: snapshotServicePricesCents(bookingServices, bookingDate),
        depositExternalReference: externalReference,
        assignments: slotRecheck.assignments,
        professionalPreferenceByService: preferenceRecordFromChoice(
          bookingServices,
          prefs.preferredByService,
        ),
        bookingTokenHash: bookingToken ? hashBookingToken(bookingToken) : undefined,
        pixExpirationSeconds,
        notes: body.notes,
        createdAt: new Date().toISOString(),
      };

      // Grava a ficha e o lançamento antes da cob: um PIX pago precisa achar o ledger.
      await addReservation(reservation);

      const ledgerEntry: LedgerEntry = {
        id: newLedgerId(),
        reservationId,
        kind: "sinal",
        channel: "pix_conta",
        status: "pending",
        amountCents: depositCents,
        externalReference,
        providerPaymentId: null,
        nsu: null,
        paidAt: null,
        reconciledAt: null,
        createdAt: new Date().toISOString(),
      };
      await addLedgerEntry(ledgerEntry);

      await ensureStoreReady();
      const slotAfterWrite = assertSlotAvailable({
        date: bookingDate,
        startTime,
        serviceIds: bookingServices,
        reservations: listReservations(),
        excludeReservationId: reservationId,
        excludeReservationIds: released.releasedIds,
        drawKey: slotAssignmentDrawKey(bookingDate, startTime, bookingServices),
        preferredByService: prefs.preferredByService,
      });
      if (!slotAfterWrite.ok) {
        await cancelPendingReservation(reservationId);
        await updateLedgerStatus(ledgerEntry.id, "cancelled");
        return {
          ok: false as const,
          response: NextResponse.json({ error: slotAfterWrite.error }, { status: 409 }),
        };
      }

      return { ok: true as const, reservation, ledgerId: ledgerEntry.id };
    });
  } catch (error) {
    if (error instanceof Error && error.message === "BOOKING_LOCK_BUSY") {
      return NextResponse.json(
        { error: "Este horário está sendo reservado agora. Tente de novo em instantes." },
        { status: 409 },
      );
    }
    throw error;
  }

  if (!created.ok) return created.response;

  // A cobrança fica fora da trava: o Itaú não pode segurar as reservas do dia.
  const charge = await createCharge({
    reservationId,
    kind: "sinal",
    channel: "pix_conta",
    amountCents: depositCents,
    customerName,
    customerPhone,
    externalReference,
    expirationSeconds: pixExpirationSeconds,
  });

  if (!charge.live || !charge.paymentUrl) {
    await cancelPendingReservation(reservationId);
    await updateLedgerStatus(created.ledgerId, "cancelled");
    return NextResponse.json(
      {
        error:
          "Não foi possível gerar o PIX agora. Tente de novo em instantes ou fale no WhatsApp.",
      },
      { status: 502 },
    );
  }

  await updateLedgerStatus(created.ledgerId, "pending", {
    providerPaymentId: charge.providerPaymentId,
  });
  const saved = await updateReservation(reservationId, {
    depositPaymentUrl: charge.paymentUrl,
  });
  const stored = saved ?? created.reservation;

  return NextResponse.json(
    {
      reservation: stored,
      deposit: {
        reservationId,
        externalReference,
        providerPaymentId: charge.providerPaymentId,
        paymentUrl: charge.paymentUrl,
        amountCents: depositCents,
        live: charge.live,
        channel: "pix_conta",
        pixExpiresAt: pixExpiresAtMs(stored)
          ? new Date(pixExpiresAtMs(stored)!).toISOString()
          : null,
        holdExpiresAt: holdExpiresAtMs(stored)
          ? new Date(holdExpiresAtMs(stored)!).toISOString()
          : null,
      },
    },
    { status: 201 },
  );
}

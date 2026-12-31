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
import {
  isOperationOpenDate,
  isPublicSoldOutDate,
  PUBLIC_SOLD_OUT_MESSAGE,
} from "@/lib/constants";
import { isValidCustomerPhone } from "@/lib/customer-phone";
import { findDuplicateWarning } from "@/lib/duplicate-warning";
import { isValidEmail } from "@/lib/email/resend";
import { withBookingDateLock } from "@/lib/booking-lock";
import { isPublicBookingSlotPast } from "@/lib/public-booking-window";
import { allowBookingAttempt, ipFromRequest } from "@/lib/rate-limit";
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
import {
  cancelProvedUnpaidHolds,
  ownHoldsStillUnpaid,
  proveOwnUnpaidHolds,
} from "@/lib/replace-own-holds";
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

  if (!(await allowBookingAttempt(ipFromRequest(request)))) {
    return NextResponse.json(
      { error: "Muitas tentativas agora. Espere alguns minutos e tente de novo." },
      { status: 429 },
    );
  }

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

  const date = typeof body.date === "string" ? body.date.trim() : "";
  if (!body.customerName || !body.customerPhone || !body.serviceIds?.length || !date) {
    return NextResponse.json({ error: "Dados incompletos" }, { status: 400 });
  }

  if (!isValidCustomerPhone(body.customerPhone)) {
    return NextResponse.json(
      { error: "Informe um telefone válido, com DDD ou código do país." },
      { status: 400 },
    );
  }

  const customerEmail = body.customerEmail?.trim();
  if (!customerEmail || !isValidEmail(customerEmail)) {
    return NextResponse.json(
      { error: "Informe um e-mail válido para a confirmação da reserva." },
      { status: 400 },
    );
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isOperationOpenDate(date)) {
    return NextResponse.json(
      { error: "Data fora dos dias de atendimento (26/12–31/12 e 02/01)." },
      { status: 400 },
    );
  }

  if (isPublicSoldOutDate(date)) {
    return NextResponse.json({ error: PUBLIC_SOLD_OUT_MESSAGE }, { status: 400 });
  }

  const startTime = body.startTime?.trim() || "";
  if (!startTime) {
    return NextResponse.json({ error: "Escolha um horário." }, { status: 400 });
  }
  if (isPublicBookingSlotPast(date, startTime)) {
    return NextResponse.json(
      { error: "Esse dia ou horário já passou. Escolha outro horário." },
      { status: 400 },
    );
  }

  await expireUnpaidDeposits({ date });

  const bookable = assertBookableServiceIds(body.serviceIds);
  if (!bookable.ok) {
    return NextResponse.json({ error: bookable.error }, { status: 400 });
  }

  const prefs = assertProfessionalPreferences(body.serviceIds, body.professionalByService);
  if (!prefs.ok) {
    return NextResponse.json({ error: prefs.error }, { status: 400 });
  }

  const reservationId = newReservationId();
  const bookingToken =
    bookingTokenFromRequest(request) ?? normalizeBookingToken(body.bookingToken);
  const ownHoldIds = ownUnpaidSiteHoldIds(listReservations(), bookingToken, body.customerPhone);
  const overlappingHoldIds = ownOverlappingHoldIds({
    reservations: listReservations(),
    token: bookingToken,
    phone: body.customerPhone,
    date,
    startTime,
    serviceIds: body.serviceIds,
  });

  const slotCheck = assertSlotAvailable({
    date,
    startTime,
    serviceIds: body.serviceIds,
    reservations: listReservations(),
    drawKey: slotAssignmentDrawKey(date, startTime, body.serviceIds),
    preferredByService: prefs.preferredByService,
    excludeReservationIds: ownHoldIds,
  });
  if (!slotCheck.ok) {
    return NextResponse.json({ error: slotCheck.error }, { status: 409 });
  }
  const customerCheck = assertCustomerAvailable({
    name: body.customerName,
    phone: body.customerPhone,
    date,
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
      date,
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
  const totalCents = sumServicesTotalCents(body.serviceIds, date);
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
  const bookingDate = date;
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

  try {
    return await withBookingDateLock(bookingDate, async () => {
      // Relê o banco e revalida (corrida entre dois clientes / isolates).
      await ensureStoreReady();

      const stillUnpaid = ownHoldsStillUnpaid(proved.unpaidIds);
      if (!stillUnpaid.ok) {
        return NextResponse.json({ error: stillUnpaid.error }, { status: 409 });
      }
      const heldAsideIds = proved.unpaidIds;

      await ensureStoreReady();
      const slotRecheck = assertSlotAvailable({
        date: bookingDate,
        startTime,
        serviceIds: bookingServices,
        reservations: listReservations(),
        drawKey: slotAssignmentDrawKey(bookingDate, startTime, bookingServices),
        preferredByService: prefs.preferredByService,
        excludeReservationIds: heldAsideIds,
      });
      if (!slotRecheck.ok) {
        return NextResponse.json({ error: slotRecheck.error }, { status: 409 });
      }
      const customerRecheck = assertCustomerAvailable({
        name: customerName,
        phone: customerPhone,
        date: bookingDate,
        startTime,
        serviceIds: bookingServices,
        reservations: listReservations(),
        excludeReservationIds: heldAsideIds,
      });
      if (!customerRecheck.ok) {
        return NextResponse.json({ error: customerRecheck.error }, { status: 409 });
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
        excludeReservationIds: heldAsideIds,
        drawKey: slotAssignmentDrawKey(bookingDate, startTime, bookingServices),
        preferredByService: prefs.preferredByService,
      });
      if (!slotAfterWrite.ok) {
        await cancelPendingReservation(reservationId);
        await updateLedgerStatus(ledgerEntry.id, "cancelled");
        return NextResponse.json({ error: slotAfterWrite.error }, { status: 409 });
      }

      // A criação do PIX continua dentro da trava, como na main.
      // Falha na cobrança cancela a ficha e o lançamento, sem deixar horário órfão.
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
        await updateLedgerStatus(ledgerEntry.id, "cancelled");
        return NextResponse.json(
          {
            error:
              "Não foi possível gerar o PIX agora. Tente de novo em instantes ou fale no WhatsApp.",
          },
          { status: 502 },
        );
      }

      await updateLedgerStatus(ledgerEntry.id, "pending", {
        providerPaymentId: charge.providerPaymentId,
      });
      const saved = await updateReservation(reservationId, {
        depositPaymentUrl: charge.paymentUrl,
      });
      const stored = saved ?? reservation;

      const released = await cancelProvedUnpaidHolds(heldAsideIds);
      if (!released.ok) {
        await cancelPendingReservation(reservationId);
        await updateLedgerStatus(ledgerEntry.id, "cancelled");
        return NextResponse.json({ error: released.error }, { status: 409 });
      }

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
}

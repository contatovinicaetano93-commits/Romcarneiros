import { withBookingDateLock } from "@/lib/booking-lock";
import { assertBookableServiceIds } from "@/lib/catalog";
import { newLedgerId, newReservationId } from "@/lib/ids";
import { isOperationOpenDate } from "@/lib/constants";
import { isValidEmail } from "@/lib/email/resend";
import { expireUnpaidDeposits } from "@/lib/payments/expire-deposit";
import { createPayPalOrder, isPayPalConfigured } from "@/lib/paypal/client";
import { saveInternationalPayment } from "@/lib/paypal/international-payments";
import {
  quoteInternationalCharge,
  type InternationalPaymentType,
} from "@/lib/paypal/money";
import { snapshotServicePricesCents } from "@/lib/pricing";
import { assertCustomerAvailable } from "@/lib/customer-schedule";
import { assertProfessionalPreferences, assertSlotAvailable } from "@/lib/scheduling";
import {
  addLedgerEntry,
  addReservation,
  ensureStoreReady,
  findLedgerByExternalReference,
  getReservation,
  listReservations,
  updateLedgerStatus,
  updateReservation,
} from "@/lib/store";
import type { Reservation } from "@/lib/types";

export type CreateInternationalBookingInput = {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  serviceIds: string[];
  date: string;
  startTime: string;
  paymentType: InternationalPaymentType;
  professionalByService?: Record<string, string>;
};

const PAYPAL_HOLD_NOTE = "Checkout internacional PayPal";

export async function createInternationalPayPalOrder(
  input: CreateInternationalBookingInput,
): Promise<
  | { ok: true; orderId: string; internalOrderId: string; amountUsd: string; reservationId: string }
  | { ok: false; status: number; error: string }
> {
  await ensureStoreReady();
  await expireUnpaidDeposits();
  await releaseAbandonedPayPalHolds(input.customerEmail);

  if (!isPayPalConfigured()) {
    return { ok: false, status: 503, error: "PayPal ainda não está configurado." };
  }

  const customerName = input.customerName.trim();
  const customerPhone = input.customerPhone.trim();
  const customerEmail = input.customerEmail.trim();
  if (!customerName || !customerPhone || !isValidEmail(customerEmail)) {
    return { ok: false, status: 400, error: "Informe nome, telefone e e-mail válidos." };
  }
  if (!isOperationOpenDate(input.date)) {
    return { ok: false, status: 400, error: "Data fora dos dias de atendimento." };
  }

  const serviceIds = [...new Set(input.serviceIds.map((id) => id.trim()).filter(Boolean))];
  const bookable = assertBookableServiceIds(serviceIds);
  if (!bookable.ok) return { ok: false, status: 400, error: bookable.error };

  const prefs = assertProfessionalPreferences(serviceIds, input.professionalByService);
  if (!prefs.ok) return { ok: false, status: 400, error: prefs.error };

  const quoted = quoteInternationalCharge({
    serviceIds,
    date: input.date,
    paymentType: input.paymentType,
  });
  if (!quoted.ok) return { ok: false, status: 400, error: quoted.error };

  const startTime = input.startTime.trim();
  const reservationId = newReservationId("usd");
  const slot = assertSlotAvailable({
    date: input.date,
    startTime,
    serviceIds,
    reservations: listReservations(),
    drawKey: reservationId,
    preferredByService: prefs.preferredByService,
  });
  if (!slot.ok) return { ok: false, status: 409, error: slot.error };
  const customerSlot = assertCustomerAvailable({
    name: customerName,
    phone: customerPhone,
    date: input.date,
    startTime,
    serviceIds,
    reservations: listReservations(),
  });
  if (!customerSlot.ok) return { ok: false, status: 409, error: customerSlot.error };

  const internalOrderId = `intl_${Date.now()}`;
  let orderId = "";
  let rawOrder: unknown = null;
  try {
    const created = await createPayPalOrder({
      internalOrderId,
      amountUsd: quoted.quote.amountUsd,
      description: `ROM Carneiros ${input.paymentType === "DEPOSIT" ? "deposit" : "full"}`,
    });
    orderId = created.orderId;
    rawOrder = created.raw;
  } catch {
    return { ok: false, status: 502, error: "Não foi possível abrir o PayPal agora." };
  }

  try {
    return await withBookingDateLock(input.date, async () => {
  await ensureStoreReady();
  const recheck = assertSlotAvailable({
    date: input.date,
    startTime,
    serviceIds,
    reservations: listReservations(),
    drawKey: reservationId,
    preferredByService: prefs.preferredByService,
  });
  if (!recheck.ok) return { ok: false, status: 409, error: recheck.error };
  const customerRecheck = assertCustomerAvailable({
    name: customerName,
    phone: customerPhone,
    date: input.date,
    startTime,
    serviceIds,
    reservations: listReservations(),
  });
  if (!customerRecheck.ok) return { ok: false, status: 409, error: customerRecheck.error };

  const externalReference = `${reservationId}_paypal`;
  const now = new Date().toISOString();
  const reservation: Reservation = {
    id: reservationId,
    customerName,
    customerPhone,
    customerEmail,
    serviceIds,
    date: input.date,
    startTime,
    status: "pending_deposit",
    depositCents: quoted.quote.chargeBrlCents,
    totalCents: quoted.quote.totalBrlCents,
    servicePricesCents: snapshotServicePricesCents(serviceIds, input.date),
    depositExternalReference: externalReference,
    assignments: recheck.assignments,
    notes: `${PAYPAL_HOLD_NOTE} USD ${quoted.quote.amountUsd}`,
    createdAt: now,
  };
  await addReservation(reservation);
  await addLedgerEntry({
    id: newLedgerId(),
    reservationId,
    kind: "sinal",
    channel: "paypal",
    status: "pending",
    amountCents: quoted.quote.chargeBrlCents,
    externalReference,
    providerPaymentId: orderId,
    nsu: null,
    paidAt: null,
    reconciledAt: null,
    createdAt: now,
  });

  await saveInternationalPayment({
    id: internalOrderId,
    bookingId: reservationId,
    customerName,
    customerEmail,
    customerPhone,
    serviceItems: serviceIds,
    paymentType: input.paymentType,
    currency: "USD",
    amountUsd: quoted.quote.amountUsd,
    amountUsdCents: quoted.quote.amountUsdCents,
    chargeBrlCents: quoted.quote.chargeBrlCents,
    totalBrlCents: quoted.quote.totalBrlCents,
    paypalOrderId: orderId,
    paypalCaptureId: null,
    payerEmail: null,
    status: "PENDING",
    rawPayload: rawOrder,
    createdAt: now,
    updatedAt: now,
  });

  return {
    ok: true,
    orderId,
    internalOrderId,
    amountUsd: quoted.quote.amountUsd,
    reservationId,
  };
    });
  } catch (error) {
    if (error instanceof Error && error.message === "BOOKING_LOCK_BUSY") {
      return { ok: false, status: 409, error: "Este horário está sendo reservado agora. Tente de novo em instantes." };
    }
    throw error;
  }
}

export async function releasePendingPayPalHold(
  reservationId: string,
  customerEmail?: string,
): Promise<boolean> {
  await ensureStoreReady();
  const reservation = getReservation(reservationId);
  if (!reservation || reservation.status !== "pending_deposit") return false;
  if (!reservation.notes?.includes(PAYPAL_HOLD_NOTE)) return false;
  if (
    customerEmail &&
    reservation.customerEmail?.trim().toLowerCase() !== customerEmail.trim().toLowerCase()
  ) {
    return false;
  }

  await updateReservation(reservation.id, { status: "cancelled" });
  if (reservation.depositExternalReference) {
    const ledger = findLedgerByExternalReference(reservation.depositExternalReference);
    if (ledger && ledger.status === "pending") {
      await updateLedgerStatus(ledger.id, "cancelled");
    }
  }
  return true;
}

async function releaseAbandonedPayPalHolds(customerEmail: string): Promise<void> {
  const email = customerEmail.trim().toLowerCase();
  if (!email) return;
  const holds = listReservations().filter(
    (reservation) =>
      reservation.status === "pending_deposit" &&
      reservation.notes?.includes(PAYPAL_HOLD_NOTE) &&
      reservation.customerEmail?.trim().toLowerCase() === email,
  );
  for (const hold of holds) {
    await releasePendingPayPalHold(hold.id, email);
  }
}
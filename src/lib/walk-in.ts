import { withBookingDateLock } from "@/lib/booking-lock";
import { assertBookableServiceIds } from "@/lib/catalog";
import { newLedgerId, newReservationId } from "@/lib/ids";
import { isOperationOpenDate } from "@/lib/constants";
import { sendReservationConfirmationEmail } from "@/lib/email/reservation-confirmation";
import { depositExternalReference } from "@/lib/payments";
import { preferenceRecordFromChoice } from "@/lib/preference-label";
import { ensureRestanteEntry } from "@/lib/payments/reconcile";
import {
  depositFromTotalCents,
  snapshotServicePricesCents,
  sumServicesTotalCents,
} from "@/lib/pricing";
import { assertCustomerAvailable } from "@/lib/customer-schedule";
import {
  assertProfessionalPreferences,
  assertSlotAvailable,
} from "@/lib/scheduling";
import {
  addLedgerEntry,
  addReservation,
  ensureStoreReady,
  listReservations,
} from "@/lib/store";
import type { LedgerEntry, PaymentChannel, Reservation } from "@/lib/types";

export type WalkInPaymentMode = "sinal" | "integral";

export type CreateWalkInInput = {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  serviceIds: string[];
  date: string;
  startTime: string;
  /**
   * sinal — cobrou 30% agora, restante depois.
   * integral — faz o serviço e paga o total depois (uma baixa).
   */
  paymentMode?: WalkInPaymentMode;
  /** Canal do sinal já cobrado (obrigatório no modo sinal). */
  channel?: PaymentChannel;
  nsu?: string;
  notes?: string;
  /** Sobrescreve o sinal (modo sinal) ou o total a cobrar (modo integral). */
  amountCentsOverride?: number;
  /** Preferência serviceId → professionalId (opcional; vazio = rodízio). */
  professionalByService?: Readonly<Record<string, string>>;
};

export type CreateWalkInResult =
  | { ok: true; reservation: Reservation; paymentMode: WalkInPaymentMode; sinal?: LedgerEntry }
  | { ok: false; error: string };

/**
 * Reserva feita fora do site (frente de caixa): cliente + serviços + horário.
 * - sinal: sinal pago agora + restante pendente
 * - integral: sem sinal; pendência única = total (paga após o atendimento)
 */
export async function createWalkInReservation(
  input: CreateWalkInInput,
): Promise<CreateWalkInResult> {
  const customerName = input.customerName.trim();
  const customerPhone = input.customerPhone.trim();
  const customerEmail = input.customerEmail?.trim() || undefined;
  const startTime = input.startTime.trim();
  const date = input.date.trim();
  const paymentMode: WalkInPaymentMode = input.paymentMode === "integral" ? "integral" : "sinal";
  const serviceIds = [...new Set(input.serviceIds.map((id) => id.trim()).filter(Boolean))];

  if (!customerName || !customerPhone) {
    return { ok: false, error: "Informe nome e WhatsApp do cliente." };
  }
  if (serviceIds.length === 0) {
    return { ok: false, error: "Selecione ao menos um serviço." };
  }
  const bookable = assertBookableServiceIds(serviceIds);
  if (!bookable.ok) {
    return { ok: false, error: bookable.error };
  }
  if (!date || !isOperationOpenDate(date)) {
    return { ok: false, error: "Data fora dos dias de atendimento." };
  }

  try {
    return await withBookingDateLock(date, () => createWalkInReservationLocked(input, date));
  } catch (error) {
    if (error instanceof Error && error.message === "BOOKING_LOCK_BUSY") {
      return { ok: false, error: "Este horário está sendo reservado agora. Tente de novo em instantes." };
    }
    throw error;
  }
}

async function createWalkInReservationLocked(
  input: CreateWalkInInput,
  date: string,
): Promise<CreateWalkInResult> {
  const serviceIds = [...new Set(input.serviceIds.map((id) => id.trim()).filter(Boolean))];
  const startTime = input.startTime.trim();
  const paymentMode: WalkInPaymentMode = input.paymentMode === "integral" ? "integral" : "sinal";
  if (!/^\d{2}:\d{2}$/.test(startTime)) {
    return { ok: false, error: "Horário inválido." };
  }

  const catalogTotal = sumServicesTotalCents(serviceIds, date);
  let totalCents = catalogTotal;
  if (input.amountCentsOverride != null && input.amountCentsOverride > 0 && paymentMode === "integral") {
    totalCents = input.amountCentsOverride;
  }

  if (paymentMode === "integral") {
    if (totalCents == null || totalCents <= 0) {
      return {
        ok: false,
        error: "Informe o valor total a cobrar (serviço sem preço no catálogo).",
      };
    }
  }

  let depositCents = 0;
  let channel: PaymentChannel = "card_machine";

  if (paymentMode === "sinal") {
    channel = input.channel ?? "card_machine";
    switch (channel) {
      case "pix_rede":
      case "card_machine":
      case "manual":
      case "pix_conta":
        break;
      case "paypal":
        return { ok: false, error: "PayPal é só no checkout internacional do site." };
      default: {
        const _exhaustive: never = channel;
        return { ok: false, error: `Canal inválido: ${String(_exhaustive)}` };
      }
    }

    depositCents =
      input.amountCentsOverride != null && input.amountCentsOverride > 0
        ? input.amountCentsOverride
        : depositFromTotalCents(catalogTotal);

    if (depositCents <= 0) {
      return {
        ok: false,
        error:
          catalogTotal == null
            ? "Serviço sem preço — informe o valor do sinal manualmente."
            : "Valor do sinal inválido.",
      };
    }
  }

  const prefs = assertProfessionalPreferences(serviceIds, input.professionalByService);
  if (!prefs.ok) {
    return { ok: false, error: prefs.error };
  }

  const reservationId = newReservationId("balcao");
  const now = new Date().toISOString();
  const modeNote =
    paymentMode === "integral"
      ? "Balcão / integral — paga após o serviço"
      : "Balcão / walk-in — sinal pago";
  const notesParts = [modeNote, input.notes?.trim()].filter(Boolean);

  await ensureStoreReady();
  const slotCheck = assertSlotAvailable({
    date,
    startTime,
    serviceIds,
    reservations: listReservations(),
    drawKey: reservationId,
    preferredByService: prefs.preferredByService,
  });
  if (!slotCheck.ok) {
    return { ok: false, error: slotCheck.error };
  }
  const customerCheck = assertCustomerAvailable({
    name: input.customerName,
    phone: input.customerPhone,
    date,
    startTime,
    serviceIds,
    reservations: listReservations(),
  });
  if (!customerCheck.ok) {
    return { ok: false, error: customerCheck.error };
  }

  const hasIntegralOverride =
    paymentMode === "integral" &&
    input.amountCentsOverride != null &&
    input.amountCentsOverride > 0;
  const servicePricesCents = hasIntegralOverride
    ? serviceIds.length === 1
      ? { [serviceIds[0]]: totalCents }
      : undefined
    : snapshotServicePricesCents(serviceIds, date);

  const customerName = input.customerName.trim();
  const customerPhone = input.customerPhone.trim();
  const customerEmail = input.customerEmail?.trim() || undefined;

  const reservation: Reservation = {
    id: reservationId,
    customerName,
    customerPhone,
    customerEmail,
    serviceIds,
    date,
    startTime,
    status: "confirmed",
    depositCents,
    totalCents,
    servicePricesCents,
    assignments: slotCheck.assignments,
    professionalPreferenceByService: preferenceRecordFromChoice(
      serviceIds,
      prefs.preferredByService,
    ),
    notes: notesParts.join(" — "),
    createdAt: now,
  };

  if (paymentMode === "sinal") {
    reservation.depositExternalReference = depositExternalReference(reservationId);
  }

  // Relê e revalida (corrida com outro isolate / reserva do site).
  await ensureStoreReady();
  const slotRecheck = assertSlotAvailable({
    date,
    startTime,
    serviceIds,
    reservations: listReservations(),
    drawKey: reservationId,
    preferredByService: prefs.preferredByService,
  });
  if (!slotRecheck.ok) {
    return { ok: false, error: slotRecheck.error };
  }
  const customerRecheck = assertCustomerAvailable({
    name: input.customerName,
    phone: input.customerPhone,
    date,
    startTime,
    serviceIds,
    reservations: listReservations(),
  });
  if (!customerRecheck.ok) {
    return { ok: false, error: customerRecheck.error };
  }
  reservation.assignments = slotRecheck.assignments;

  await addReservation(reservation);

  if (paymentMode === "sinal") {
    const sinal = await addLedgerEntry({
      id: newLedgerId(),
      reservationId,
      kind: "sinal",
      channel,
      status: "paid",
      amountCents: depositCents,
      externalReference: reservation.depositExternalReference!,
      providerPaymentId: null,
      nsu: input.nsu?.trim() || null,
      paidAt: now,
      reconciledAt: null,
      createdAt: now,
    });

    if (totalCents != null) {
      await ensureRestanteEntry(reservationId, totalCents, depositCents);
    }

    // Await: no Vercel o redirect da action congela fire-and-forget.
    await sendReservationConfirmationEmail({
      reservation,
      depositCents,
      variant: "deposit",
    });

    return { ok: true, reservation, paymentMode, sinal };
  }

  // Integral: uma pendência com o total; baixa depois do atendimento.
  await ensureRestanteEntry(reservationId, totalCents!, 0);

  await sendReservationConfirmationEmail({
    reservation,
    depositCents: 0,
    variant: "pay_on_day",
  });

  return { ok: true, reservation, paymentMode };
}

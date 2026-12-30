import { revalidatePath } from "next/cache";
import { withBookingDateLock } from "@/lib/booking-lock";
import { newLedgerId, newReservationId } from "@/lib/ids";
import { assertCustomerAvailable } from "@/lib/customer-schedule";
import { assertBookableServiceIds, getServiceById } from "@/lib/catalog";
import { isOperationOpenDate } from "@/lib/constants";
import { isValidEmail } from "@/lib/email/resend";
import { sendReservationConfirmationEmail } from "@/lib/email/reservation-confirmation";
import { createCharge, depositExternalReference } from "@/lib/payments";
import { ensureRestanteEntry } from "@/lib/payments/reconcile";
import { depositFromTotalCents, sumServicesTotalCents } from "@/lib/pricing";
import {
  assertProfessionalPreferences,
  assertSlotAvailable,
} from "@/lib/scheduling";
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
import type {
  EncaixeChargeView,
  EncaixePaymentMode,
} from "@/lib/encaixe-types";
import type { PaymentChannel, Reservation } from "@/lib/types";
import { STAFF_PIX_EXPIRATION_SECONDS } from "@/lib/booking-hold";
import { preferenceRecordFromChoice } from "@/lib/preference-label";
import { createWalkInReservation } from "@/lib/walk-in";

export type { EncaixeChargeView, EncaixePaymentMode };

export type CreateEncaixeInput = {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  serviceIds: string[];
  date: string;
  startTime: string;
  professionalId: string;
  paymentMode: EncaixePaymentMode;
};

export type CreateEncaixeResult =
  | { ok: true; view: EncaixeChargeView; reservation: Reservation }
  | { ok: false; error: string; status: number };

function serviceLabelFor(serviceIds: string[]): string {
  return serviceIds.map((id) => getServiceById(id)?.name ?? id).join(", ") || "Serviço";
}

function revalidateOps() {
  revalidatePath("/admin/agenda");
  revalidatePath("/admin/reservas");
  revalidatePath("/admin/caixa");
  revalidatePath("/admin/clientes");
  revalidatePath("/admin/insights");
}

function viewFromReservation(
  reservation: Reservation,
  mode: EncaixeChargeView["mode"],
  paymentUrl: string | null,
): EncaixeChargeView {
  return {
    reservationId: reservation.id,
    customerName: reservation.customerName,
    customerPhone: reservation.customerPhone,
    date: reservation.date,
    startTime: reservation.startTime,
    serviceLabel: serviceLabelFor(reservation.serviceIds),
    amountCents: reservation.depositCents,
    mode,
    paymentUrl,
    confirmed: reservation.status === "confirmed" || reservation.status === "completed",
  };
}

async function prepareHold(input: CreateEncaixeInput): Promise<
  | {
      ok: true;
      customerName: string;
      customerPhone: string;
      customerEmail?: string;
      serviceIds: string[];
      date: string;
      startTime: string;
      preferredByService: Record<string, string>;
      totalCents: number;
      depositCents: number;
      reservationId: string;
    }
  | { ok: false; error: string; status: number }
> {
  const customerName = input.customerName.trim();
  const customerPhone = input.customerPhone.trim();
  const customerEmail = input.customerEmail?.trim() || undefined;
  const date = input.date.trim();
  const startTime = input.startTime.trim();
  const professionalId = input.professionalId.trim();
  const serviceIds = [...new Set(input.serviceIds.map((id) => id.trim()).filter(Boolean))];

  if (!customerName || !customerPhone) {
    return { ok: false, error: "Informe nome e WhatsApp da cliente.", status: 400 };
  }
  if (customerPhone.replace(/\D/g, "").length < 10) {
    return { ok: false, error: "WhatsApp incompleto. Coloque DDD e o número.", status: 400 };
  }
  if (customerEmail && !isValidEmail(customerEmail)) {
    return { ok: false, error: "E-mail inválido. Corrija ou deixe em branco.", status: 400 };
  }
  if (serviceIds.length === 0) {
    return { ok: false, error: "Escolha o serviço.", status: 400 };
  }
  const bookable = assertBookableServiceIds(serviceIds);
  if (!bookable.ok) return { ok: false, error: bookable.error, status: 400 };
  if (!date || !isOperationOpenDate(date)) {
    return { ok: false, error: "Data fora dos dias de atendimento.", status: 400 };
  }
  if (!/^\d{2}:\d{2}$/.test(startTime)) {
    return { ok: false, error: "Horário inválido.", status: 400 };
  }
  if (!professionalId) {
    return { ok: false, error: "Escolha a profissional.", status: 400 };
  }

  const preferredByService = Object.fromEntries(serviceIds.map((id) => [id, professionalId]));
  const prefs = assertProfessionalPreferences(serviceIds, preferredByService);
  if (!prefs.ok) return { ok: false, error: prefs.error, status: 400 };

  const totalCents = sumServicesTotalCents(serviceIds, date);
  if (totalCents == null || totalCents <= 0) {
    return { ok: false, error: "Este serviço está sem preço. Avise o responsável.", status: 400 };
  }
  const depositCents = depositFromTotalCents(totalCents);
  if (depositCents <= 0) {
    return { ok: false, error: "Não foi possível calcular o sinal.", status: 400 };
  }

  return {
    ok: true,
    customerName,
    customerPhone,
    customerEmail,
    serviceIds,
    date,
    startTime,
    preferredByService: prefs.preferredByService,
    totalCents,
    depositCents,
    reservationId: newReservationId("encaixe"),
  };
}

async function holdSlot(input: {
  date: string;
  startTime: string;
  serviceIds: string[];
  reservationId: string;
  preferredByService: Record<string, string>;
  customerName: string;
  customerPhone: string;
}): Promise<
  | { ok: true; assignments: NonNullable<Reservation["assignments"]> }
  | { ok: false; error: string; status: number }
> {
  await ensureStoreReady();
  const slotCheck = assertSlotAvailable({
    date: input.date,
    startTime: input.startTime,
    serviceIds: input.serviceIds,
    reservations: listReservations(),
    drawKey: input.reservationId,
    preferredByService: input.preferredByService,
  });
  if (!slotCheck.ok) return { ok: false, error: slotCheck.error, status: 409 };
  const customerCheck = assertCustomerAvailable({
    name: input.customerName,
    phone: input.customerPhone,
    date: input.date,
    startTime: input.startTime,
    serviceIds: input.serviceIds,
    reservations: listReservations(),
  });
  if (!customerCheck.ok) return { ok: false, error: customerCheck.error, status: 409 };
  return { ok: true, assignments: slotCheck.assignments };
}

export async function createEncaixeCharge(input: CreateEncaixeInput): Promise<CreateEncaixeResult> {
  switch (input.paymentMode) {
    case "pay_later":
      return createPayLaterEncaixe(input);
    case "pix_whatsapp":
      return createPixEncaixe(input);
    case "rede_machine":
      return createMachineEncaixe(input);
    default: {
      const _exhaustive: never = input.paymentMode;
      return { ok: false, error: `Pagamento inválido: ${String(_exhaustive)}`, status: 400 };
    }
  }
}

async function createPayLaterEncaixe(input: CreateEncaixeInput): Promise<CreateEncaixeResult> {
  const preferredByService = Object.fromEntries(
    input.serviceIds.map((id) => [id, input.professionalId]),
  );
  const result = await createWalkInReservation({
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    customerEmail: input.customerEmail,
    serviceIds: input.serviceIds,
    date: input.date,
    startTime: input.startTime,
    paymentMode: "integral",
    professionalByService: preferredByService,
    notes: "Encaixe — paga no final",
  });
  if (!result.ok) return { ok: false, error: result.error, status: 409 };
  revalidateOps();
  return {
    ok: true,
    reservation: result.reservation,
    view: viewFromReservation(result.reservation, "paid", null),
  };
}

async function createPixEncaixe(input: CreateEncaixeInput): Promise<CreateEncaixeResult> {
  const prepared = await prepareHold(input);
  if (!prepared.ok) return prepared;
  try {
    return await withBookingDateLock(prepared.date, () => createPixEncaixeLocked(prepared));
  } catch (error) {
    if (error instanceof Error && error.message === "BOOKING_LOCK_BUSY") {
      return { ok: false, error: "Este horário está sendo reservado agora. Tente de novo em instantes.", status: 409 };
    }
    throw error;
  }
}

async function createPixEncaixeLocked(
  prepared: Extract<Awaited<ReturnType<typeof prepareHold>>, { ok: true }>,
): Promise<CreateEncaixeResult> {

  const firstHold = await holdSlot(prepared);
  if (!firstHold.ok) return firstHold;

  const slotRecheck = await holdSlot(prepared);
  if (!slotRecheck.ok) return slotRecheck;

  const now = new Date().toISOString();
  const externalReference = depositExternalReference(prepared.reservationId);
  const reservation: Reservation = {
    id: prepared.reservationId,
    customerName: prepared.customerName,
    customerPhone: prepared.customerPhone,
    customerEmail: prepared.customerEmail,
    serviceIds: prepared.serviceIds,
    date: prepared.date,
    startTime: prepared.startTime,
    status: "pending_deposit",
    depositCents: prepared.depositCents,
    totalCents: prepared.totalCents,
    depositExternalReference: externalReference,
    assignments: slotRecheck.assignments,
    professionalPreferenceByService: preferenceRecordFromChoice(
      prepared.serviceIds,
      prepared.preferredByService,
    ),
    pixExpirationSeconds: STAFF_PIX_EXPIRATION_SECONDS,
    notes: "Encaixe — sinal PIX, aguardando pagamento",
    createdAt: now,
  };

  // Segura o horário e o lançamento antes de criar o PIX. Se a cobrança
  // falhar, cancela a ficha para o horário não ficar preso e para um PIX
  // pago não cair sem reserva.
  await addReservation(reservation);
  const ledger = await addLedgerEntry({
    id: newLedgerId(),
    reservationId: reservation.id,
    kind: "sinal",
    channel: "pix_conta",
    status: "pending",
    amountCents: prepared.depositCents,
    externalReference,
    providerPaymentId: null,
    nsu: null,
    paidAt: null,
    reconciledAt: null,
    createdAt: now,
  });

  const charge = await createCharge({
    reservationId: prepared.reservationId,
    kind: "sinal",
    channel: "pix_conta",
    amountCents: prepared.depositCents,
    customerName: prepared.customerName,
    customerPhone: prepared.customerPhone,
    externalReference,
    expirationSeconds: STAFF_PIX_EXPIRATION_SECONDS,
  });

  if (!charge.live || !charge.paymentUrl) {
    await updateReservation(reservation.id, { status: "cancelled" });
    await updateLedgerStatus(ledger.id, "cancelled");
    revalidateOps();
    return {
      ok: false,
      error: "Não foi possível gerar o PIX agora. Tente de novo ou cobre na maquininha.",
      status: 502,
    };
  }

  await updateReservation(reservation.id, { depositPaymentUrl: charge.paymentUrl });
  await updateLedgerStatus(ledger.id, "pending", {
    providerPaymentId: charge.providerPaymentId,
  });

  const saved = getReservation(reservation.id) ?? reservation;
  revalidateOps();
  return {
    ok: true,
    reservation: saved,
    view: viewFromReservation(saved, "pix", charge.paymentUrl),
  };
}

async function createMachineEncaixe(input: CreateEncaixeInput): Promise<CreateEncaixeResult> {
  const prepared = await prepareHold(input);
  if (!prepared.ok) return prepared;
  try {
    return await withBookingDateLock(prepared.date, () => createMachineEncaixeLocked(prepared));
  } catch (error) {
    if (error instanceof Error && error.message === "BOOKING_LOCK_BUSY") {
      return { ok: false, error: "Este horário está sendo reservado agora. Tente de novo em instantes.", status: 409 };
    }
    throw error;
  }
}

async function createMachineEncaixeLocked(
  prepared: Extract<Awaited<ReturnType<typeof prepareHold>>, { ok: true }>,
): Promise<CreateEncaixeResult> {

  const slotRecheck = await holdSlot(prepared);
  if (!slotRecheck.ok) return slotRecheck;

  const now = new Date().toISOString();
  const externalReference = depositExternalReference(prepared.reservationId);
  const reservation: Reservation = {
    id: prepared.reservationId,
    customerName: prepared.customerName,
    customerPhone: prepared.customerPhone,
    customerEmail: prepared.customerEmail,
    serviceIds: prepared.serviceIds,
    date: prepared.date,
    startTime: prepared.startTime,
    status: "pending_deposit",
    depositCents: prepared.depositCents,
    totalCents: prepared.totalCents,
    depositExternalReference: externalReference,
    assignments: slotRecheck.assignments,
    professionalPreferenceByService: preferenceRecordFromChoice(
      prepared.serviceIds,
      prepared.preferredByService,
    ),
    notes: "Encaixe — sinal na maquininha Rede, aguardando pagamento",
    createdAt: now,
  };

  await addReservation(reservation);
  await addLedgerEntry({
    id: newLedgerId(),
    reservationId: reservation.id,
    kind: "sinal",
    channel: "card_machine",
    status: "pending",
    amountCents: prepared.depositCents,
    externalReference,
    providerPaymentId: null,
    nsu: null,
    paidAt: null,
    reconciledAt: null,
    createdAt: now,
  });

  revalidateOps();
  return {
    ok: true,
    reservation,
    view: viewFromReservation(reservation, "machine", null),
  };
}

export async function loadEncaixeCharge(reservationId: string): Promise<CreateEncaixeResult> {
  await ensureStoreReady();
  const reservation = getReservation(reservationId);
  if (!reservation) return { ok: false, error: "Reserva não encontrada.", status: 404 };

  if (reservation.status === "cancelled" || reservation.status === "no_show") {
    return { ok: true, reservation, view: viewFromReservation(reservation, "cancelled", null) };
  }
  if (reservation.status === "confirmed" || reservation.status === "completed") {
    return { ok: true, reservation, view: viewFromReservation(reservation, "paid", null) };
  }

  const ledger = reservation.depositExternalReference
    ? findLedgerByExternalReference(reservation.depositExternalReference)
    : undefined;

  if (ledger?.channel === "paypal") {
    return {
      ok: false,
      error: "Este sinal é PayPal. Espere a confirmação do pagamento.",
      status: 409,
    };
  }

  if (ledger?.channel === "pix_conta" || reservation.depositPaymentUrl) {
    let paymentUrl = reservation.depositPaymentUrl ?? null;
    if (!paymentUrl && reservation.depositExternalReference) {
      const charge = await createCharge({
        reservationId: reservation.id,
        kind: "sinal",
        channel: "pix_conta",
        amountCents: reservation.depositCents,
        customerName: reservation.customerName,
        customerPhone: reservation.customerPhone,
        externalReference: reservation.depositExternalReference,
        expirationSeconds: reservation.pixExpirationSeconds ?? STAFF_PIX_EXPIRATION_SECONDS,
      });
      if (charge.live && charge.paymentUrl) {
        paymentUrl = charge.paymentUrl;
        await updateReservation(reservation.id, { depositPaymentUrl: paymentUrl });
      }
    }
    return {
      ok: true,
      reservation,
      view: viewFromReservation(reservation, "pix", paymentUrl),
    };
  }

  if (ledger?.channel === "card_machine" || ledger?.channel === "pix_rede") {
    return { ok: true, reservation, view: viewFromReservation(reservation, "machine", null) };
  }

  return {
    ok: false,
    error: "Esta ficha não está aguardando cobrança na maquininha.",
    status: 409,
  };
}

export async function confirmEncaixeMachinePayment(input: {
  reservationId: string;
  channel: PaymentChannel;
  nsu?: string;
}): Promise<CreateEncaixeResult> {
  switch (input.channel) {
    case "card_machine":
    case "pix_rede":
      break;
    case "pix_conta":
    case "manual":
    case "paypal":
      return { ok: false, error: "Na maquininha, escolha cartão ou PIX da Rede.", status: 400 };
    default: {
      const _exhaustive: never = input.channel;
      return { ok: false, error: `Canal inválido: ${String(_exhaustive)}`, status: 400 };
    }
  }

  await ensureStoreReady();
  const reservation = getReservation(input.reservationId);
  if (!reservation) return { ok: false, error: "Reserva não encontrada.", status: 404 };
  if (reservation.status === "confirmed" || reservation.status === "completed") {
    return { ok: true, reservation, view: viewFromReservation(reservation, "paid", null) };
  }
  if (reservation.status !== "pending_deposit") {
    return { ok: false, error: "Esta reserva não está aguardando o sinal.", status: 409 };
  }

  const ledger = reservation.depositExternalReference
    ? findLedgerByExternalReference(reservation.depositExternalReference)
    : undefined;
  if (!ledger || ledger.kind !== "sinal") {
    return { ok: false, error: "Lançamento do sinal não encontrado.", status: 404 };
  }
  if (ledger.channel === "pix_conta" || ledger.channel === "paypal") {
    return {
      ok: false,
      error:
        ledger.channel === "paypal"
          ? "Este sinal é PayPal. Espere a confirmação do pagamento."
          : "Este sinal é PIX. Espere o pagamento ou reenvie o código no WhatsApp.",
      status: 409,
    };
  }
  if (ledger.channel !== "card_machine" && ledger.channel !== "pix_rede") {
    return { ok: false, error: "Esta ficha não pode ser baixada na maquininha.", status: 409 };
  }
  if (ledger.status === "paid") {
    await updateReservation(reservation.id, { status: "confirmed" });
    if (reservation.totalCents != null) {
      await ensureRestanteEntry(reservation.id, reservation.totalCents, reservation.depositCents);
    }
    const refreshed = getReservation(reservation.id) ?? reservation;
    await sendReservationConfirmationEmail({
      reservation: refreshed,
      depositCents: reservation.depositCents,
      variant: "deposit",
    });
    revalidateOps();
    return { ok: true, reservation: refreshed, view: viewFromReservation(refreshed, "paid", null) };
  }

  const now = new Date().toISOString();
  await updateLedgerStatus(ledger.id, "paid", {
    paidAt: now,
    channel: input.channel,
    nsu: input.nsu?.trim() || null,
  });
  await updateReservation(reservation.id, {
    status: "confirmed",
    notes: "Encaixe — sinal pago na maquininha Rede",
  });

  if (reservation.totalCents != null) {
    await ensureRestanteEntry(reservation.id, reservation.totalCents, reservation.depositCents);
  }

  const confirmed = getReservation(reservation.id) ?? reservation;
  await sendReservationConfirmationEmail({
    reservation: confirmed,
    depositCents: reservation.depositCents,
    variant: "deposit",
  });

  revalidateOps();
  return { ok: true, reservation: confirmed, view: viewFromReservation(confirmed, "paid", null) };
}

export function isMachineChannel(channel: string): channel is "card_machine" | "pix_rede" {
  return channel === "card_machine" || channel === "pix_rede";
}

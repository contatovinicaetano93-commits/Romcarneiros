import { isOperationOpenDate } from "@/lib/constants";
import { depositExternalReference } from "@/lib/payments";
import { ensureRestanteEntry } from "@/lib/payments/reconcile";
import { depositFromTotalCents, sumServicesTotalCents } from "@/lib/pricing";
import { assertSlotAvailable } from "@/lib/scheduling";
import {
  addLedgerEntry,
  addReservation,
  ensureStoreReady,
  listReservations,
} from "@/lib/store";
import type { LedgerEntry, PaymentChannel, Reservation } from "@/lib/types";

export type CreateWalkInInput = {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  serviceIds: string[];
  date: string;
  startTime: string;
  /** Canal em que o sinal já foi cobrado no balcão. */
  channel: PaymentChannel;
  nsu?: string;
  notes?: string;
  /** Se informado, sobrescreve o sinal calculado (30%). */
  depositCentsOverride?: number;
};

export type CreateWalkInResult =
  | { ok: true; reservation: Reservation; sinal: LedgerEntry }
  | { ok: false; error: string };

/**
 * Reserva feita fora do site (frente de caixa): cliente + serviços + horário,
 * sinal já cobrado na Rede/cartão, agenda ocupada e restante em aberto no painel.
 */
export async function createWalkInReservation(
  input: CreateWalkInInput,
): Promise<CreateWalkInResult> {
  const customerName = input.customerName.trim();
  const customerPhone = input.customerPhone.trim();
  const customerEmail = input.customerEmail?.trim() || undefined;
  const startTime = input.startTime.trim();
  const date = input.date.trim();
  const serviceIds = [...new Set(input.serviceIds.map((id) => id.trim()).filter(Boolean))];

  if (!customerName || !customerPhone) {
    return { ok: false, error: "Informe nome e WhatsApp do cliente." };
  }
  if (serviceIds.length === 0) {
    return { ok: false, error: "Selecione ao menos um serviço." };
  }
  if (!date || !isOperationOpenDate(date)) {
    return { ok: false, error: "Data fora dos dias de atendimento." };
  }
  if (!/^\d{2}:\d{2}$/.test(startTime)) {
    return { ok: false, error: "Horário inválido." };
  }

  const channel = input.channel;
  switch (channel) {
    case "pix_rede":
    case "card_machine":
    case "manual":
    case "pix_conta":
      break;
    default: {
      const _exhaustive: never = channel;
      return { ok: false, error: `Canal inválido: ${String(_exhaustive)}` };
    }
  }

  const totalCents = sumServicesTotalCents(serviceIds, date);
  const depositCents =
    input.depositCentsOverride != null && input.depositCentsOverride > 0
      ? input.depositCentsOverride
      : depositFromTotalCents(totalCents);

  if (depositCents <= 0) {
    return {
      ok: false,
      error:
        totalCents == null
          ? "Serviço sem preço — informe o valor do sinal manualmente."
          : "Valor do sinal inválido.",
    };
  }

  const reservationId = `res_${Date.now()}_balcao`;
  const externalReference = depositExternalReference(reservationId);
  const now = new Date().toISOString();
  const notesParts = ["Balcão / walk-in", input.notes?.trim()].filter(Boolean);

  await ensureStoreReady();
  const slotCheck = assertSlotAvailable({
    date,
    startTime,
    serviceIds,
    reservations: listReservations(),
    drawKey: reservationId,
  });
  if (!slotCheck.ok) {
    return { ok: false, error: slotCheck.error };
  }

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
    depositExternalReference: externalReference,
    assignments: slotCheck.assignments,
    notes: notesParts.join(" — "),
    createdAt: now,
  };

  // Relê e revalida (corrida com outro isolate / reserva do site).
  await ensureStoreReady();
  const slotRecheck = assertSlotAvailable({
    date,
    startTime,
    serviceIds,
    reservations: listReservations(),
    drawKey: reservationId,
  });
  if (!slotRecheck.ok) {
    return { ok: false, error: slotRecheck.error };
  }
  reservation.assignments = slotRecheck.assignments;

  await addReservation(reservation);

  const sinal = await addLedgerEntry({
    id: `led_${Date.now()}_sinal`,
    reservationId,
    kind: "sinal",
    channel,
    status: "paid",
    amountCents: depositCents,
    externalReference,
    providerPaymentId: null,
    nsu: input.nsu?.trim() || null,
    paidAt: now,
    reconciledAt: null,
    createdAt: now,
  });

  if (totalCents != null) {
    await ensureRestanteEntry(reservationId, totalCents, depositCents);
  }

  return { ok: true, reservation, sinal };
}

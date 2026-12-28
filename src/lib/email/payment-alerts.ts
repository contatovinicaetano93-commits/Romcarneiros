import { OPERATION } from "@/lib/constants";
import {
  getResendClient,
  getResendFrom,
  isResendConfigured,
  isValidEmail,
  sendEmailWithRetry,
} from "@/lib/email/resend";
import { formatBRL, formatDate } from "@/lib/format";
import type { Reservation } from "@/lib/types";

function salonEmail(): string {
  const explicit = process.env.SALON_NOTIFY_EMAIL?.trim();
  if (explicit) return explicit;
  const from = getResendFrom();
  const match = from.match(/<([^>]+)>/);
  return match?.[1] ?? from;
}

async function sendMail(input: {
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
}): Promise<void> {
  if (!isResendConfigured() || !isValidEmail(input.to)) return;
  const client = getResendClient();
  if (!client) return;
  const { error } = await sendEmailWithRetry(
    client,
    {
      from: getResendFrom(),
      to: [input.to],
      subject: input.subject,
      text: input.text,
    },
    input.idempotencyKey,
  );
  if (error) console.error("[email] alerta de pagamento falhou", error);
}

function whenLabel(reservation: Reservation): string {
  return `${formatDate(reservation.date)} às ${reservation.startTime}`;
}

/** PIX pago, mas o horário não pôde ser confirmado. */
export async function alertPaidSlotLost(reservation: Reservation): Promise<void> {
  const when = whenLabel(reservation);
  const customer = reservation.customerEmail?.trim();
  if (customer) {
    await sendMail({
      to: customer,
      subject: `Pagamento recebido — horário precisa de conferência`,
      text: [
        `Olá, ${reservation.customerName}.`,
        `Recebemos o sinal da reserva de ${when}.`,
        "O horário não pôde ser confirmado automaticamente. A equipe vai conferir e falar com você.",
        "",
        `${OPERATION.unitName} · ${OPERATION.city}`,
      ].join("\n"),
      idempotencyKey: `paid-slot-lost-customer/${reservation.id}`,
    });
  }
  await sendMail({
    to: salonEmail(),
    subject: `PIX pago sem horário — ${reservation.customerName} — ${when}`,
    text: [
      "O Itaú confirmou o sinal, mas a reserva não pôde ficar com o horário.",
      `Cliente: ${reservation.customerName}`,
      `Quando: ${when}`,
      `Reserva: ${reservation.id}`,
      "Conferir agenda e falar com a cliente.",
    ].join("\n"),
    idempotencyKey: `paid-slot-lost-salon/${reservation.id}`,
  });
}

/** Banco marcou pago, mas o valor não cobre o sinal. */
export async function alertDepositAmountShort(
  reservation: Reservation,
  paidCents: number | null,
): Promise<void> {
  const when = whenLabel(reservation);
  const paidLabel = paidCents == null ? "valor não informado" : formatBRL(paidCents);
  const expected = formatBRL(reservation.depositCents);
  const customer = reservation.customerEmail?.trim();
  if (customer) {
    await sendMail({
      to: customer,
      subject: `Valor do PIX diferente do sinal — ${when}`,
      text: [
        `Olá, ${reservation.customerName}.`,
        `O banco informou um pagamento de ${paidLabel} para a reserva de ${when}.`,
        `O sinal esperado é ${expected}. A reserva ainda não foi confirmada.`,
        "Fale com a equipe no WhatsApp para conferir.",
        "",
        `${OPERATION.unitName} · ${OPERATION.city}`,
      ].join("\n"),
      idempotencyKey: `deposit-short-customer/${reservation.id}`,
    });
  }
  await sendMail({
    to: salonEmail(),
    subject: `PIX com valor diferente — ${reservation.customerName} — ${when}`,
    text: [
      "O Itaú marcou a cobrança como paga, mas o valor não cobre o sinal.",
      `Cliente: ${reservation.customerName}`,
      `Quando: ${when}`,
      `Pago: ${paidLabel}`,
      `Sinal: ${expected}`,
      `Reserva: ${reservation.id}`,
    ].join("\n"),
    idempotencyKey: `deposit-short-salon/${reservation.id}`,
  });
}

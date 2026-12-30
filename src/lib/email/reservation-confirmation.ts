import { getServiceById } from "@/lib/catalog";
import { OPERATION } from "@/lib/constants";
import {
  getResendClient,
  getResendFrom,
  isResendConfigured,
  isValidEmail,
  sendEmailWithRetry,
} from "@/lib/email/resend";
import { formatBRL, formatDate } from "@/lib/format";
import { getProfessional } from "@/lib/professionals";
import { updateReservation } from "@/lib/store";
import type { Reservation } from "@/lib/types";

function serviceNamesFor(reservation: Reservation): string {
  return reservation.serviceIds
    .map((id) => getServiceById(id)?.name ?? id)
    .join(", ");
}

function professionalsFor(reservation: Reservation): string {
  const assignments = reservation.assignments ?? [];
  if (assignments.length === 0) return "";
  return assignments
    .map((assignment) => {
      const service = getServiceById(assignment.serviceId)?.name ?? assignment.serviceId;
      const professional = getProfessional(assignment.professionalId)?.name ?? "Equipe";
      return `${service}: ${professional}`;
    })
    .join("; ");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

type ConfirmationEmailVariant = "deposit" | "pay_on_day" | "paid_in_full";

function buildHtml(input: {
  customerName: string;
  dateLabel: string;
  time: string;
  services: string;
  professionals: string;
  depositLabel: string;
  totalLabel: string;
  paidUsd?: string;
  variant: ConfirmationEmailVariant;
}): string {
  let intro: string;
  let paymentRowLabel: string;
  let paymentRowValue: string;
  let footerNote: string;
  switch (input.variant) {
    case "pay_on_day":
      intro = `Olá, ${escapeHtml(input.customerName)} — sua reserva está confirmada. O pagamento é feito no dia, na unidade.`;
      paymentRowLabel = "A pagar no dia";
      paymentRowValue = input.totalLabel;
      footerNote = `Leve o valor total no dia. ${escapeHtml(OPERATION.lateToleranceNote)}`;
      break;
    case "paid_in_full":
      intro = `Olá, ${escapeHtml(input.customerName)} — recebemos o pagamento integral e sua reserva está confirmada.`;
      paymentRowLabel = "Pago";
      paymentRowValue = input.paidUsd ? `USD ${input.paidUsd}` : input.totalLabel;
      footerNote = `Não há restante a pagar no dia. ${escapeHtml(OPERATION.lateToleranceNote)}`;
      break;
    case "deposit":
      intro = `Olá, ${escapeHtml(input.customerName)} — recebemos o sinal e sua reserva está confirmada.`;
      paymentRowLabel = "Sinal pago";
      paymentRowValue = input.paidUsd ? `USD ${input.paidUsd}` : input.depositLabel;
      footerNote = `O restante é pago no dia, na unidade. ${escapeHtml(OPERATION.lateToleranceNote)}`;
      break;
    default: {
      const _never: never = input.variant;
      throw new Error(`Variante de e-mail inválida: ${String(_never)}`);
    }
  }

  return `<!DOCTYPE html>
<html lang="pt-BR">
  <body style="margin:0;padding:0;background:#f4f1ec;font-family:Georgia,'Times New Roman',serif;color:#2c2a26;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ec;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fffdf9;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:28px 28px 12px;background:#4a5d3f;color:#fffdf9;">
                <p style="margin:0;font-size:12px;letter-spacing:0.16em;text-transform:uppercase;opacity:0.85;">Rom Carneiros</p>
                <h1 style="margin:10px 0 0;font-size:26px;font-weight:normal;line-height:1.25;">Reserva confirmada</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 16px;font-size:16px;line-height:1.5;">
                  ${intro}
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.6;">
                  <tr>
                    <td style="padding:6px 0;color:#6b675f;">Data</td>
                    <td style="padding:6px 0;text-align:right;"><strong>${escapeHtml(input.dateLabel)} às ${escapeHtml(input.time)}</strong></td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;color:#6b675f;">Serviços</td>
                    <td style="padding:6px 0;text-align:right;"><strong>${escapeHtml(input.services)}</strong></td>
                  </tr>
                  ${
                    input.professionals
                      ? `<tr>
                    <td style="padding:6px 0;color:#6b675f;">Profissional</td>
                    <td style="padding:6px 0;text-align:right;"><strong>${escapeHtml(input.professionals)}</strong></td>
                  </tr>`
                      : ""
                  }
                  <tr>
                    <td style="padding:6px 0;color:#6b675f;">${escapeHtml(paymentRowLabel)}</td>
                    <td style="padding:6px 0;text-align:right;"><strong>${escapeHtml(paymentRowValue)}</strong></td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;color:#6b675f;">Total estimado</td>
                    <td style="padding:6px 0;text-align:right;"><strong>${escapeHtml(input.totalLabel)}</strong></td>
                  </tr>
                </table>
                <p style="margin:20px 0 0;font-size:14px;line-height:1.55;color:#6b675f;">
                  ${footerNote}
                </p>
                <p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#8a857c;">
                  Local: ${escapeHtml(OPERATION.unitName)} · ${escapeHtml(OPERATION.city)}
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function buildText(input: {
  customerName: string;
  dateLabel: string;
  time: string;
  services: string;
  professionals: string;
  depositLabel: string;
  totalLabel: string;
  paidUsd?: string;
  variant: ConfirmationEmailVariant;
}): string {
  let intro: string;
  let paymentLine: string;
  let footerNote: string;
  switch (input.variant) {
    case "pay_on_day":
      intro = `Olá, ${input.customerName} — sua reserva no Rom Carneiros está confirmada. O pagamento é feito no dia.`;
      paymentLine = `A pagar no dia: ${input.totalLabel}`;
      footerNote = `Leve o valor total no dia. ${OPERATION.lateToleranceNote}`;
      break;
    case "paid_in_full":
      intro = `Olá, ${input.customerName} — sua reserva no Rom Carneiros está confirmada.`;
      paymentLine = `Pago: ${input.paidUsd ? `USD ${input.paidUsd}` : input.totalLabel}`;
      footerNote = `Não há restante a pagar no dia. ${OPERATION.lateToleranceNote}`;
      break;
    case "deposit":
      intro = `Olá, ${input.customerName} — sua reserva no Rom Carneiros está confirmada.`;
      paymentLine = `Sinal pago: ${input.paidUsd ? `USD ${input.paidUsd}` : input.depositLabel}`;
      footerNote = `O restante é pago no dia. ${OPERATION.lateToleranceNote}`;
      break;
    default: {
      const _never: never = input.variant;
      throw new Error(`Variante de e-mail inválida: ${String(_never)}`);
    }
  }

  return [
    intro,
    "",
    `Data: ${input.dateLabel} às ${input.time}`,
    `Serviços: ${input.services}`,
    input.professionals ? `Profissional: ${input.professionals}` : "",
    paymentLine,
    `Total estimado: ${input.totalLabel}`,
    "",
    footerNote,
    `${OPERATION.unitName} · ${OPERATION.city}`,
  ].join("\n");
}

/**
 * Envia e-mail de confirmação da reserva.
 * Não lança — falha de e-mail não deve desfazer a confirmação do pagamento.
 */
export async function sendReservationConfirmationEmail(input: {
  reservation: Reservation;
  depositCents: number;
  /** deposit = sinal pago; pay_on_day = balcão integral (sem sinal); paid_in_full = serviço quitado. */
  variant?: ConfirmationEmailVariant;
  paidUsd?: string;
}): Promise<{ sent: boolean; skipped?: string; error?: string; id?: string }> {
  if (!isResendConfigured()) {
    return { sent: false, skipped: "RESEND_API_KEY ausente" };
  }
  if (input.reservation.confirmationEmailSentAt) {
    return { sent: false, skipped: "Confirmação já enviada" };
  }

  const email = input.reservation.customerEmail?.trim();
  if (!email || !isValidEmail(email)) {
    return { sent: false, skipped: "Cliente sem e-mail válido" };
  }

  const client = getResendClient();
  if (!client) {
    return { sent: false, skipped: "Cliente Resend indisponível" };
  }

  const variant: ConfirmationEmailVariant =
    input.variant ?? (input.depositCents > 0 ? "deposit" : "pay_on_day");
  const dateLabel = formatDate(input.reservation.date);
  const services = serviceNamesFor(input.reservation);
  const professionals = professionalsFor(input.reservation);
  const depositLabel = formatBRL(input.depositCents);
  const totalLabel = formatBRL(input.reservation.totalCents);
  const payload = {
    customerName: input.reservation.customerName,
    dateLabel,
    time: input.reservation.startTime,
    services,
    professionals,
    depositLabel,
    totalLabel,
    paidUsd: input.paidUsd,
    variant,
  };

  const result = await sendEmailWithRetry(
    client,
    {
      from: getResendFrom(),
      to: [email],
      subject: `Reserva confirmada — ${dateLabel} às ${input.reservation.startTime}`,
      html: buildHtml(payload),
      text: buildText(payload),
    },
    `reservation-confirmation/${input.reservation.id}`,
  );

  const previous = input.reservation.failedEmail;
  const retrying = previous?.kind === "confirmation" ? previous : null;
  try {
    if (result.error) {
      console.error("[email] confirmação reserva falhou", result.error);
      await updateReservation(input.reservation.id, {
        failedEmail: {
          kind: "confirmation",
          failedAt: retrying?.failedAt ?? new Date().toISOString(),
          attempts: (retrying?.attempts ?? 0) + 1,
          variant,
          paidUsd: input.paidUsd,
        },
      });
      return { sent: false, error: result.error };
    }
    await updateReservation(input.reservation.id, {
      confirmationEmailSentAt: new Date().toISOString(),
      failedEmail: null,
    });
  } catch (error) {
    console.error("[email] não salvou o status do e-mail de confirmação", error);
    if (result.error) return { sent: false, error: result.error };
  }
  return { sent: true, id: result.id };
}

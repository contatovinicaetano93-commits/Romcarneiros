import { listActiveServices } from "@/lib/catalog";
import { OPERATION } from "@/lib/constants";
import { getResendClient, getResendFrom, isResendConfigured, isValidEmail } from "@/lib/email/resend";
import { formatBRL, formatDate } from "@/lib/format";
import type { Reservation } from "@/lib/types";

function serviceNamesFor(reservation: Reservation): string {
  const catalog = listActiveServices();
  return reservation.serviceIds
    .map((id) => catalog.find((service) => service.id === id)?.name ?? id)
    .join(", ");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function buildHtml(input: {
  customerName: string;
  dateLabel: string;
  time: string;
  services: string;
  depositLabel: string;
  totalLabel: string;
}): string {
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
                  Olá, ${escapeHtml(input.customerName)} — recebemos o sinal e sua reserva está confirmada.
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
                  <tr>
                    <td style="padding:6px 0;color:#6b675f;">Sinal pago</td>
                    <td style="padding:6px 0;text-align:right;"><strong>${escapeHtml(input.depositLabel)}</strong></td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;color:#6b675f;">Total estimado</td>
                    <td style="padding:6px 0;text-align:right;"><strong>${escapeHtml(input.totalLabel)}</strong></td>
                  </tr>
                </table>
                <p style="margin:20px 0 0;font-size:14px;line-height:1.55;color:#6b675f;">
                  O restante é pago no dia, na unidade. ${escapeHtml(OPERATION.lateToleranceNote)}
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
  depositLabel: string;
  totalLabel: string;
}): string {
  return [
    `Olá, ${input.customerName} — sua reserva no Rom Carneiros está confirmada.`,
    "",
    `Data: ${input.dateLabel} às ${input.time}`,
    `Serviços: ${input.services}`,
    `Sinal pago: ${input.depositLabel}`,
    `Total estimado: ${input.totalLabel}`,
    "",
    `O restante é pago no dia. ${OPERATION.lateToleranceNote}`,
    `${OPERATION.unitName} · ${OPERATION.city}`,
  ].join("\n");
}

/**
 * Envia e-mail de confirmação após o sinal pago.
 * Não lança — falha de e-mail não deve desfazer a confirmação do pagamento.
 */
export async function sendReservationConfirmationEmail(input: {
  reservation: Reservation;
  depositCents: number;
}): Promise<{ sent: boolean; skipped?: string; error?: string; id?: string }> {
  if (!isResendConfigured()) {
    return { sent: false, skipped: "RESEND_API_KEY ausente" };
  }

  const email = input.reservation.customerEmail?.trim();
  if (!email || !isValidEmail(email)) {
    return { sent: false, skipped: "Cliente sem e-mail válido" };
  }

  const client = getResendClient();
  if (!client) {
    return { sent: false, skipped: "Cliente Resend indisponível" };
  }

  const dateLabel = formatDate(input.reservation.date);
  const services = serviceNamesFor(input.reservation);
  const depositLabel = formatBRL(input.depositCents);
  const totalLabel = formatBRL(input.reservation.totalCents);
  const payload = {
    customerName: input.reservation.customerName,
    dateLabel,
    time: input.reservation.startTime,
    services,
    depositLabel,
    totalLabel,
  };

  const { data, error } = await client.emails.send(
    {
      from: getResendFrom(),
      to: [email],
      subject: `Reserva confirmada — ${dateLabel} às ${input.reservation.startTime}`,
      html: buildHtml(payload),
      text: buildText(payload),
    },
    { idempotencyKey: `reservation-confirmation/${input.reservation.id}` },
  );

  if (error) {
    console.error("[email] confirmação reserva falhou", error.message);
    return { sent: false, error: error.message };
  }

  return { sent: true, id: data?.id };
}

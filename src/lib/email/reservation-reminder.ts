import { getServiceById } from "@/lib/catalog";
import { OPERATION } from "@/lib/constants";
import { getResendClient, getResendFrom, isResendConfigured, isValidEmail } from "@/lib/email/resend";
import { formatDate } from "@/lib/format";
import type { Reservation } from "@/lib/types";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function serviceNamesFor(reservation: Reservation): string {
  return reservation.serviceIds
    .map((id) => getServiceById(id)?.name ?? id)
    .join(", ");
}

/**
 * Lembrete no dia anterior — não lança; falha de e-mail não quebra o cron.
 */
export async function sendReservationReminderEmail(input: {
  reservation: Reservation;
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
  const subject = `Lembrete — sua reserva amanhã às ${input.reservation.startTime}`;

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
  <body style="margin:0;padding:0;background:#f4f1ec;font-family:Georgia,'Times New Roman',serif;color:#2c2a26;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ec;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fffdf9;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:28px 28px 12px;background:#4a5d3f;color:#fffdf9;">
                <p style="margin:0;font-size:12px;letter-spacing:0.16em;text-transform:uppercase;opacity:0.85;">Rom Carneiros</p>
                <h1 style="margin:10px 0 0;font-size:26px;font-weight:normal;line-height:1.25;">Até amanhã</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 16px;font-size:16px;line-height:1.5;">
                  Olá, ${escapeHtml(input.reservation.customerName)} — este é um lembrete da sua reserva.
                </p>
                <p style="margin:0 0 8px;font-size:15px;line-height:1.6;">
                  <strong>${escapeHtml(dateLabel)} às ${escapeHtml(input.reservation.startTime)}</strong>
                </p>
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;">
                  Serviços: ${escapeHtml(services)}
                </p>
                <p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:#6b675f;">
                  Local: ${escapeHtml(OPERATION.unitName)} · ${escapeHtml(OPERATION.venue)} · ${escapeHtml(OPERATION.address)}
                </p>
                <p style="margin:0;font-size:14px;line-height:1.55;color:#6b675f;">
                  ${escapeHtml(OPERATION.lateToleranceNote)} O restante do pagamento é no local.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `Olá, ${input.reservation.customerName} — lembrete da sua reserva no Rom Carneiros.`,
    "",
    `Data: ${dateLabel} às ${input.reservation.startTime}`,
    `Serviços: ${services}`,
    `Local: ${OPERATION.venue} · ${OPERATION.address}`,
    "",
    OPERATION.lateToleranceNote,
  ].join("\n");

  try {
    const { data, error } = await client.emails.send(
      {
        from: getResendFrom(),
        to: [email],
        subject,
        html,
        text,
      },
      { idempotencyKey: `reservation-reminder/${input.reservation.id}` },
    );

    if (error) {
      console.error("[email] lembrete reserva falhou", error.message);
      return { sent: false, error: error.message };
    }

    return { sent: true, id: data?.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[email] lembrete reserva falhou", message);
    return { sent: false, error: message };
  }
}

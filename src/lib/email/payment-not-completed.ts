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
import { updateReservation } from "@/lib/store";
import type { Reservation } from "@/lib/types";

function serviceNamesFor(reservation: Reservation): string {
  return reservation.serviceIds
    .map((id) => getServiceById(id)?.name ?? id)
    .join(", ");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function siteReservarUrl(): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "https://romcarneiros.com.br").replace(
    /\/$/,
    "",
  );
  return `${base}/reservar`;
}

/**
 * Avisa que o banco não confirmou o sinal e o horário foi liberado.
 * Só deve ser chamado depois do prazo e da espera pela consulta.
 */
export async function sendPaymentNotCompletedEmail(input: {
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
  const depositLabel = formatBRL(input.reservation.depositCents);
  const reservarUrl = siteReservarUrl();
  const when = `${dateLabel} às ${input.reservation.startTime}`;

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
  <body style="margin:0;padding:0;background:#f4f1ec;font-family:Georgia,'Times New Roman',serif;color:#2c2a26;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ec;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fffdf9;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:28px 28px 12px;background:#6b675f;color:#fffdf9;">
                <p style="margin:0;font-size:12px;letter-spacing:0.16em;text-transform:uppercase;opacity:0.85;">Rom Carneiros</p>
                <h1 style="margin:10px 0 0;font-size:26px;font-weight:normal;line-height:1.25;">Pagamento não realizado</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 16px;font-size:16px;line-height:1.5;">
                  Olá, ${escapeHtml(input.reservation.customerName)} — consultamos o pagamento no banco e o sinal da reserva em <strong>${escapeHtml(when)}</strong> não foi confirmado.
                </p>
                <p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#6b675f;">
                  O horário foi liberado. Se ainda quiser vir, é só fazer uma nova reserva.
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.6;">
                  <tr>
                    <td style="padding:6px 0;color:#6b675f;">Serviços</td>
                    <td style="padding:6px 0;text-align:right;"><strong>${escapeHtml(services)}</strong></td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;color:#6b675f;">Sinal previsto</td>
                    <td style="padding:6px 0;text-align:right;"><strong>${escapeHtml(depositLabel)}</strong></td>
                  </tr>
                </table>
                <p style="margin:24px 0 0;">
                  <a href="${escapeHtml(reservarUrl)}" style="display:inline-block;background:#4a5d3f;color:#fffdf9;text-decoration:none;padding:12px 20px;border-radius:999px;font-size:14px;">
                    Reservar de novo
                  </a>
                </p>
                <p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#8a857c;">
                  ${escapeHtml(OPERATION.unitName)} · ${escapeHtml(OPERATION.city)}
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
    `Olá, ${input.reservation.customerName} — consultamos o pagamento no banco e o sinal não foi confirmado.`,
    "",
    `Horário: ${when}`,
    `Serviços: ${services}`,
    `Sinal previsto: ${depositLabel}`,
    "",
    "O horário foi liberado. Se ainda quiser, reserve de novo:",
    reservarUrl,
    "",
    `${OPERATION.unitName} · ${OPERATION.city}`,
  ].join("\n");

  const result = await sendEmailWithRetry(
    client,
    {
      from: getResendFrom(),
      to: [email],
      subject: `Pagamento não realizado — ${when}`,
      html,
      text,
    },
    `payment-not-completed/${input.reservation.id}`,
  );

  const previous = input.reservation.failedEmail;
  const retrying = previous?.kind === "unpaid" ? previous : null;
  try {
    if (result.error) {
      console.error("[email] pagamento não realizado falhou", result.error);
      await updateReservation(input.reservation.id, {
        failedEmail: {
          kind: "unpaid",
          failedAt: retrying?.failedAt ?? new Date().toISOString(),
          attempts: (retrying?.attempts ?? 0) + 1,
        },
      });
      return { sent: false, error: result.error };
    }
    await updateReservation(input.reservation.id, {
      unpaidEmailSentAt: new Date().toISOString(),
      failedEmail: null,
    });
  } catch (error) {
    console.error("[email] não salvou o status do aviso de pagamento", error);
    if (result.error) return { sent: false, error: result.error };
  }
  return { sent: true, id: result.id };
}

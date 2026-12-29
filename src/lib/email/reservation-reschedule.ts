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
  return reservation.serviceIds.map((id) => getServiceById(id)?.name ?? id).join(", ");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Avisa a cliente do novo dia e horário. Só deve ser chamado depois da reserva confirmada.
 */
export async function sendReservationRescheduleEmail(input: {
  reservation: Reservation;
  previousDate: string;
  previousStartTime: string;
}): Promise<{ sent: boolean; skipped?: string; error?: string; id?: string }> {
  if (input.reservation.status !== "confirmed" && input.reservation.status !== "completed") {
    return { sent: false, skipped: "Reserva ainda não confirmada" };
  }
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
  const scheduleChanged =
    input.previousDate !== input.reservation.date ||
    input.previousStartTime !== input.reservation.startTime;
  const previousLabel = `${formatDate(input.previousDate)} às ${input.previousStartTime}`;
  const services = serviceNamesFor(input.reservation);
  const remaining =
    input.reservation.totalCents == null
      ? null
      : Math.max(input.reservation.totalCents - input.reservation.depositCents, 0);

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
                <h1 style="margin:10px 0 0;font-size:26px;font-weight:normal;line-height:1.25;">Reserva atualizada</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 16px;font-size:16px;line-height:1.5;">
                  Olá, ${escapeHtml(input.reservation.customerName)} — o dia e o horário da sua reserva mudaram.
                </p>
                ${
                  scheduleChanged
                    ? `<p style="margin:0 0 8px;font-size:15px;line-height:1.6;">Antes: ${escapeHtml(previousLabel)}</p>`
                    : ""
                }
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;">
                  <strong>Novo horário: ${escapeHtml(dateLabel)} às ${escapeHtml(input.reservation.startTime)}</strong>
                </p>
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;">
                  Serviços: ${escapeHtml(services)}
                </p>
                <p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:#6b675f;">
                  O sinal já pago continua valendo. ${
                    remaining == null
                      ? "O restante é pago no dia, na unidade."
                      : `Restante a pagar no dia: ${escapeHtml(formatBRL(remaining))}.`
                  }
                </p>
                <p style="margin:0;font-size:14px;line-height:1.55;color:#6b675f;">
                  ${escapeHtml(OPERATION.lateToleranceNote)}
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

  const text = [
    `Olá, ${input.reservation.customerName} — o dia e o horário da sua reserva no Rom Carneiros mudaram.`,
    "",
    ...(scheduleChanged ? [`Antes: ${previousLabel}`] : []),
    `Novo horário: ${dateLabel} às ${input.reservation.startTime}`,
    `Serviços: ${services}`,
    remaining == null
      ? "O sinal já pago continua valendo. O restante é pago no dia."
      : `O sinal já pago continua valendo. Restante a pagar no dia: ${formatBRL(remaining)}.`,
    "",
    OPERATION.lateToleranceNote,
    `${OPERATION.unitName} · ${OPERATION.city}`,
  ].join("\n");

  const result = await sendEmailWithRetry(
    client,
    {
      from: getResendFrom(),
      to: [email],
      subject: `Reserva atualizada — ${dateLabel} às ${input.reservation.startTime}`,
      html,
      text,
    },
    `reservation-reschedule/${input.reservation.id}/${input.reservation.date}/${input.reservation.startTime}`,
  );

  const previous = input.reservation.failedEmail;
  const retrying = previous?.kind === "reschedule" ? previous : null;
  try {
    if (result.error) {
      console.error("[email] reagendamento falhou", result.error);
      if (previous?.kind === "confirmation") {
        return { sent: false, error: result.error };
      }
      await updateReservation(input.reservation.id, {
        failedEmail: {
          kind: "reschedule",
          failedAt: retrying?.failedAt ?? new Date().toISOString(),
          attempts: (retrying?.attempts ?? 0) + 1,
          previousDate: input.previousDate,
          previousStartTime: input.previousStartTime,
        },
      });
      return { sent: false, error: result.error };
    }
    if (retrying) {
      await updateReservation(input.reservation.id, { failedEmail: null });
    }
  } catch (error) {
    console.error("[email] não salvou o status do e-mail de reagendamento", error);
    if (result.error) return { sent: false, error: result.error };
  }

  return { sent: true, id: result.id };
}

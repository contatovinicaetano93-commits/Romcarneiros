import { balanceExternalReference } from "@/lib/payments/types";
import {
  addLedgerEntry,
  findPendingRestante,
  getReservation,
  updateLedgerStatus,
  updateReservation,
  withReservationLock,
} from "@/lib/store";
import type { LedgerEntry, PaymentChannel } from "@/lib/types";

export type SettleRestanteInput = {
  reservationId: string;
  /** Em centavos. Se omitido, usa o valor do lançamento pendente ou total − sinal. */
  amountCents?: number;
  nsu?: string;
  channel?: PaymentChannel;
};

/**
 * Baixa manual do restante — Amanda na chegada.
 * Use channel:
 * - card_machine → crédito/débito (concilia no extrato diário)
 * - pix_rede → PIX pago na maquininha Rede
 */
export async function settleRestanteManually(input: SettleRestanteInput): Promise<{
  ok: boolean;
  entry?: LedgerEntry;
  error?: string;
}> {
  return withReservationLock(input.reservationId, async () => {
    const reservation = getReservation(input.reservationId);
    if (!reservation) {
      return { ok: false, error: "Reserva não encontrada" };
    }

    if (reservation.status === "cancelled" || reservation.status === "no_show") {
      return { ok: false, error: "Reserva cancelada ou no-show" };
    }

    let entry = findPendingRestante(input.reservationId);
    const channel = input.channel ?? "card_machine";

    let fallbackAmount = 0;
    if (!entry) {
      fallbackAmount =
        input.amountCents ??
        (reservation.totalCents != null
          ? Math.max(reservation.totalCents - reservation.depositCents, 0)
          : 0);

      if (fallbackAmount <= 0) {
        return {
          ok: false,
          error: "Informe o valor do restante (total ainda sem preço ou já quitado)",
        };
      }
    }

    const completedReservation = await updateReservation(
      input.reservationId,
      { status: "completed" },
      { allowedCurrentStatuses: ["confirmed", "pending_deposit", "completed"] },
    );
    if (!completedReservation) {
      return { ok: false, error: "Reserva cancelada ou no-show" };
    }

    if (!entry) {
      entry = await addLedgerEntry({
        id: `led_${Date.now()}_rest`,
        reservationId: input.reservationId,
        kind: "restante",
        channel,
        status: "pending",
        amountCents: fallbackAmount,
        externalReference: balanceExternalReference(input.reservationId),
        providerPaymentId: null,
        nsu: null,
        paidAt: null,
        reconciledAt: null,
        createdAt: new Date().toISOString(),
      });
    }

    const amountCents = input.amountCents ?? entry.amountCents;
    const updated = await updateLedgerStatus(entry.id, "paid", {
      paidAt: new Date().toISOString(),
      nsu: input.nsu?.trim() || entry.nsu,
      channel,
      amountCents,
      allowedCurrentStatuses: ["pending"],
    });

    if (!updated) {
      return { ok: false, error: "Falha ao baixar o restante" };
    }

    return { ok: true, entry: updated };
  });
}

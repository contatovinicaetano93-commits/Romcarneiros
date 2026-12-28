import { newLedgerId } from "@/lib/ids";
import { balanceExternalReference } from "@/lib/payments/types";
import {
  addLedgerEntry,
  findPendingRestante,
  getReservation,
  markLedgerPaidOnce,
  updateReservation,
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
  const reservation = getReservation(input.reservationId);
  if (!reservation) {
    return { ok: false, error: "Reserva não encontrada" };
  }

  if (reservation.status === "cancelled" || reservation.status === "no_show") {
    return { ok: false, error: "Reserva cancelada ou no-show" };
  }
  if (reservation.status === "pending_deposit") {
    return { ok: false, error: "O sinal ainda não foi pago. Não dá para baixar o restante." };
  }

  let entry = findPendingRestante(input.reservationId);
  const channel = input.channel ?? "card_machine";

  if (!entry) {
    const fallbackAmount =
      input.amountCents ??
      (reservation.totalCents != null
        ? Math.max(reservation.totalCents - reservation.depositCents, 0)
        : 0);

    if (fallbackAmount <= 0) {
      if (reservation.status === "confirmed") {
        await updateReservation(input.reservationId, { status: "completed" });
        return { ok: true };
      }
      return {
        ok: false,
        error: "Informe o valor do restante (total ainda sem preço ou já quitado)",
      };
    }

    entry = await addLedgerEntry({
      id: newLedgerId("rest"),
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

  if (entry.status === "paid") {
    if (reservation.status === "confirmed") {
      await updateReservation(input.reservationId, { status: "completed" });
      return { ok: true, entry };
    }
    return { ok: false, error: "O restante desta reserva já foi baixado." };
  }

  const amountCents = input.amountCents ?? entry.amountCents;
  const updated = await markLedgerPaidOnce(entry.id, {
    paidAt: new Date().toISOString(),
    nsu: input.nsu?.trim() || entry.nsu,
    channel,
    amountCents,
  });

  if (!updated) {
    return { ok: false, error: "O restante desta reserva já foi baixado." };
  }

  await updateReservation(input.reservationId, { status: "completed" });
  return { ok: true, entry: updated };
}

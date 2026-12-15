import { cancelItauCob } from "@/lib/payments/itau/client";
import {
  ensureStoreReady,
  getReservation,
  listLedgerEntries,
  updateLedgerStatus,
  updateReservation,
  withReservationLock,
} from "@/lib/store";
import type { Reservation } from "@/lib/types";

export type CancelReservationResult =
  | { ok: true; reservation: Reservation }
  | { ok: false; error: string };

/**
 * Cancela a ficha no painel: libera o horário e cancela lançamentos pendentes.
 * Pagamentos já pagos permanecem no caixa (ajuste/estorno fica manual no Caixa).
 */
export async function cancelReservationById(
  reservationId: string,
  options?: { reason?: string },
): Promise<CancelReservationResult> {
  const id = reservationId.trim();
  if (!id) return { ok: false, error: "Reserva inválida." };

  await ensureStoreReady();

  return withReservationLock(id, async () => {
    const reservation = getReservation(id);
    if (!reservation) return { ok: false, error: "Reserva não encontrada." };

    const pendingEntries = listLedgerEntries().filter(
      (entry) => entry.reservationId === id && entry.status === "pending",
    );

    const wasPendingDeposit = reservation.status === "pending_deposit";
    let targetReservation = reservation;

    switch (reservation.status) {
      case "cancelled": {
        if (pendingEntries.length === 0) {
          return { ok: false, error: "Esta reserva já está cancelada." };
        }
        break;
      }
      case "completed":
        return {
          ok: false,
          error: "Reserva concluída — não cancela pelo painel. Ajuste no Caixa se precisar.",
        };
      case "pending_deposit":
      case "confirmed":
      case "no_show": {
        const reason = options?.reason?.trim();
        const cancelNote = reason
          ? `Cancelada no painel — ${reason}`
          : "Cancelada no painel";
        const notes = reservation.notes?.includes("Cancelada no painel")
          ? reservation.notes
          : [reservation.notes, cancelNote].filter(Boolean).join(" — ");

        const updated = await updateReservation(
          id,
          { status: "cancelled", notes },
          { allowedCurrentStatuses: ["pending_deposit", "confirmed", "no_show"] },
        );
        if (!updated) return { ok: false, error: "Não foi possível cancelar." };
        targetReservation = updated;
        break;
      }
      default: {
        const _never: never = reservation.status;
        return { ok: false, error: `Status inválido: ${String(_never)}` };
      }
    }

    const hasPendingSinal = pendingEntries.some((entry) => entry.kind === "sinal");
    if ((wasPendingDeposit || hasPendingSinal) && targetReservation.depositExternalReference) {
      await cancelItauCob(targetReservation.depositExternalReference);
    }

    for (const entry of pendingEntries) {
      await updateLedgerStatus(entry.id, "cancelled", {
        allowedCurrentStatuses: ["pending"],
      });
    }

    return { ok: true, reservation: targetReservation };
  });
}

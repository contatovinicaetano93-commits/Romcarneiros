import {
  ensureStoreReady,
  getReservation,
  listLedgerEntries,
  updateLedgerStatus,
  updateReservation,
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
  const reservation = getReservation(id);
  if (!reservation) return { ok: false, error: "Reserva não encontrada." };

  switch (reservation.status) {
    case "cancelled":
      return { ok: false, error: "Esta reserva já está cancelada." };
    case "pending_deposit":
    case "confirmed":
    case "completed":
    case "no_show":
      break;
    default: {
      const _never: never = reservation.status;
      return { ok: false, error: `Status inválido: ${String(_never)}` };
    }
  }

  const reason = options?.reason?.trim();
  const wasCompleted = reservation.status === "completed";
  const cancelNote = reason
    ? `Cancelada no painel — ${reason}`
    : wasCompleted
      ? "Cancelada no painel (estava concluída) — pagamentos pagos ficam no Caixa"
      : "Cancelada no painel";
  const notes = reservation.notes?.includes("Cancelada no painel")
    ? reservation.notes
    : [reservation.notes, cancelNote].filter(Boolean).join(" — ");

  const updated = await updateReservation(id, { status: "cancelled", notes });
  if (!updated) return { ok: false, error: "Não foi possível cancelar." };

  for (const entry of listLedgerEntries()) {
    if (entry.reservationId !== id) continue;
    if (entry.status !== "pending") continue;
    await updateLedgerStatus(entry.id, "cancelled");
  }

  return { ok: true, reservation: updated };
}

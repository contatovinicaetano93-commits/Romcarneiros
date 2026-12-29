import {
  ensureStoreReady,
  getReservation,
  listLedgerEntries,
  updateLedgerStatus,
  updateReservation,
} from "@/lib/store";
import type { Reservation } from "@/lib/types";

export type MarkNoShowResult =
  | { ok: true; reservation: Reservation }
  | { ok: false; error: string };

/**
 * Marca falta: libera o horário, mantém o sinal pago no caixa e cancela o restante pendente.
 * O sinal não é reembolsável.
 */
export async function markReservationNoShow(reservationId: string): Promise<MarkNoShowResult> {
  const id = reservationId.trim();
  if (!id) return { ok: false, error: "Reserva inválida." };

  await ensureStoreReady();
  const reservation = getReservation(id);
  if (!reservation) return { ok: false, error: "Reserva não encontrada." };

  switch (reservation.status) {
    case "confirmed":
      break;
    case "pending_deposit":
      return {
        ok: false,
        error: "Esta ficha ainda não está confirmada. Cancele se a cliente não pagou o sinal.",
      };
    case "completed":
      return { ok: false, error: "Esta cliente já foi atendida." };
    case "cancelled":
      return { ok: false, error: "Esta reserva já está cancelada." };
    case "no_show":
      return { ok: false, error: "Esta falta já estava marcada." };
    default: {
      const _never: never = reservation.status;
      return { ok: false, error: `Status inválido: ${String(_never)}` };
    }
  }

  const notes = reservation.notes?.includes("Falta marcada no painel")
    ? reservation.notes
    : [reservation.notes, "Falta marcada no painel — sinal não reembolsável"]
        .filter(Boolean)
        .join(" — ");

  const updated = await updateReservation(id, { status: "no_show", notes });
  if (!updated) return { ok: false, error: "Não foi possível marcar a falta." };

  for (const entry of listLedgerEntries()) {
    if (entry.reservationId !== id) continue;
    if (entry.status !== "pending") continue;
    await updateLedgerStatus(entry.id, "cancelled");
  }

  return { ok: true, reservation: updated };
}

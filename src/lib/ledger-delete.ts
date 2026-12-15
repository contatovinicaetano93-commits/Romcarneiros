import type { LedgerEntry, ReservationStatus } from "@/lib/types";

function isActiveReservationStatus(status: ReservationStatus): boolean {
  switch (status) {
    case "pending_deposit":
    case "confirmed":
    case "completed":
      return true;
    case "cancelled":
    case "no_show":
      return false;
    default: {
      const _never: never = status;
      return _never;
    }
  }
}

/**
 * Lançamentos que Amanda pode apagar no Caixa.
 * - Nunca PIX Conta (pago ou pendente) — confirmação Itaú usa essa linha.
 * - Nunca pago/estornado.
 * - Pendente só se a reserva não estiver ativa (cancele a ficha antes).
 * - Falhou/cancelado: limpeza ok.
 */
export function ledgerDeleteBlockedReason(
  entry: LedgerEntry,
  reservationStatus?: ReservationStatus | null,
): string | null {
  if (entry.channel === "pix_conta") {
    return "PIX Conta (Itaú) não pode ser apagado. Cancele a reserva se precisar liberar o horário.";
  }

  if (entry.kind === "sinal" && reservationStatus === "pending_deposit") {
    return "Sinal de reserva aguardando pagamento — cancele a reserva em Clientes/Agenda primeiro.";
  }

  switch (entry.status) {
    case "pending":
      if (reservationStatus != null && isActiveReservationStatus(reservationStatus)) {
        return "Lançamento pendente de reserva ativa — cancele a reserva em Clientes/Agenda primeiro.";
      }
      return null;
    case "failed":
    case "cancelled":
      return null;
    case "paid":
      return "Lançamento pago — use editar ou cancele a reserva se precisar ajustar.";
    case "refunded":
      return "Lançamento estornado — não apaga.";
    default: {
      const _never: never = entry.status;
      return `Status inválido: ${String(_never)}`;
    }
  }
}

export function canDeleteLedgerEntryView(
  entry: LedgerEntry,
  reservationStatus?: ReservationStatus | null,
): boolean {
  return ledgerDeleteBlockedReason(entry, reservationStatus) == null;
}

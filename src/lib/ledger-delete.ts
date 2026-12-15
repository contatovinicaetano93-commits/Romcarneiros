import type { LedgerEntry } from "@/lib/types";

/**
 * Lançamentos que Amanda pode apagar no Caixa:
 * pendente / falhou / cancelado — nunca PIX Conta já pago.
 */
export function ledgerDeleteBlockedReason(entry: LedgerEntry): string | null {
  if (entry.channel === "pix_conta" && entry.status === "paid") {
    return "PIX Conta pago não pode ser apagado.";
  }
  switch (entry.status) {
    case "pending":
    case "failed":
    case "cancelled":
      return null;
    case "paid":
      return "Lançamento pago — use editar/cancelar reserva se precisar ajustar.";
    case "refunded":
      return "Lançamento estornado — não apaga.";
    default: {
      const _never: never = entry.status;
      return `Status inválido: ${String(_never)}`;
    }
  }
}

export function canDeleteLedgerEntryView(entry: LedgerEntry): boolean {
  return ledgerDeleteBlockedReason(entry) == null;
}

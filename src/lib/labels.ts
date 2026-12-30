import type { PaymentChannel, PaymentKind, PaymentStatus, ReservationStatus } from "./types";

export const RESERVATION_STATUS_LABEL: Record<ReservationStatus, string> = {
  pending_deposit: "Pré-reserva — aguardando pagamento",
  confirmed: "Confirmada",
  cancelled: "Cancelada",
  completed: "Concluída",
  no_show: "Falta",
};

export const PAYMENT_KIND_LABEL: Record<PaymentKind, string> = {
  sinal: "Sinal 30%",
  restante: "Restante (local)",
};

export const PAYMENT_CHANNEL_LABEL: Record<PaymentChannel, string> = {
  pix_conta: "PIX Conta (chave Itaú)",
  pix_rede: "PIX Maquininha Rede",
  card_machine: "Crédito/Débito máquina",
  manual: "Manual",
  paypal: "PayPal (USD)",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: "Pendente",
  paid: "Pago",
  failed: "Falhou",
  refunded: "Estornado",
  cancelled: "Cancelado",
};

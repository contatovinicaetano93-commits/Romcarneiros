export type ServiceCategory = "cabelo" | "barbearia" | "rosto" | "unhas";

export type Service = {
  id: string;
  slug: string;
  name: string;
  category: ServiceCategory;
  description: string;
  priceCents: number | null;
  durationMinutes: number | null;
  active: boolean;
};

export type ReservationStatus =
  | "pending_deposit"
  | "confirmed"
  | "cancelled"
  | "completed"
  | "no_show";

/** Alocação de um serviço da reserva a um profissional (sequência no tempo). */
export type ServiceAssignment = {
  serviceId: string;
  professionalId: string;
  startTime: string;
  endTime: string;
};

export type Reservation = {
  id: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  serviceIds: string[];
  date: string;
  startTime: string;
  status: ReservationStatus;
  depositCents: number;
  totalCents: number | null;
  /** Snapshot do preço cobrado por serviço na criação da ficha (evita divergir após reajuste). */
  servicePricesCents?: Record<string, number | null>;
  /** Referência externa Itaú do sinal (ex.: res_xxx_sinal). */
  depositExternalReference?: string;
  /** PIX copia e cola do sinal, para reenviar no WhatsApp. */
  depositPaymentUrl?: string;
  /** Quem faz cada serviço e em qual faixa (orquestração na criação). */
  assignments?: ServiceAssignment[];
  /**
   * Preferência pedida na criação. `null` = sem preferência.
   * Ausente em fichas antigas.
   */
  professionalPreferenceByService?: Record<string, string | null>;
  /** Hash do token do navegador que criou a pré-reserva do site. */
  bookingTokenHash?: string;
  /** Validade da cobrança PIX gravada na criação. Ausente = regra antiga de 1h. */
  pixExpirationSeconds?: number;
  notes?: string;
  createdAt: string;
  /** Quando o e-mail de confirmação foi aceito pelo envio. */
  confirmationEmailSentAt?: string;
  /** Quando o e-mail de pagamento não realizado foi aceito pelo envio. */
  unpaidEmailSentAt?: string;
  /** E-mail que falhou no envio e aguarda nova tentativa do cron. */
  failedEmail?: FailedReservationEmail | null;
};

export type FailedReservationEmail = {
  kind: "confirmation" | "unpaid" | "reschedule";
  failedAt: string;
  attempts: number;
  variant?: "deposit" | "pay_on_day" | "paid_in_full";
  paidUsd?: string;
  previousDate?: string;
  previousStartTime?: string;
};

/** Tipo do lançamento no Caixa — sinal online ou restante no local. */
export type PaymentKind = "sinal" | "restante";

/**
 * Canais / 3 fontes de entrada:
 * - pix_conta: PIX via chave/API Conta Digital Itaú (BKL)
 * - pix_rede: PIX na maquininha Rede
 * - card_machine: crédito/débito na máquina (baixa manual + extrato diário)
 * - manual: ajuste operacional
 */
export type PaymentChannel = "pix_conta" | "pix_rede" | "card_machine" | "manual" | "paypal";

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded" | "cancelled";

/**
 * Lançamento de caixa (ledger).
 * Sinal e restante liquidam na mesma Conta Digital Itaú;
 * `externalReference` separa os dois na conciliação.
 */
export type LedgerEntry = {
  id: string;
  reservationId: string;
  kind: PaymentKind;
  channel: PaymentChannel;
  status: PaymentStatus;
  amountCents: number;
  externalReference: string;
  providerPaymentId: string | null;
  nsu: string | null;
  paidAt: string | null;
  /** Preenchido quando a linha bate com o extrato diário Itaú. */
  reconciledAt: string | null;
  createdAt: string;
};

export type ExtractRow = {
  date: string | null;
  amountCents: number;
  nsu: string | null;
  externalReference: string | null;
  /** Fonte do extrato: pix_conta | pix_rede | credito | debito | card */
  source: string | null;
  raw: string;
};

export type ExtractMatchStatus = "matched" | "unmatched" | "already_reconciled";

export type ExtractMatchResult = {
  row: ExtractRow;
  status: ExtractMatchStatus;
  ledgerEntryId: string | null;
  message: string;
};

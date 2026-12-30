import type { PaymentChannel, PaymentKind } from "@/lib/types";

export type CreateChargeInput = {
  reservationId: string;
  kind: PaymentKind;
  channel: PaymentChannel;
  amountCents: number;
  customerName: string;
  customerPhone: string;
  /** txid PIX (26–35 [a-zA-Z0-9]) ou referência de ledger. */
  externalReference: string;
  /** Validade da cob em segundos. Sem isso, o cliente Itaú usa o prazo da ficha ou 1h. */
  expirationSeconds?: number;
};

export type CreateChargeResult = {
  providerPaymentId: string;
  /** Copia-e-cola / URL do QR quando a API estiver ligada. */
  paymentUrl: string | null;
  externalReference: string;
  /** true se a cobrança foi criada de fato na API (não stub). */
  live: boolean;
};

export type PaymentProvider = {
  id: "itau" | "rede";
  isConfigured: () => boolean;
  createCharge: (input: CreateChargeInput) => Promise<CreateChargeResult>;
};

/** Gera txid válido BACEN/Itaú: 26–35 caracteres alfanuméricos. */
export function toPixTxid(reservationId: string, kind: PaymentKind): string {
  const core = reservationId.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const suffix = kind === "sinal" ? "SINAL" : "REST";
  let txid = `${core}${suffix}`;
  if (txid.length < 26) txid = txid.padEnd(26, "0");
  if (txid.length > 35) txid = txid.slice(0, 35);
  return txid;
}

export function depositExternalReference(reservationId: string): string {
  return toPixTxid(reservationId, "sinal");
}

export function balanceExternalReference(reservationId: string): string {
  return toPixTxid(reservationId, "restante");
}

import { createItauCharge, isItauConfigured, itauProvider } from "@/lib/payments/itau/client";
import { createRedePixCharge, isRedeConfigured, redeProvider } from "@/lib/payments/rede/client";
import type { CreateChargeInput, CreateChargeResult, PaymentProvider } from "@/lib/payments/types";

export const paymentProviders = {
  itau: itauProvider,
  rede: redeProvider,
} as const;

/** Provedor default do sinal: PIX Conta Digital Itaú (BKL). */
export const paymentProvider: PaymentProvider = itauProvider;

export function isPaymentsConfigured(): boolean {
  return isItauConfigured() || isRedeConfigured();
}

export async function createCharge(input: CreateChargeInput): Promise<CreateChargeResult> {
  if (input.channel === "pix_rede") {
    return createRedePixCharge(input);
  }
  return createItauCharge({ ...input, channel: "pix_conta" });
}

export {
  balanceExternalReference,
  depositExternalReference,
  toPixTxid,
} from "@/lib/payments/types";

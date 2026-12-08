import type { CreateChargeInput, CreateChargeResult, PaymentProvider } from "@/lib/payments/types";

/**
 * Cliente PIX Maquininha Rede.
 * Client ID operacional: REDE_CLIENT_ID (env).
 * Criação de cobrança PIX na Rede fica pronta para plugar a API e.Rede
 * quando o time de implantação liberar o contrato de endpoints.
 */
export function isRedeConfigured(): boolean {
  return Boolean(process.env.REDE_CLIENT_ID && process.env.REDE_CLIENT_SECRET);
}

export async function createRedePixCharge(input: CreateChargeInput): Promise<CreateChargeResult> {
  if (!isRedeConfigured() || input.amountCents <= 0) {
    return {
      providerPaymentId: `rede_stub_${input.kind}_${Date.now()}`,
      paymentUrl: null,
      externalReference: input.externalReference,
      live: false,
    };
  }

  // Placeholder: quando a API Rede PIX estiver liberada, chamar aqui com
  // REDE_API_BASE_URL + OAuth (REDE_CLIENT_ID / REDE_CLIENT_SECRET).
  console.info("[rede pix] cobrança registrada localmente; API live ainda não ligada", {
    externalReference: input.externalReference,
    amountCents: input.amountCents,
  });

  return {
    providerPaymentId: `rede_pending_${input.externalReference}`,
    paymentUrl: null,
    externalReference: input.externalReference,
    live: false,
  };
}

export const redeProvider: PaymentProvider = {
  id: "rede",
  isConfigured: isRedeConfigured,
  createCharge: createRedePixCharge,
};

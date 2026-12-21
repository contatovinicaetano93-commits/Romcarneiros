import { OPERATION } from "@/lib/constants";
import { depositFromTotalCents, sumServicesTotalCents } from "@/lib/pricing";

export type InternationalPaymentType = "DEPOSIT" | "FULL_SERVICE";

export type UsdQuote = {
  paymentType: InternationalPaymentType;
  totalBrlCents: number;
  chargeBrlCents: number;
  amountUsd: string;
  amountUsdCents: number;
  brlPerUsd: number;
};

export function paypalBrlPerUsd(): number | null {
  const raw = process.env.PAYPAL_BRL_PER_USD?.trim();
  if (!raw) return null;
  const value = Number(raw.replace(",", "."));
  if (!Number.isFinite(value) || value <= 0) return null;
  return value;
}

export function brlCentsToUsdCents(brlCents: number, brlPerUsd: number): number {
  return Math.max(1, Math.round(brlCents / brlPerUsd));
}

export function usdCentsToAmount(usdCents: number): string {
  return (usdCents / 100).toFixed(2);
}

export function normalizeUsdAmount(value: string | null | undefined): string | null {
  if (!value) return null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return amount.toFixed(2);
}

export function quoteInternationalCharge(input: {
  serviceIds: string[];
  date: string;
  paymentType: InternationalPaymentType;
}): { ok: true; quote: UsdQuote } | { ok: false; error: string } {
  const brlPerUsd = paypalBrlPerUsd();
  if (brlPerUsd == null) {
    return { ok: false, error: "Checkout internacional ainda não está configurado." };
  }

  const totalBrlCents = sumServicesTotalCents(input.serviceIds, input.date);
  if (totalBrlCents == null || totalBrlCents <= 0) {
    return { ok: false, error: "Preços indisponíveis para estes serviços." };
  }
  let chargeBrlCents = totalBrlCents;
  switch (input.paymentType) {
    case "DEPOSIT":
      chargeBrlCents = depositFromTotalCents(totalBrlCents);
      break;
    case "FULL_SERVICE":
      chargeBrlCents = totalBrlCents;
      break;
    default: {
      const _never: never = input.paymentType;
      return { ok: false, error: `Tipo inválido: ${String(_never)}` };
    }
  }

  if (chargeBrlCents <= 0) {
    return { ok: false, error: "Não foi possível calcular o valor em dólar." };
  }

  const amountUsdCents = brlCentsToUsdCents(chargeBrlCents, brlPerUsd);
  return {
    ok: true,
    quote: {
      paymentType: input.paymentType,
      totalBrlCents,
      chargeBrlCents,
      amountUsdCents,
      amountUsd: usdCentsToAmount(amountUsdCents),
      brlPerUsd,
    },
  };
}

export function depositPercentLabel(): string {
  return `${OPERATION.depositPercent}%`;
}

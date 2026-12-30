import { hasItauMtls, itauFetch } from "@/lib/payments/itau/mtls";
import type { CreateChargeInput, CreateChargeResult, PaymentProvider } from "@/lib/payments/types";

const DEFAULT_TOKEN_URL = "https://sts.itau.com.br/api/oauth/token";
const DEFAULT_API_BASE = "https://secure.api.cloud.itau.com.br";

/**
 * Cliente PIX Conta Digital Itaú.
 * Credenciais via env — nunca commitadas.
 * mTLS: ITAU_CERT_PEM + ITAU_KEY_PEM (certificado dinâmico).
 */
export function isItauConfigured(): boolean {
  return Boolean(
    process.env.ITAU_CLIENT_ID &&
      process.env.ITAU_CLIENT_SECRET &&
      process.env.ITAU_PIX_KEY &&
      hasItauMtls(),
  );
}

let tokenCache: { value: string; expiresAt: number } | null = null;
let tokenInFlight: Promise<string> | null = null;

function clearAccessToken(): void {
  tokenCache = null;
}

async function requestAccessToken(): Promise<string> {
  const clientId = process.env.ITAU_CLIENT_ID!;
  const clientSecret = process.env.ITAU_CLIENT_SECRET!;
  const tokenUrl = process.env.ITAU_TOKEN_URL || DEFAULT_TOKEN_URL;

  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: clientId,
    client_secret: clientSecret,
  });

  const response = await itauFetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`Itaú token falhou (${response.status}): ${text.slice(0, 200)}`);
  }

  const json = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new Error("Itaú token sem access_token");
  const expiresInSec = Number(json.expires_in);
  tokenCache = {
    value: json.access_token,
    expiresAt: Date.now() + (Number.isFinite(expiresInSec) && expiresInSec > 0 ? expiresInSec : 300) * 1000,
  };
  return json.access_token;
}

async function getAccessToken(): Promise<string> {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 30_000) {
    return tokenCache.value;
  }
  if (tokenInFlight) return tokenInFlight;

  tokenInFlight = requestAccessToken()
    .catch((error) => {
      if (tokenCache && tokenCache.expiresAt > Date.now()) {
        return tokenCache.value;
      }
      throw error;
    })
    .finally(() => {
      tokenInFlight = null;
    });
  return tokenInFlight;
}

async function itauAuthorizedFetch(
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: string } = {},
): Promise<Response> {
  const send = async () => {
    const token = await getAccessToken();
    return itauFetch(url, {
      ...init,
      headers: {
        ...init.headers,
        Authorization: `Bearer ${token}`,
      },
    });
  };

  const first = await send();
  if (first.status !== 401 && first.status !== 403) return first;
  clearAccessToken();
  return send();
}

function cobPathFor(txid: string): string {
  const base = (process.env.ITAU_API_BASE_URL || DEFAULT_API_BASE).replace(/\/$/, "");
  const cobBase = (process.env.ITAU_PIX_COB_PATH || "/pix_recebimentos/v2/cob").replace(/\/$/, "");
  return `${base}${cobBase}/${encodeURIComponent(txid)}`;
}

export type ItauCobStatus = {
  txid: string;
  status: string;
  paid: boolean;
  amountCents: number | null;
  paidAt: string | null;
  endToEndId: string | null;
};

export type ItauDepositProof =
  | { state: "paid"; cob: ItauCobStatus }
  | { state: "unpaid"; cob: ItauCobStatus }
  | { state: "short"; cob: ItauCobStatus }
  | { state: "unknown" };

/**
 * Prova de pagamento no Itaú. Só `paid` autoriza confirmar a reserva.
 * Consulta falhou, valor ausente ou valor menor que o sinal não confirmam.
 */
export async function proveItauDepositPaid(
  txid: string,
  expectedCents: number,
): Promise<ItauDepositProof> {
  const cob = await getItauCobStatus(txid);
  if (!cob) return { state: "unknown" };
  if (!cob.paid) return { state: "unpaid", cob };
  if (cob.amountCents == null || cob.amountCents < expectedCents) {
    console.error("[itau cob] paga, mas o valor não cobre o sinal", txid, cob.amountCents, expectedCents);
    return { state: "short", cob };
  }
  return { state: "paid", cob };
}

/**
 * Consulta cobrança imediata (GET cob/{txid}) — usado para confirmar pagamento
 * quando o webhook atrasa ou falha (ex.: mTLS de entrada no Vercel).
 */
export async function getItauCobStatus(txid: string): Promise<ItauCobStatus | null> {
  if (!isItauConfigured() || !txid) return null;

  try {
    const response = await itauAuthorizedFetch(cobPathFor(txid), {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      console.error("[itau cob get]", response.status, text.slice(0, 300));
      return null;
    }

    const json = (await response.json()) as {
      txid?: string;
      status?: string;
      valor?: { original?: string };
      pix?: Array<{
        endToEndId?: string;
        endToEndid?: string;
        valor?: string;
        horario?: string;
      }>;
    };

    const paid = (json.status || "").toUpperCase() === "CONCLUIDA";
    const pix = json.pix?.[0];
    const valorRaw = pix?.valor || json.valor?.original;
    const valor = valorRaw ? Number(String(valorRaw).replace(",", ".")) : NaN;

    return {
      txid: json.txid || txid,
      status: json.status || "DESCONHECIDO",
      paid,
      amountCents: Number.isFinite(valor) ? Math.round(valor * 100) : null,
      paidAt: pix?.horario || null,
      endToEndId: pix?.endToEndId || pix?.endToEndid || null,
    };
  } catch (error) {
    console.error("[itau cob get]", error);
    return null;
  }
}

/**
 * Cria cobrança PIX imediata (cob) com txid = externalReference.
 * Endpoint configurável — path padrão alinhado ao produto PIX Recebimentos.
 */
export async function createItauCharge(input: CreateChargeInput): Promise<CreateChargeResult> {
  if (!isItauConfigured()) {
    return {
      providerPaymentId: `itau_stub_${input.kind}_${Date.now()}`,
      paymentUrl: null,
      externalReference: input.externalReference,
      live: false,
    };
  }

  if (input.amountCents <= 0) {
    return {
      providerPaymentId: `itau_pending_${input.externalReference}`,
      paymentUrl: null,
      externalReference: input.externalReference,
      live: false,
    };
  }

  try {
    const pixKey = process.env.ITAU_PIX_KEY!;
    const valor = (input.amountCents / 100).toFixed(2);
    const txid = input.externalReference;

    const response = await itauAuthorizedFetch(cobPathFor(txid), {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        calendario: {
          expiracao:
            input.expirationSeconds && input.expirationSeconds > 0
              ? input.expirationSeconds
              : Number(process.env.ITAU_PIX_EXPIRACAO_SEGUNDOS || 3600),
        },
        valor: { original: valor },
        chave: pixKey,
        solicitacaoPagador: `Rom Carneiros — ${input.kind} ${input.customerName}`.slice(0, 140),
        infoAdicionais: [
          { nome: "reserva", valor: input.reservationId },
          { nome: "tipo", valor: input.kind },
        ],
      }),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      console.error("[itau cob]", response.status, text.slice(0, 500));
      return {
        providerPaymentId: `itau_error_${Date.now()}`,
        paymentUrl: null,
        externalReference: input.externalReference,
        live: false,
      };
    }

    const json = (await response.json()) as {
      txid?: string;
      pixCopiaECola?: string;
      location?: string;
      loc?: { location?: string };
    };

    void ensureItauWebhookRegistered().catch((error) => {
      console.error("[itau webhook]", error);
    });

    return {
      providerPaymentId: json.txid || txid,
      paymentUrl: json.pixCopiaECola || json.location || json.loc?.location || null,
      externalReference: input.externalReference,
      live: true,
    };
  } catch (error) {
    console.error("[itau cob]", error);
    return {
      providerPaymentId: `itau_error_${Date.now()}`,
      paymentUrl: null,
      externalReference: input.externalReference,
      live: false,
    };
  }
}

function webhookPathFor(pixKey: string): string {
  const base = (process.env.ITAU_API_BASE_URL || DEFAULT_API_BASE).replace(/\/$/, "");
  return `${base}/pix_recebimentos/v2/webhook/${encodeURIComponent(pixKey)}`;
}

/** URL cadastrada no Itaú, sem `/pix`. O banco acrescenta esse sufixo ao notificar. */
export function itauWebhookRegisterUrl(): string {
  const explicit = process.env.ITAU_WEBHOOK_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  return "https://www.romcarneiros.com.br/api/webhooks/itau";
}

let lastWebhookOkAt = 0;
const WEBHOOK_RECHECK_MS = 10 * 60 * 1000;

export async function ensureItauWebhookRegistered(): Promise<{
  ok: boolean;
  webhookUrl: string;
  currentUrl?: string | null;
  error?: string;
}> {
  const webhookUrl = itauWebhookRegisterUrl();
  if (!isItauConfigured()) {
    return { ok: false, webhookUrl, error: "Itaú não configurado" };
  }
  if (Date.now() - lastWebhookOkAt < WEBHOOK_RECHECK_MS) {
    return { ok: true, webhookUrl, currentUrl: webhookUrl };
  }

  try {
    const pixKey = process.env.ITAU_PIX_KEY!;
    const endpoint = webhookPathFor(pixKey);
    const current = await itauAuthorizedFetch(endpoint, {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
    });

    let currentUrl: string | null = null;
    if (current.ok) {
      const json = (await current.json()) as { webhookUrl?: string };
      currentUrl = json.webhookUrl?.replace(/\/$/, "") ?? null;
      if (currentUrl === webhookUrl) {
        lastWebhookOkAt = Date.now();
        return { ok: true, webhookUrl, currentUrl };
      }
    } else if (current.status !== 404) {
      const text = await current.text().catch(() => "");
      console.error("[itau webhook get]", current.status, text.slice(0, 300));
    }

    const saved = await itauAuthorizedFetch(endpoint, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ webhookUrl }),
    });

    if (!saved.ok) {
      const text = await saved.text().catch(() => "");
      console.error("[itau webhook put]", saved.status, text.slice(0, 400));
      return {
        ok: false,
        webhookUrl,
        currentUrl,
        error: `Itaú recusou o cadastro do webhook (${saved.status})`,
      };
    }

    console.info("[itau webhook] cadastrado", webhookUrl);
    lastWebhookOkAt = Date.now();
    return { ok: true, webhookUrl, currentUrl };
  } catch (error) {
    console.error("[itau webhook]", error);
    return {
      ok: false,
      webhookUrl,
      error: error instanceof Error ? error.message : "falha ao cadastrar webhook",
    };
  }
}

export const itauProvider: PaymentProvider = {
  id: "itau",
  isConfigured: isItauConfigured,
  createCharge: createItauCharge,
};

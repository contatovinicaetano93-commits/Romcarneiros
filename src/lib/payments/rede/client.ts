import type { CreateChargeInput, CreateChargeResult, PaymentProvider } from "@/lib/payments/types";

/**
 * Cliente Rede (e.Rede PIX + Gestão de Vendas).
 *
 * Env:
 * - REDE_CLIENT_ID / REDE_CLIENT_SECRET — OAuth client credentials
 * - REDE_API_BASE_URL — default produção https://api.userede.com.br/redelabs
 * - REDE_OAUTH_URL — default {base}/oauth2/token
 * - REDE_PV — número do PV (parentCompanyNumber / companyNumber)
 * - REDE_MERCHANT_ID — filiação e.Rede (opcional; usa REDE_PV se vazio)
 */

export type RedeSaleRow = {
  date: string | null;
  amountCents: number;
  nsu: string | null;
  tid: string | null;
  modality: string | null;
  status: string | null;
  raw: unknown;
};

function redeBaseUrl(): string {
  return (
    process.env.REDE_API_BASE_URL?.trim() ||
    "https://api.userede.com.br/redelabs"
  ).replace(/\/$/, "");
}

function redeOauthUrl(): string {
  return process.env.REDE_OAUTH_URL?.trim() || `${redeBaseUrl()}/oauth2/token`;
}

function redePv(): string {
  return (process.env.REDE_PV || process.env.REDE_COMPANY_NUMBER || "").trim();
}

export function isRedeConfigured(): boolean {
  return Boolean(process.env.REDE_CLIENT_ID && process.env.REDE_CLIENT_SECRET);
}

export function isRedeSalesConfigured(): boolean {
  return isRedeConfigured() && Boolean(redePv());
}

let cachedToken: { value: string; expiresAt: number } | null = null;

async function getRedeAccessToken(): Promise<string | null> {
  const clientId = process.env.REDE_CLIENT_ID?.trim();
  const clientSecret = process.env.REDE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  if (cachedToken && cachedToken.expiresAt > Date.now() + 30_000) {
    return cachedToken.value;
  }

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const response = await fetch(redeOauthUrl(), {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });

  if (!response.ok) {
    console.error("[rede oauth] falha", response.status, await response.text().catch(() => ""));
    return null;
  }

  const json = (await response.json().catch(() => null)) as {
    access_token?: string;
    expires_in?: number;
  } | null;

  if (!json?.access_token) return null;

  const expiresInSec = Number(json.expires_in) || 1440;
  cachedToken = {
    value: json.access_token,
    expiresAt: Date.now() + expiresInSec * 1000,
  };
  return json.access_token;
}

function toCentsFromRedeAmount(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    // Rede costuma mandar centavos inteiros (ex.: 15000 = R$150,00)
    if (Number.isInteger(value)) return value;
    return Math.round(value * 100);
  }
  if (typeof value === "string" && value.trim()) {
    const cleaned = value.trim().replace(/R\$\s?/i, "").replace(/\s/g, "");
    if (cleaned.includes(",")) {
      const normalized = cleaned.replace(/\./g, "").replace(",", ".");
      const n = Number(normalized);
      return Number.isFinite(n) ? Math.round(n * 100) : null;
    }
    const n = Number(cleaned);
    if (!Number.isFinite(n)) return null;
    return Number.isInteger(n) && !cleaned.includes(".") ? n : Math.round(n * 100);
  }
  return null;
}

function pickString(obj: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return null;
}

function pickAmount(obj: Record<string, unknown>): number | null {
  for (const key of [
    "amount",
    "saleAmount",
    "grossAmount",
    "transactionAmount",
    "valor",
    "valorBruto",
  ]) {
    const cents = toCentsFromRedeAmount(obj[key]);
    if (cents != null && cents > 0) return cents;
  }

  const nested = obj.amount;
  if (nested && typeof nested === "object") {
    const record = nested as Record<string, unknown>;
    for (const key of ["value", "amount", "gross", "sale"]) {
      const cents = toCentsFromRedeAmount(record[key]);
      if (cents != null && cents > 0) return cents;
    }
  }
  return null;
}

function flattenSalesPayload(payload: unknown): Record<string, unknown>[] {
  if (!payload || typeof payload !== "object") return [];
  const root = payload as Record<string, unknown>;

  const candidates: unknown[] = [];
  if (Array.isArray(root)) candidates.push(...root);
  if (Array.isArray(root.content)) candidates.push(...root.content);
  if (Array.isArray(root.sales)) candidates.push(...root.sales);
  if (Array.isArray(root.transactions)) candidates.push(...root.transactions);

  const content = root.content;
  if (content && typeof content === "object" && !Array.isArray(content)) {
    const c = content as Record<string, unknown>;
    if (Array.isArray(c.sales)) candidates.push(...c.sales);
    if (Array.isArray(c.transactions)) candidates.push(...c.transactions);
    if (Array.isArray(c.content)) candidates.push(...c.content);
  }

  return candidates.filter(
    (item): item is Record<string, unknown> => Boolean(item) && typeof item === "object",
  );
}

export function mapRedeSaleToRow(item: Record<string, unknown>): RedeSaleRow | null {
  const amountCents = pickAmount(item);
  if (amountCents == null || amountCents <= 0) return null;

  const modality =
    pickString(item, ["modality", "modalities", "productType", "paymentMethod", "kind"]) ||
    (item.modality && typeof item.modality === "object"
      ? pickString(item.modality as Record<string, unknown>, ["type", "code", "name"])
      : null);

  return {
    date: pickString(item, [
      "saleDate",
      "transactionDate",
      "date",
      "createdAt",
      "captureDate",
    ]),
    amountCents,
    nsu: pickString(item, ["nsu", "NSU", "authorizationNsu", "hostNsu"]),
    tid: pickString(item, ["tid", "transactionId", "id"]),
    modality,
    status: pickString(item, ["status", "saleStatus"]),
    raw: item,
  };
}

/**
 * Busca vendas do dia (crédito/débito/PIX máquina) na Gestão de Vendas.
 */
export async function fetchRedeDailySales(dateIso: string): Promise<{
  ok: boolean;
  live: boolean;
  rows: RedeSaleRow[];
  error?: string;
}> {
  if (!isRedeSalesConfigured()) {
    return {
      ok: false,
      live: false,
      rows: [],
      error: "Configure REDE_CLIENT_ID, REDE_CLIENT_SECRET e REDE_PV",
    };
  }

  const token = await getRedeAccessToken();
  if (!token) {
    return { ok: false, live: false, rows: [], error: "Falha no OAuth Rede" };
  }

  const pv = redePv();
  const url = new URL(`${redeBaseUrl()}/merchant-statement/v1/sales`);
  url.searchParams.set("parentCompanyNumber", pv);
  url.searchParams.set("startDate", dateIso);
  url.searchParams.set("endDate", dateIso);
  url.searchParams.set("size", "100");

  const response = await fetch(url.toString(), {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    console.error("[rede sales]", response.status, body.slice(0, 500));
    return {
      ok: false,
      live: true,
      rows: [],
      error: `Rede vendas HTTP ${response.status}`,
    };
  }

  const payload = await response.json().catch(() => null);
  const rows = flattenSalesPayload(payload)
    .map(mapRedeSaleToRow)
    .filter((row): row is RedeSaleRow => Boolean(row));

  return { ok: true, live: true, rows };
}

/**
 * Cria cobrança PIX via e.Rede (QR API) — útil se o restante for gerado pelo painel.
 * PIX digitado só na maquininha física entra pela Gestão de Vendas / extrato.
 */
export async function createRedePixCharge(input: CreateChargeInput): Promise<CreateChargeResult> {
  if (!isRedeConfigured() || input.amountCents <= 0) {
    return {
      providerPaymentId: `rede_stub_${input.kind}_${Date.now()}`,
      paymentUrl: null,
      externalReference: input.externalReference,
      live: false,
    };
  }

  const token = await getRedeAccessToken();
  const merchantId = (process.env.REDE_MERCHANT_ID || redePv()).trim();

  if (!token || !merchantId) {
    console.info("[rede pix] OAuth/PV incompleto — cobrança local", {
      externalReference: input.externalReference,
    });
    return {
      providerPaymentId: `rede_pending_${input.externalReference}`,
      paymentUrl: null,
      externalReference: input.externalReference,
      live: false,
    };
  }

  const expiration = new Date(Date.now() + 60 * 60 * 1000);
  const expirationLocal = expiration.toISOString().slice(0, 19);

  const response = await fetch(`${redeBaseUrl()}/erede/v2/transactions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      kind: "Pix",
      reference: input.externalReference.slice(0, 50),
      amount: input.amountCents,
      qrCode: {
        dateTimeExpiration: expirationLocal,
      },
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    console.error("[rede pix create]", response.status, body.slice(0, 500));
    return {
      providerPaymentId: `rede_pending_${input.externalReference}`,
      paymentUrl: null,
      externalReference: input.externalReference,
      live: false,
    };
  }

  const json = (await response.json().catch(() => null)) as {
    tid?: string;
    reference?: string;
    qrCodeResponse?: { qrCodeData?: string };
  } | null;

  return {
    providerPaymentId: json?.tid || `rede_${input.externalReference}`,
    paymentUrl: json?.qrCodeResponse?.qrCodeData || null,
    externalReference: json?.reference || input.externalReference,
    live: true,
  };
}

export async function getRedeTransactionByTid(tid: string): Promise<{
  amountCents: number | null;
  nsu: string | null;
  reference: string | null;
  status: string | null;
} | null> {
  if (!isRedeConfigured() || !tid.trim()) return null;
  const token = await getRedeAccessToken();
  if (!token) return null;

  const response = await fetch(
    `${redeBaseUrl()}/erede/v1/transactions/${encodeURIComponent(tid)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      cache: "no-store",
    },
  );

  if (!response.ok) return null;
  const json = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!json) return null;

  return {
    amountCents: pickAmount(json),
    nsu: pickString(json, ["nsu", "NSU"]),
    reference: pickString(json, ["reference", "orderId"]),
    status: pickString(json, ["status", "returnCode"]),
  };
}

export const redeProvider: PaymentProvider = {
  id: "rede",
  isConfigured: isRedeConfigured,
  createCharge: createRedePixCharge,
};

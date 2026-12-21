import "server-only";
import { paypalBrlPerUsd } from "@/lib/paypal/money";

type PayPalEnv = "sandbox" | "live";

type TokenCache = {
  accessToken: string;
  expiresAtMs: number;
};

let tokenCache: TokenCache | null = null;

export function paypalEnv(): PayPalEnv {
  return process.env.PAYPAL_ENV?.trim() === "live" ? "live" : "sandbox";
}

export function paypalApiBase(): string {
  return paypalEnv() === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";
}

export function isPayPalConfigured(): boolean {
  return Boolean(
    process.env.PAYPAL_CLIENT_ID?.trim() &&
      process.env.PAYPAL_CLIENT_SECRET?.trim() &&
      paypalBrlPerUsd() != null,
  );
}

async function getAccessToken(): Promise<string> {
  const now = Date.now();
  if (tokenCache && tokenCache.expiresAtMs > now + 30_000) {
    return tokenCache.accessToken;
  }

  const clientId = process.env.PAYPAL_CLIENT_ID?.trim();
  const secret = process.env.PAYPAL_CLIENT_SECRET?.trim();
  if (!clientId || !secret) {
    throw new Error("PayPal não configurado.");
  }

  const auth = Buffer.from(`${clientId}:${secret}`).toString("base64");
  const response = await fetch(`${paypalApiBase()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });

  const json = (await response.json().catch(() => null)) as {
    access_token?: string;
    expires_in?: number;
  } | null;

  if (!response.ok || !json?.access_token) {
    throw new Error("Não foi possível autenticar no PayPal.");
  }

  tokenCache = {
    accessToken: json.access_token,
    expiresAtMs: now + Math.max(60, json.expires_in ?? 300) * 1000,
  };
  return json.access_token;
}

async function paypalFetch(path: string, init?: RequestInit): Promise<Response> {
  const token = await getAccessToken();
  return fetch(`${paypalApiBase()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
}

export async function createPayPalOrder(input: {
  internalOrderId: string;
  amountUsd: string;
  description: string;
}): Promise<{ orderId: string; raw: unknown }> {
  const response = await paypalFetch("/v2/checkout/orders", {
    method: "POST",
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          custom_id: input.internalOrderId,
          description: input.description.slice(0, 120),
          amount: {
            currency_code: "USD",
            value: input.amountUsd,
          },
        },
      ],
    }),
  });

  const raw = await response.json().catch(() => null);
  const orderId =
    raw && typeof raw === "object" && "id" in raw && typeof raw.id === "string" ? raw.id : "";
  if (!response.ok || !orderId) {
    throw new Error("PayPal não criou o pedido.");
  }
  return { orderId, raw };
}

export type PayPalCaptureResult = {
  status: string;
  captureId: string | null;
  currency: string | null;
  amountUsd: string | null;
  payerEmail: string | null;
  customId: string | null;
  raw: unknown;
};

function readCapture(raw: unknown): PayPalCaptureResult {
  const root = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const status = typeof root.status === "string" ? root.status : "";
  const payer =
    root.payer && typeof root.payer === "object"
      ? (root.payer as Record<string, unknown>)
      : null;
  const units = Array.isArray(root.purchase_units) ? root.purchase_units : [];
  const unit = units[0] && typeof units[0] === "object" ? (units[0] as Record<string, unknown>) : {};
  const payments =
    unit.payments && typeof unit.payments === "object"
      ? (unit.payments as Record<string, unknown>)
      : {};
  const captures = Array.isArray(payments.captures) ? payments.captures : [];
  const capture =
    captures[0] && typeof captures[0] === "object"
      ? (captures[0] as Record<string, unknown>)
      : {};
  const amount =
    capture.amount && typeof capture.amount === "object"
      ? (capture.amount as Record<string, unknown>)
      : {};

  return {
    status: typeof capture.status === "string" ? capture.status : status,
    captureId: typeof capture.id === "string" ? capture.id : null,
    currency: typeof amount.currency_code === "string" ? amount.currency_code : null,
    amountUsd: typeof amount.value === "string" ? amount.value : null,
    payerEmail: typeof payer?.email_address === "string" ? payer.email_address : null,
    customId: typeof capture.custom_id === "string" ? capture.custom_id : typeof unit.custom_id === "string" ? unit.custom_id : null,
    raw,
  };
}

export async function getPayPalOrder(orderId: string): Promise<PayPalCaptureResult> {
  const response = await paypalFetch(`/v2/checkout/orders/${encodeURIComponent(orderId)}`, {
    method: "GET",
  });
  const raw = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error("PayPal não devolveu o pedido.");
  }
  return readCapture(raw);
}

function alreadyCaptured(raw: unknown): boolean {
  if (!raw || typeof raw !== "object") return false;
  const details = (raw as { details?: unknown }).details;
  if (!Array.isArray(details)) return false;
  return details.some(
    (item) =>
      item &&
      typeof item === "object" &&
      "issue" in item &&
      (item as { issue?: string }).issue === "ORDER_ALREADY_CAPTURED",
  );
}

export async function capturePayPalOrder(orderId: string): Promise<PayPalCaptureResult> {
  const response = await paypalFetch(`/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
    method: "POST",
    headers: {
      "PayPal-Request-Id": `capture-${orderId}`,
    },
    body: "{}",
  });
  const raw = await response.json().catch(() => null);
  if (response.ok) return readCapture(raw);
  if (response.status === 422 && alreadyCaptured(raw)) {
    return getPayPalOrder(orderId);
  }
  throw new Error("PayPal não capturou o pagamento.");
}

export async function verifyPayPalWebhook(input: {
  headers: Headers;
  body: unknown;
}): Promise<boolean> {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID?.trim();
  if (!webhookId) return false;

  const certUrl = input.headers.get("paypal-cert-url") ?? "";
  try {
    const host = new URL(certUrl).hostname.toLowerCase();
    if (host !== "api.paypal.com" && !host.endsWith(".paypal.com")) return false;
  } catch {
    return false;
  }

  const response = await paypalFetch("/v1/notifications/verify-webhook-signature", {
    method: "POST",
    body: JSON.stringify({
      auth_algo: input.headers.get("paypal-auth-algo"),
      cert_url: input.headers.get("paypal-cert-url"),
      transmission_id: input.headers.get("paypal-transmission-id"),
      transmission_sig: input.headers.get("paypal-transmission-sig"),
      transmission_time: input.headers.get("paypal-transmission-time"),
      webhook_id: webhookId,
      webhook_event: input.body,
    }),
  });

  const json = (await response.json().catch(() => null)) as {
    verification_status?: string;
  } | null;
  return response.ok && json?.verification_status === "SUCCESS";
}

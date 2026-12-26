import https from "node:https";
import { URL } from "node:url";

function normalizePem(value: string | undefined): string | null {
  if (!value) return null;
  return value.includes("\\n") ? value.replace(/\\n/g, "\n") : value;
}

export function hasItauMtls(): boolean {
  return Boolean(normalizePem(process.env.ITAU_CERT_PEM) && normalizePem(process.env.ITAU_KEY_PEM));
}

type MtlsFetchInit = {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
};

const ITAU_TIMEOUT_MS = 12_000;

/**
 * fetch com mTLS opcional (ITAU_CERT_PEM + ITAU_KEY_PEM).
 * Sem PEMs, usa fetch global (útil em stub / ambientes sem certificado).
 */
export async function itauFetch(url: string, init: MtlsFetchInit = {}): Promise<Response> {
  const cert = normalizePem(process.env.ITAU_CERT_PEM);
  const key = normalizePem(process.env.ITAU_KEY_PEM);

  if (!cert || !key) {
    return fetch(url, {
      method: init.method,
      headers: init.headers,
      body: init.body,
      signal: AbortSignal.timeout(ITAU_TIMEOUT_MS),
    });
  }

  const target = new URL(url);
  const payload = init.body ?? null;

  return new Promise<Response>((resolve, reject) => {
    const request = https.request(
      {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port || 443,
        path: `${target.pathname}${target.search}`,
        method: init.method || "GET",
        headers: init.headers,
        cert,
        key,
        rejectUnauthorized: true,
      },
      (incoming) => {
        const chunks: Buffer[] = [];
        incoming.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        incoming.on("end", () => {
          const body = Buffer.concat(chunks);
          resolve(
            new Response(body, {
              status: incoming.statusCode || 500,
              headers: incoming.headers as HeadersInit,
            }),
          );
        });
      },
    );

    request.setTimeout(ITAU_TIMEOUT_MS, () => {
      request.destroy(new Error("Itaú não respondeu a tempo"));
    });
    request.on("error", reject);
    if (payload) request.write(payload);
    request.end();
  });
}

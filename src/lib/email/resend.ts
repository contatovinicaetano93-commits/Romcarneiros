import { Resend } from "resend";

const DEFAULT_FROM = "ROM Carneiros <reservas@romconcept.com.br>";

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function getResendFrom(): string {
  return process.env.RESEND_FROM_EMAIL?.trim() || DEFAULT_FROM;
}

export function getResendClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return null;
  return new Resend(apiKey);
}

type SendPayload = Parameters<Resend["emails"]["send"]>[0];

/** Envia com uma nova tentativa imediata e limite de tempo, para não travar a requisição. */
export async function sendEmailWithRetry(
  client: Resend,
  payload: SendPayload,
  idempotencyKey: string,
): Promise<{ id?: string; error?: string }> {
  let lastError = "Falha no envio";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        client.emails.send(payload, { idempotencyKey }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("Tempo esgotado no envio do e-mail")), 5000);
        }),
      ]);
      if (!result.error) return { id: result.data?.id };
      lastError = result.error.message;
      const status = result.error.statusCode;
      if (status != null && status >= 400 && status < 500 && status !== 429 && status !== 409) break;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    } finally {
      clearTimeout(timer);
    }
  }
  return { error: lastError };
}

export function isValidEmail(value: string): boolean {
  const email = value.trim();
  if (email.length < 5 || email.length > 254) return false;
  // Validação pragmática — o Resend rejeita endereços inválidos de qualquer forma.
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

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

export function isValidEmail(value: string): boolean {
  const email = value.trim();
  if (email.length < 5 || email.length > 254) return false;
  // Validação pragmática — o Resend rejeita endereços inválidos de qualquer forma.
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

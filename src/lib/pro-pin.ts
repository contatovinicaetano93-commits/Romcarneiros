import { createHmac, timingSafeEqual } from "node:crypto";
import { getProfessional, listProfessionals } from "@/lib/professionals";

const PIN_CONTEXT = "rom-carneiros-pro-pin-v2";

function pinSecret(): string | null {
  const value = process.env.ADMIN_PASSWORD?.trim();
  return value || null;
}

function pinFromDigest(digest: Buffer): string {
  return String(digest.readUInt32BE(0) % 1_000_000).padStart(6, "0");
}

function digestFor(secret: string, proId: string, salt: number): Buffer {
  return createHmac("sha256", secret).update(`${PIN_CONTEXT}:${proId}:${salt}`).digest();
}

/**
 * PIN de 6 dígitos derivado da senha do painel.
 * Não fica no código nem no JavaScript público. Muda se ADMIN_PASSWORD mudar.
 */
export function professionalAccessPin(proId: string): string | null {
  const secret = pinSecret();
  if (!secret || !getProfessional(proId)) return null;

  const used = new Set<string>();
  for (const pro of listProfessionals()) {
    let pin = "";
    for (let salt = 0; salt < 256; salt += 1) {
      pin = pinFromDigest(digestFor(secret, pro.id, salt));
      if (!used.has(pin)) break;
    }
    if (!pin || used.has(pin)) return null;
    used.add(pin);
    if (pro.id === proId) return pin;
  }
  return null;
}

export function pinMatches(proId: string, given: string): boolean {
  const expected = professionalAccessPin(proId);
  if (!expected) return false;
  const normalized = given.replace(/\D/g, "");
  if (normalized.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(normalized), Buffer.from(expected));
}

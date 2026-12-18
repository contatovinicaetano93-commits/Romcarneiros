import { cookies } from "next/headers";
import { getProfessional } from "@/lib/professionals";

export const PRO_COOKIE = "rom_pro_session";

/** Sessão: `proId:pin` assinada de forma simples (não é JWT). */
export function proSessionValue(proId: string, pin: string): string {
  return `${proId}::${pin}`;
}

export function parseProSession(raw: string | undefined): { proId: string; pin: string } | null {
  if (!raw) return null;
  const [proId, pin] = raw.split("::");
  if (!proId || !pin) return null;
  return { proId, pin };
}

export async function getProSession(): Promise<{ proId: string; name: string } | null> {
  const jar = await cookies();
  const parsed = parseProSession(jar.get(PRO_COOKIE)?.value);
  if (!parsed) return null;
  const pro = getProfessional(parsed.proId);
  if (!pro || pro.accessPin !== parsed.pin) return null;
  return { proId: pro.id, name: pro.name };
}

/** Aceita espaços / pontuação no digitado; compara só os dígitos. */
export function normalizePin(pin: string): string {
  return pin.replace(/\D/g, "");
}

export function pinMatches(proId: string, pin: string): boolean {
  const pro = getProfessional(proId);
  if (!pro) return false;
  return pro.accessPin === normalizePin(pin);
}

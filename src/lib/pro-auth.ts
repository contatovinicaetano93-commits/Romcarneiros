import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getProfessional } from "@/lib/professionals";
import { pinMatches } from "@/lib/pro-pin";

export const PRO_COOKIE = "rom_pro_session";

const SESSION_CONTEXT = "rom-carneiros-pro-session";

function sessionSecret(): string | null {
  const value = process.env.ADMIN_PASSWORD?.trim();
  return value || null;
}

function sessionTokenFor(proId: string): string | null {
  const secret = sessionSecret();
  if (!secret) return null;
  return createHmac("sha256", secret).update(`${SESSION_CONTEXT}:${proId}`).digest("hex");
}

/** Sessão assinada: `proId.hmac`. O PIN não vai no cookie. */
export function proSessionValue(proId: string): string | null {
  const token = sessionTokenFor(proId);
  if (!token) return null;
  return `${proId}.${token}`;
}

export function parseProSession(raw: string | undefined): { proId: string } | null {
  if (!raw) return null;
  const dot = raw.indexOf(".");
  if (dot <= 0) return null;
  const proId = raw.slice(0, dot);
  const token = raw.slice(dot + 1);
  const expected = sessionTokenFor(proId);
  if (!proId || !token || !expected) return null;

  const left = Buffer.from(token);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return null;
  if (!timingSafeEqual(left, right)) return null;
  return { proId };
}

export async function getProSession(): Promise<{ proId: string; name: string } | null> {
  const jar = await cookies();
  const parsed = parseProSession(jar.get(PRO_COOKIE)?.value);
  if (!parsed) return null;
  const pro = getProfessional(parsed.proId);
  if (!pro) return null;
  return { proId: pro.id, name: pro.name };
}

/** Aceita espaços / pontuação no digitado; compara só os dígitos. */
export function normalizePin(pin: string): string {
  return pin.replace(/\D/g, "");
}

export { pinMatches };

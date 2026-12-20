import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const DONO_COOKIE = "rom_dono";

const SESSION_CONTEXT = "rom-carneiros-dono-session";
const DEFAULT_LOGIN = "henrique";
const DEFAULT_PASSWORD = "12345678";

function donoLogin(): string {
  return (process.env.DONO_LOGIN?.trim() || DEFAULT_LOGIN).toLowerCase();
}

function donoPassword(): string {
  return process.env.DONO_PASSWORD?.trim() || DEFAULT_PASSWORD;
}

function digest(value: string): Buffer {
  return createHmac("sha256", "rom-dono-login").update(value).digest();
}

function safeEqual(left: string, right: string): boolean {
  return timingSafeEqual(digest(left), digest(right));
}

export function credentialsMatch(login: string, password: string): boolean {
  const loginOk = safeEqual(login.trim().toLowerCase(), donoLogin());
  const passwordOk = safeEqual(password, donoPassword());
  return loginOk && passwordOk;
}

export function donoSessionToken(): string {
  return createHmac("sha256", donoPassword()).update(SESSION_CONTEXT).digest("hex");
}

export function donoSessionMatches(value: string | undefined): boolean {
  if (!value) return false;
  const expected = donoSessionToken();
  const left = Buffer.from(value);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export async function hasDonoSession(): Promise<boolean> {
  const jar = await cookies();
  return donoSessionMatches(jar.get(DONO_COOKIE)?.value);
}

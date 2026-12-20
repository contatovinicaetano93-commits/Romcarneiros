import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const DONO_COOKIE = "rom_dono";

export type DonoUserId = "henrique" | "romeu" | "waltter";

export type DonoUser = {
  id: DonoUserId;
  name: string;
};

type DonoAccount = DonoUser & {
  login: string;
  password: string;
};

const SESSION_CONTEXT = "rom-carneiros-dono-session";

function henriqueAccount(): DonoAccount {
  return {
    id: "henrique",
    name: "Henrique",
    login: (process.env.DONO_LOGIN?.trim() || "henrique").toLowerCase(),
    password: process.env.DONO_PASSWORD?.trim() || "12345678",
  };
}

function romeuAccount(): DonoAccount {
  return {
    id: "romeu",
    name: "Romeu",
    login: (process.env.ROMEU_LOGIN?.trim() || "romeu").toLowerCase(),
    password: process.env.ROMEU_PASSWORD?.trim() || "87654321",
  };
}

function waltterAccount(): DonoAccount {
  return {
    id: "waltter",
    name: "Waltter",
    login: (process.env.WALTTER_LOGIN?.trim() || "waltter").toLowerCase(),
    password: process.env.WALTTER_PASSWORD?.trim() || "12345678",
  };
}

function accounts(): DonoAccount[] {
  return [henriqueAccount(), romeuAccount(), waltterAccount()];
}

function digest(value: string): Buffer {
  return createHmac("sha256", "rom-dono-login").update(value).digest();
}

function safeEqual(left: string, right: string): boolean {
  return timingSafeEqual(digest(left), digest(right));
}

function accountById(id: string): DonoAccount | undefined {
  return accounts().find((account) => account.id === id);
}

function sessionTokenFor(account: DonoAccount): string {
  return createHmac("sha256", account.password)
    .update(`${SESSION_CONTEXT}:${account.id}`)
    .digest("hex");
}

export function authenticateDono(login: string, password: string): DonoUser | null {
  const normalized = login.trim().toLowerCase();
  for (const account of accounts()) {
    const loginOk = safeEqual(normalized, account.login);
    const passwordOk = safeEqual(password, account.password);
    if (loginOk && passwordOk) {
      return { id: account.id, name: account.name };
    }
  }
  return null;
}

export function donoSessionValue(user: DonoUser): string {
  const account = accountById(user.id);
  if (!account) return "";
  return `${account.id}.${sessionTokenFor(account)}`;
}

export function parseDonoSession(raw: string | undefined): DonoUser | null {
  if (!raw) return null;
  const dot = raw.indexOf(".");
  if (dot <= 0) return null;
  const id = raw.slice(0, dot);
  const token = raw.slice(dot + 1);
  const account = accountById(id);
  if (!account || !token) return null;

  const expected = sessionTokenFor(account);
  const left = Buffer.from(token);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return null;
  if (!timingSafeEqual(left, right)) return null;
  return { id: account.id, name: account.name };
}

export async function getDonoSession(): Promise<DonoUser | null> {
  const jar = await cookies();
  return parseDonoSession(jar.get(DONO_COOKIE)?.value);
}

export async function hasDonoSession(): Promise<boolean> {
  return (await getDonoSession()) != null;
}

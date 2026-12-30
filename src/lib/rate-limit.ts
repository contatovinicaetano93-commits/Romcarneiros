import { headers } from "next/headers";
import { ensureSchema, getSql, hasDatabaseUrl } from "@/lib/db";

type MemoryBucket = { count: number; startedAt: number };

const memoryBuckets = new Map<string, MemoryBucket>();

export const BOOKING_RATE_LIMIT = 400;
export const BOOKING_RATE_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_RATE_LIMIT = 80;
export const LOGIN_RATE_WINDOW_MS = 15 * 60 * 1000;

function pruneMemory(now: number): void {
  if (memoryBuckets.size < 500) return;
  for (const [key, bucket] of memoryBuckets) {
    if (now - bucket.startedAt > LOGIN_RATE_WINDOW_MS) memoryBuckets.delete(key);
  }
}

function consumeMemory(key: string, limit: number, windowMs: number, now: number): boolean {
  pruneMemory(now);
  const current = memoryBuckets.get(key);
  if (!current || now - current.startedAt >= windowMs) {
    memoryBuckets.set(key, { count: 1, startedAt: now });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

function previewUsesMemoryOnly(): boolean {
  return process.env.VERCEL_ENV === "preview";
}

async function consumeDurable(key: string, limit: number, windowMs: number): Promise<boolean> {
  const sql = getSql();
  if (!sql) return consumeMemory(key, limit, windowMs, Date.now());

  await ensureSchema();
  const windowSeconds = Math.max(1, Math.round(windowMs / 1000));
  const rows = await sql`
    INSERT INTO rate_limits (key, count, window_started_at)
    VALUES (${key}, 1, NOW())
    ON CONFLICT (key) DO UPDATE SET
      count = CASE
        WHEN rate_limits.window_started_at < NOW() - (${windowSeconds} * INTERVAL '1 second')
        THEN 1
        ELSE rate_limits.count + 1
      END,
      window_started_at = CASE
        WHEN rate_limits.window_started_at < NOW() - (${windowSeconds} * INTERVAL '1 second')
        THEN NOW()
        ELSE rate_limits.window_started_at
      END
    RETURNING count
  `;
  return Number(rows[0]?.count ?? 1) <= limit;
}

/** true = pode seguir; false = passou do limite. */
export async function consumeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<boolean> {
  if (!hasDatabaseUrl() || previewUsesMemoryOnly()) {
    return consumeMemory(key, limit, windowMs, Date.now());
  }
  try {
    return await consumeDurable(key, limit, windowMs);
  } catch (error) {
    console.error("[rate-limit] falha ao gravar, seguindo com limite local", error);
    return consumeMemory(key, limit, windowMs, Date.now());
  }
}

export function ipFromHeaderList(list: { get(name: string): string | null }): string {
  const forwarded = list.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || list.get("x-real-ip")?.trim() || "unknown";
}

export function ipFromRequest(request: Request): string {
  return ipFromHeaderList(request.headers);
}

export async function ipFromServerHeaders(): Promise<string> {
  return ipFromHeaderList(await headers());
}

function unknownOrigin(ip: string): boolean {
  return !ip || ip === "unknown";
}

export async function allowBookingAttempt(ip: string): Promise<boolean> {
  if (unknownOrigin(ip)) return true;
  return consumeRateLimit(`book:${ip}`, BOOKING_RATE_LIMIT, BOOKING_RATE_WINDOW_MS);
}

export async function allowLoginAttempt(ip: string): Promise<boolean> {
  if (unknownOrigin(ip)) return true;
  return consumeRateLimit(`login:${ip}`, LOGIN_RATE_LIMIT, LOGIN_RATE_WINDOW_MS);
}

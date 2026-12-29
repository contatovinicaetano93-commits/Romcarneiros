import { randomBytes } from "node:crypto";
import { ensureSchema, getSql, hasDatabaseUrl } from "@/lib/db";

const LOCK_STALE_MS = 45_000;
const LOCK_ATTEMPTS = 8;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Uma reserva por vez em cada data. Sem isso, duas clientes podem
 * passar na checagem do mesmo horário antes de qualquer uma gravar.
 */
export async function withBookingDateLock<T>(date: string, fn: () => Promise<T>): Promise<T> {
  if (!hasDatabaseUrl()) return fn();

  const sql = getSql();
  if (!sql) return fn();

  await ensureSchema();
  const token = randomBytes(12).toString("hex");

  for (let attempt = 0; attempt < LOCK_ATTEMPTS; attempt += 1) {
    const rows = await sql`
      INSERT INTO booking_locks (date, token, locked_at)
      VALUES (${date}, ${token}, NOW())
      ON CONFLICT (date) DO UPDATE
      SET token = EXCLUDED.token, locked_at = NOW()
      WHERE booking_locks.locked_at < NOW() - (${LOCK_STALE_MS} * INTERVAL '1 millisecond')
      RETURNING token
    `;
    if (rows[0]?.token === token) {
      try {
        return await fn();
      } finally {
        await sql`
          DELETE FROM booking_locks
          WHERE date = ${date} AND token = ${token}
        `;
      }
    }
    await sleep(150 + attempt * 50);
  }

  throw new Error("BOOKING_LOCK_BUSY");
}

/** Trava as datas em ordem estável, para mudar o dia sem cruzar outra reserva. */
export async function withBookingDatesLock<T>(dates: string[], fn: () => Promise<T>): Promise<T> {
  const unique = [...new Set(dates.map((date) => date.trim()).filter(Boolean))].sort();
  const run = async (index: number): Promise<T> => {
    if (index >= unique.length) return fn();
    const date = unique[index];
    if (!date) return fn();
    return withBookingDateLock(date, () => run(index + 1));
  };
  return run(0);
}

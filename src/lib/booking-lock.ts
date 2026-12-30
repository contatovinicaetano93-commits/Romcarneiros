import { randomBytes } from "node:crypto";
import { ensureSchema, getSql, hasDatabaseUrl } from "@/lib/db";

const LOCK_STALE_MS = 45_000;
const LOCK_HEARTBEAT_MS = 10_000;
const LOCK_ATTEMPTS = 8;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function renewLock(date: string, token: string): Promise<void> {
  const sql = getSql();
  if (!sql) return;
  await sql`
    UPDATE booking_locks
    SET locked_at = NOW()
    WHERE date = ${date} AND token = ${token}
  `;
}

/**
 * Uma reserva por vez em cada data. Sem isso, duas clientes podem
 * passar na checagem do mesmo horário antes de qualquer uma gravar.
 * Enquanto o pedido vive, a trava é renovada para não vencer no meio do PIX.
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
      const heartbeat = setInterval(() => {
        void renewLock(date, token).catch((error) => {
          console.error("[booking-lock] falha ao renovar trava", date, error);
        });
      }, LOCK_HEARTBEAT_MS);
      try {
        return await fn();
      } finally {
        clearInterval(heartbeat);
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

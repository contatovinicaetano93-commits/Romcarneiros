import { neon } from "@neondatabase/serverless";

export function hasDatabaseUrl(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getSql() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;
  return neon(url);
}

let schemaReady: Promise<void> | null = null;

export async function ensureSchema(): Promise<void> {
  const sql = getSql();
  if (!sql) return;

  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS reservations (
          id TEXT PRIMARY KEY,
          payload TEXT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS ledger_entries (
          id TEXT PRIMARY KEY,
          payload TEXT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS service_prices (
          service_id TEXT PRIMARY KEY,
          price_cents INTEGER,
          duration_minutes INTEGER
        )
      `;
      // Tabelas antigas podem ter nascido sem a coluna — garante o schema atual.
      await sql`
        ALTER TABLE service_prices
        ADD COLUMN IF NOT EXISTS duration_minutes INTEGER
      `;
      await sql`
        ALTER TABLE service_prices
        ADD COLUMN IF NOT EXISTS price_cents INTEGER
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS international_payments (
          id TEXT PRIMARY KEY,
          booking_id TEXT,
          paypal_order_id TEXT UNIQUE,
          paypal_capture_id TEXT UNIQUE,
          status TEXT NOT NULL DEFAULT 'PENDING',
          payload TEXT NOT NULL
        )
      `;
      await sql`
        ALTER TABLE international_payments
        ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'PENDING'
      `;
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }

  await schemaReady;
}

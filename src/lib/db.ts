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
        CREATE TABLE IF NOT EXISTS schema_migrations (
          id TEXT PRIMARY KEY,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      // Limpa cópia salva do preço antigo do Penteado (R$ 630) para valer o novo catálogo (R$ 750).
      await sql`
        WITH ins AS (
          INSERT INTO schema_migrations (id)
          VALUES ('20261221_penteado_750')
          ON CONFLICT (id) DO NOTHING
          RETURNING id
        )
        UPDATE service_prices
        SET price_cents = NULL
        WHERE service_id = 'svc_penteado'
          AND price_cents = 63000
          AND EXISTS (SELECT 1 FROM ins)
      `;
      // Durações confirmadas pela Amanda em 29/12/2026. Zera só a duração salva
      // para o catálogo valer; o preço editado no painel permanece.
      // Prévia da Vercel usa o banco de produção: só aplica depois do merge.
      if (process.env.VERCEL_ENV !== "preview") {
        await sql`
          WITH ins AS (
            INSERT INTO schema_migrations (id)
            VALUES ('20261229_duracoes_amanda')
            ON CONFLICT (id) DO NOTHING
            RETURNING id
          )
          UPDATE service_prices
          SET duration_minutes = NULL
          WHERE service_id IN (
            'svc_manutencao-mega',
            'svc_remocao-gel',
            'svc_conserto-unha',
            'svc_remover-alongamento',
            'svc_remover-esmalte-gel',
            'svc_esmaltacao-gel'
          )
            AND EXISTS (SELECT 1 FROM ins)
        `;
      }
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
      // Restante duplicado por confirmações simultâneas: guarda cópia e mantém um só por reserva.
      await sql`
        CREATE TABLE IF NOT EXISTS ledger_duplicates_archive (
          id TEXT PRIMARY KEY,
          payload TEXT NOT NULL,
          archived_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      // A limpeza de restante duplicado rodava em todo cold start e atrasava a primeira tela.
      await sql`
        WITH ins AS (
          INSERT INTO schema_migrations (id)
          VALUES ('20261229_ledger_duplicates_once')
          ON CONFLICT (id) DO NOTHING
          RETURNING id
        ),
        ranked AS (
          SELECT id,
            ROW_NUMBER() OVER (
              PARTITION BY payload::jsonb ->> 'reservationId'
              ORDER BY
                CASE payload::jsonb ->> 'status' WHEN 'paid' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END,
                payload::jsonb ->> 'createdAt',
                id
            ) AS position
          FROM ledger_entries
          WHERE payload::jsonb ->> 'kind' = 'restante'
            AND EXISTS (SELECT 1 FROM ins)
        ),
        removed AS (
          DELETE FROM ledger_entries
          WHERE id IN (SELECT id FROM ranked WHERE position > 1)
          RETURNING id, payload
        )
        INSERT INTO ledger_duplicates_archive (id, payload)
        SELECT id, payload FROM removed
        ON CONFLICT (id) DO NOTHING
      `;
      await sql`
        CREATE UNIQUE INDEX IF NOT EXISTS ledger_one_restante_per_reservation
        ON ledger_entries ((payload::jsonb ->> 'reservationId'))
        WHERE (payload::jsonb ->> 'kind') = 'restante'
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS booking_locks (
          date TEXT PRIMARY KEY,
          token TEXT NOT NULL,
          locked_at TIMESTAMPTZ NOT NULL
        )
      `;
      // Prévia usa o banco real: não cria tabela nova nesse ambiente.
      if (process.env.VERCEL_ENV !== "preview") {
        await sql`
          CREATE TABLE IF NOT EXISTS rate_limits (
            key TEXT PRIMARY KEY,
            count INTEGER NOT NULL,
            window_started_at TIMESTAMPTZ NOT NULL
          )
        `;
      }
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }

  await schemaReady;
}

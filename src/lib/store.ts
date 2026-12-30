import { phoneKey } from "@/lib/customer-identity";
import { ensureSchema, getSql, hasDatabaseUrl } from "@/lib/db";
import { ledgerDeleteBlockedReason } from "@/lib/ledger-delete";
import type { LedgerEntry, PaymentStatus, Reservation, ReservationStatus } from "@/lib/types";

type ServicePriceOverride = {
  priceCents: number | null;
  durationMinutes: number | null;
};

type MemoryStore = {
  reservations: Reservation[];
  ledger: LedgerEntry[];
  servicePrices: Record<string, ServicePriceOverride>;
  hydrated: boolean;
  /** Fila serializada de hidratações — cada pedido lê o banco depois de pedir. */
  hydrateChain: Promise<void>;
};

declare global {
  // eslint-disable-next-line no-var
  var __romStore: MemoryStore | undefined;
}

function memory(): MemoryStore {
  if (!globalThis.__romStore) {
    globalThis.__romStore = {
      reservations: [],
      ledger: [],
      servicePrices: {},
      hydrated: false,
      hydrateChain: Promise.resolve(),
    };
  }
  return globalThis.__romStore;
}

function parseJsonPayload<T>(raw: unknown): T {
  if (raw && typeof raw === "object") {
    return raw as T;
  }
  return JSON.parse(String(raw)) as T;
}

async function hydrateFromDbOnce(): Promise<void> {
  const sql = getSql();
  if (!sql) {
    memory().hydrated = true;
    return;
  }

  await ensureSchema();
  const [reservations, ledger, prices] = await Promise.all([
    sql`SELECT id, payload FROM reservations`,
    sql`SELECT id, payload FROM ledger_entries`,
    sql`SELECT service_id, price_cents, duration_minutes FROM service_prices`,
  ]);

  const store = memory();
  const parsedReservations: Reservation[] = [];
  for (const row of reservations) {
    try {
      parsedReservations.push(parseJsonPayload<Reservation>(row.payload));
    } catch (error) {
      console.error("[store] payload inválido em reservations", row.id, error);
    }
  }

  const parsedLedger: LedgerEntry[] = [];
  for (const row of ledger) {
    try {
      parsedLedger.push(parseJsonPayload<LedgerEntry>(row.payload));
    } catch (error) {
      console.error("[store] payload inválido em ledger_entries", row.id, error);
    }
  }

  store.reservations = parsedReservations;
  store.ledger = parsedLedger;
  store.servicePrices = Object.fromEntries(
    prices.map((row) => [
      String(row.service_id),
      {
        priceCents: row.price_cents == null ? null : Number(row.price_cents),
        durationMinutes: row.duration_minutes == null ? null : Number(row.duration_minutes),
      },
    ]),
  );
  store.hydrated = true;

  // Se o COUNT no banco diverge do que parseamos, tenta uma segunda leitura.
  if (parsedReservations.length === 0 && reservations.length > 0) {
    console.error("[store] SELECT retornou linhas mas parse ficou vazio — relendo");
    const [retry] = await Promise.all([sql`SELECT payload FROM reservations`]);
    store.reservations = retry.map((row) => parseJsonPayload<Reservation>(row.payload));
  }
}

/**
 * Garante snapshot em memória.
 * Hidratações são serializadas (fila) para não se anularem no Vercel.
 * Cada pedido espera a própria leitura, inclusive depois da trava de reserva.
 */
async function hydrateFromDbWithRetry(): Promise<void> {
  try {
    await hydrateFromDbOnce();
  } catch (error) {
    console.error("[store] falha ao hidratar do Postgres, tentando de novo", error);
    await hydrateFromDbOnce();
  }
}

export async function ensureStoreReady(): Promise<void> {
  const store = memory();
  if (!hasDatabaseUrl()) {
    store.hydrated = true;
    return;
  }

  const run = store.hydrateChain.then(() => hydrateFromDbWithRetry());
  // Mantém a fila viva mesmo se uma tentativa falhar.
  store.hydrateChain = run.catch((error) => {
    console.error("[store] falha ao hidratar do Postgres", error);
  });
  await run;
}

async function upsertReservationRow(reservation: Reservation): Promise<void> {
  const sql = getSql();
  if (!sql) return;
  await ensureSchema();
  await sql`
    INSERT INTO reservations (id, payload)
    VALUES (${reservation.id}, ${JSON.stringify(reservation)})
    ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload
  `;
}

async function upsertLedgerRow(entry: LedgerEntry): Promise<void> {
  const sql = getSql();
  if (!sql) return;
  await ensureSchema();
  await sql`
    INSERT INTO ledger_entries (id, payload)
    VALUES (${entry.id}, ${JSON.stringify(entry)})
    ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload
  `;
}

async function upsertServicePriceRow(
  serviceId: string,
  override: ServicePriceOverride,
): Promise<void> {
  const sql = getSql();
  if (!sql) return;
  await ensureSchema();
  await sql`
    INSERT INTO service_prices (service_id, price_cents, duration_minutes)
    VALUES (${serviceId}, ${override.priceCents}, ${override.durationMinutes})
    ON CONFLICT (service_id) DO UPDATE
    SET price_cents = EXCLUDED.price_cents,
        duration_minutes = EXCLUDED.duration_minutes
  `;
}

export function isStoreDurable(): boolean {
  return hasDatabaseUrl();
}

/** Contagens diretas no Postgres (diagnóstico — não usa memória). */
export async function getDurableStoreCounts(): Promise<{
  durable: boolean;
  reservations: number | null;
  ledger: number | null;
  prices: number | null;
  error?: string;
}> {
  if (!hasDatabaseUrl()) {
    return { durable: false, reservations: null, ledger: null, prices: null };
  }
  try {
    const sql = getSql();
    if (!sql) {
      return { durable: false, reservations: null, ledger: null, prices: null };
    }
    await ensureSchema();
    const [row] = await sql`
      SELECT
        (SELECT COUNT(*)::int FROM reservations) AS reservations,
        (SELECT COUNT(*)::int FROM ledger_entries) AS ledger,
        (SELECT COUNT(*)::int FROM service_prices) AS prices
    `;
    return {
      durable: true,
      reservations: Number(row?.reservations ?? 0),
      ledger: Number(row?.ledger ?? 0),
      prices: Number(row?.prices ?? 0),
    };
  } catch (error) {
    return {
      durable: true,
      reservations: null,
      ledger: null,
      prices: null,
      error: error instanceof Error ? error.message : "db_error",
    };
  }
}

export function listReservations(): Reservation[] {
  return [...memory().reservations].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getReservation(id: string): Reservation | undefined {
  return memory().reservations.find((r) => r.id === id);
}

export async function addReservation(reservation: Reservation): Promise<Reservation> {
  memory().reservations.unshift(reservation);
  await upsertReservationRow(reservation);
  return reservation;
}

export async function updateReservation(
  id: string,
  patch: Partial<
    Pick<
      Reservation,
      | "status"
      | "depositCents"
      | "totalCents"
      | "depositExternalReference"
      | "depositPaymentUrl"
      | "notes"
      | "startTime"
      | "date"
      | "assignments"
      | "servicePricesCents"
      | "confirmationEmailSentAt"
      | "unpaidEmailSentAt"
      | "failedEmail"
    >
  >,
): Promise<Reservation | undefined> {
  const current = memory().reservations.find((r) => r.id === id);
  if (!current) return undefined;
  Object.assign(current, patch);

  const sql = getSql();
  if (!sql) return current;
  await ensureSchema();
  // Grava só os campos alterados para uma requisição não desfazer o que outra acabou de salvar.
  const rows = await sql`
    UPDATE reservations
    SET payload = (payload::jsonb || ${JSON.stringify(patch)}::jsonb)::text
    WHERE id = ${id}
    RETURNING payload
  `;
  if (rows.length === 0) {
    await upsertReservationRow(current);
    return current;
  }
  Object.assign(current, parseJsonPayload<Reservation>(rows[0].payload));
  return current;
}

export async function cancelPendingReservation(
  id: string,
  options?: { note?: string },
): Promise<Reservation | undefined> {
  const current = memory().reservations.find((r) => r.id === id);
  if (!current || current.status !== "pending_deposit") return undefined;

  const note = options?.note?.trim();
  const notes = note
    ? [current.notes, note].filter(Boolean).join(" — ")
    : current.notes;
  const next: Reservation = { ...current, status: "cancelled", notes };
  const sql = getSql();
  if (sql) {
    await ensureSchema();
    const rows = await sql`
      UPDATE reservations
      SET payload = ${JSON.stringify(next)}
      WHERE id = ${id}
        AND (payload::jsonb ->> 'status') = 'pending_deposit'
      RETURNING id
    `;
    if (rows.length === 0) return undefined;
  }

  current.status = "cancelled";
  current.notes = notes;
  return current;
}

export function listLedgerEntries(): LedgerEntry[] {
  return [...memory().ledger].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function addRestanteEntry(entry: LedgerEntry): Promise<LedgerEntry> {
  const store = memory();
  const existing = store.ledger.find(
    (item) => item.kind === "restante" && item.reservationId === entry.reservationId,
  );
  if (existing) return existing;

  const sql = getSql();
  if (sql) {
    await ensureSchema();
    const inserted = await sql`
      INSERT INTO ledger_entries (id, payload)
      VALUES (${entry.id}, ${JSON.stringify(entry)})
      ON CONFLICT DO NOTHING
      RETURNING id
    `;
    if (inserted.length === 0) {
      const rows = await sql`
        SELECT payload FROM ledger_entries
        WHERE payload::jsonb ->> 'kind' = 'restante'
          AND payload::jsonb ->> 'reservationId' = ${entry.reservationId}
        LIMIT 1
      `;
      if (rows.length === 0) throw new Error("Lançamento do restante não encontrado");
      const saved = parseJsonPayload<LedgerEntry>(rows[0].payload);
      const local = store.ledger.find((item) => item.id === saved.id);
      if (local) return local;
      store.ledger.unshift(saved);
      return saved;
    }
  }
  store.ledger.unshift(entry);
  return entry;
}

export async function addLedgerEntry(entry: LedgerEntry): Promise<LedgerEntry> {
  if (entry.kind === "restante") return addRestanteEntry(entry);
  memory().ledger.unshift(entry);
  await upsertLedgerRow(entry);
  return entry;
}

/** Marca o lançamento como pago só se ele ainda não estiver pago no banco. */
export async function markLedgerPaidOnce(
  id: string,
  extras: { paidAt: string; nsu: string | null; channel: LedgerEntry["channel"]; amountCents: number },
): Promise<LedgerEntry | undefined> {
  const entry = memory().ledger.find((e) => e.id === id);
  if (!entry) return undefined;
  const patch = { status: "paid" as const, ...extras };
  const sql = getSql();
  if (sql) {
    await ensureSchema();
    const rows = await sql`
      UPDATE ledger_entries
      SET payload = (payload::jsonb || ${JSON.stringify(patch)}::jsonb)::text
      WHERE id = ${id} AND (payload::jsonb ->> 'status') <> 'paid'
      RETURNING payload
    `;
    if (rows.length === 0) return undefined;
    Object.assign(entry, parseJsonPayload<LedgerEntry>(rows[0].payload));
    return entry;
  }
  if (entry.status === "paid") return undefined;
  Object.assign(entry, patch);
  return entry;
}

export function findLedgerByExternalReference(externalReference: string): LedgerEntry | undefined {
  return memory().ledger.find((e) => e.externalReference === externalReference);
}

export function findLedgerByProviderPaymentId(providerPaymentId: string): LedgerEntry | undefined {
  return memory().ledger.find((e) => e.providerPaymentId === providerPaymentId);
}

/** Resolve lançamento por txid Itaú (externalReference ou providerPaymentId). */
export function findLedgerByTxid(txid: string): LedgerEntry | undefined {
  return (
    findLedgerByExternalReference(txid) || findLedgerByProviderPaymentId(txid) || undefined
  );
}

export async function updateLedgerStatus(
  id: string,
  status: PaymentStatus,
  extras?: {
    paidAt?: string | null;
    nsu?: string | null;
    providerPaymentId?: string | null;
    channel?: LedgerEntry["channel"];
    amountCents?: number;
    reconciledAt?: string | null;
  },
): Promise<LedgerEntry | undefined> {
  const entry = memory().ledger.find((e) => e.id === id);
  if (!entry) return undefined;
  // Sinal ou restante já pago não volta para cancelado por corrida de expiração.
  // Estorno legítimo usa o status refunded.
  if (entry.status === "paid" && status === "cancelled") {
    return entry;
  }

  const next: LedgerEntry = { ...entry, status };
  if (extras?.paidAt !== undefined) next.paidAt = extras.paidAt;
  if (extras?.nsu !== undefined) next.nsu = extras.nsu;
  if (extras?.providerPaymentId !== undefined) {
    next.providerPaymentId = extras.providerPaymentId;
  }
  if (extras?.channel !== undefined) next.channel = extras.channel;
  if (extras?.amountCents !== undefined) next.amountCents = extras.amountCents;
  if (extras?.reconciledAt !== undefined) next.reconciledAt = extras.reconciledAt;

  const sql = getSql();
  if (sql) {
    await ensureSchema();
    const rows = await sql`
      UPDATE ledger_entries
      SET payload = ${JSON.stringify(next)}
      WHERE id = ${id}
        AND NOT (
          (payload::jsonb ->> 'status') = 'paid'
          AND ${status} = 'cancelled'
        )
      RETURNING payload
    `;
    if (rows.length === 0) {
      const current = await sql`SELECT payload FROM ledger_entries WHERE id = ${id} LIMIT 1`;
      if (current[0]?.payload) {
        Object.assign(entry, parseJsonPayload<LedgerEntry>(current[0].payload));
      }
      return entry;
    }
    Object.assign(entry, parseJsonPayload<LedgerEntry>(rows[0].payload));
    return entry;
  }

  Object.assign(entry, next);
  return entry;
}

async function deleteLedgerRow(id: string): Promise<void> {
  const sql = getSql();
  if (!sql) return;
  await ensureSchema();
  await sql`DELETE FROM ledger_entries WHERE id = ${id}`;
}

export async function deleteLedgerEntry(id: string): Promise<
  | { ok: true; entry: LedgerEntry }
  | { ok: false; error: string }
> {
  const store = memory();
  const index = store.ledger.findIndex((entry) => entry.id === id);
  if (index < 0) return { ok: false, error: "Lançamento não encontrado." };
  const entry = store.ledger[index];
  if (!entry) return { ok: false, error: "Lançamento não encontrado." };

  const reservation = store.reservations.find((item) => item.id === entry.reservationId);
  const blocked = ledgerDeleteBlockedReason(entry, reservation?.status ?? null);
  if (blocked) return { ok: false, error: blocked };

  store.ledger.splice(index, 1);
  await deleteLedgerRow(id);
  return { ok: true, entry };
}

export function findPendingRestante(reservationId: string): LedgerEntry | undefined {
  return memory().ledger.find(
    (e) => e.reservationId === reservationId && e.kind === "restante" && e.status === "pending",
  );
}

export function listPendingRestante(): LedgerEntry[] {
  return listLedgerEntries().filter((e) => e.kind === "restante" && e.status === "pending");
}

export async function markLedgerReconciled(
  id: string,
  reconciledAt = new Date().toISOString(),
): Promise<LedgerEntry | undefined> {
  const entry = memory().ledger.find((e) => e.id === id);
  if (!entry) return undefined;
  entry.reconciledAt = reconciledAt;
  await upsertLedgerRow(entry);
  return entry;
}

export function sumPaidDepositCents(): number {
  return memory()
    .ledger.filter((e) => e.kind === "sinal" && e.status === "paid")
    .reduce((sum, e) => sum + e.amountCents, 0);
}

export function countReservationsByStatus(status: ReservationStatus): number {
  return memory().reservations.filter((r) => r.status === status).length;
}

export function getServicePriceOverrides(): Record<string, ServicePriceOverride> {
  return { ...memory().servicePrices };
}

export async function setServicePriceOverride(
  serviceId: string,
  override: ServicePriceOverride,
): Promise<ServicePriceOverride> {
  memory().servicePrices[serviceId] = override;
  await upsertServicePriceRow(serviceId, override);
  return override;
}

export function listReservationsByPhone(phone: string): Reservation[] {
  const key = phoneKey(phone);
  return listReservations()
    .filter((reservation) => phoneKey(reservation.customerPhone) === key)
    .sort((a, b) => {
      const byDate = b.date.localeCompare(a.date);
      if (byDate !== 0) return byDate;
      return b.startTime.localeCompare(a.startTime);
    });
}

export function listCustomersFromReservations(): Array<{
  name: string;
  phone: string;
  reservations: number;
  lastDate: string;
}> {
  const byPhone = new Map<
    string,
    { name: string; phone: string; reservations: number; lastDate: string }
  >();

  for (const reservation of listReservations()) {
    const key = phoneKey(reservation.customerPhone);
    const current = byPhone.get(key);
    if (!current) {
      byPhone.set(key, {
        name: reservation.customerName,
        phone: reservation.customerPhone,
        reservations: 1,
        lastDate: reservation.date,
      });
      continue;
    }
    current.reservations += 1;
    if (reservation.date > current.lastDate) current.lastDate = reservation.date;
    current.name = reservation.customerName;
  }

  return [...byPhone.values()].sort((a, b) => b.lastDate.localeCompare(a.lastDate));
}

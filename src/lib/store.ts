import { ensureSchema, getSql, hasDatabaseUrl } from "@/lib/db";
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
  hydrating: Promise<void> | null;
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
      hydrating: null,
    };
  }
  return globalThis.__romStore;
}

async function hydrateFromDb(): Promise<void> {
  const sql = getSql();
  if (!sql) {
    memory().hydrated = true;
    return;
  }

  await ensureSchema();
  const [reservations, ledger, prices] = await Promise.all([
    sql`SELECT payload FROM reservations`,
    sql`SELECT payload FROM ledger_entries`,
    sql`SELECT service_id, price_cents, duration_minutes FROM service_prices`,
  ]);

  const store = memory();
  store.reservations = reservations.map((row) => JSON.parse(String(row.payload)) as Reservation);
  store.ledger = ledger.map((row) => JSON.parse(String(row.payload)) as LedgerEntry);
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
}

/**
 * Garante snapshot em memória.
 * Com DATABASE_URL, sempre relê o Postgres — no Vercel a memória aquecida
 * ficava stale e o painel não via sinal pago por outro isolate.
 */
export async function ensureStoreReady(): Promise<void> {
  const store = memory();
  if (!hasDatabaseUrl()) {
    store.hydrated = true;
    return;
  }
  if (store.hydrating) {
    await store.hydrating;
    return;
  }
  store.hydrating = hydrateFromDb().finally(() => {
    store.hydrating = null;
  });
  await store.hydrating;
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

export function listReservations(): Reservation[] {
  return [...memory().reservations].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getReservation(id: string): Reservation | undefined {
  return memory().reservations.find((r) => r.id === id);
}

export function addReservation(reservation: Reservation): Reservation {
  memory().reservations.unshift(reservation);
  void upsertReservationRow(reservation);
  return reservation;
}

export function updateReservation(
  id: string,
  patch: Partial<
    Pick<Reservation, "status" | "depositCents" | "totalCents" | "depositExternalReference">
  >,
): Reservation | undefined {
  const current = memory().reservations.find((r) => r.id === id);
  if (!current) return undefined;
  Object.assign(current, patch);
  void upsertReservationRow(current);
  return current;
}

export function listLedgerEntries(): LedgerEntry[] {
  return [...memory().ledger].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function addLedgerEntry(entry: LedgerEntry): LedgerEntry {
  memory().ledger.unshift(entry);
  void upsertLedgerRow(entry);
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

export function updateLedgerStatus(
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
): LedgerEntry | undefined {
  const entry = memory().ledger.find((e) => e.id === id);
  if (!entry) return undefined;
  entry.status = status;
  if (extras?.paidAt !== undefined) entry.paidAt = extras.paidAt;
  if (extras?.nsu !== undefined) entry.nsu = extras.nsu;
  if (extras?.providerPaymentId !== undefined) {
    entry.providerPaymentId = extras.providerPaymentId;
  }
  if (extras?.channel !== undefined) entry.channel = extras.channel;
  if (extras?.amountCents !== undefined) entry.amountCents = extras.amountCents;
  if (extras?.reconciledAt !== undefined) entry.reconciledAt = extras.reconciledAt;
  void upsertLedgerRow(entry);
  return entry;
}

export function findPendingRestante(reservationId: string): LedgerEntry | undefined {
  return memory().ledger.find(
    (e) => e.reservationId === reservationId && e.kind === "restante" && e.status === "pending",
  );
}

export function listPendingRestante(): LedgerEntry[] {
  return listLedgerEntries().filter((e) => e.kind === "restante" && e.status === "pending");
}

export function markLedgerReconciled(
  id: string,
  reconciledAt = new Date().toISOString(),
): LedgerEntry | undefined {
  const entry = memory().ledger.find((e) => e.id === id);
  if (!entry) return undefined;
  entry.reconciledAt = reconciledAt;
  void upsertLedgerRow(entry);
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

export function setServicePriceOverride(
  serviceId: string,
  override: ServicePriceOverride,
): ServicePriceOverride {
  memory().servicePrices[serviceId] = override;
  void upsertServicePriceRow(serviceId, override);
  return override;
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
    const key = reservation.customerPhone.trim();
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

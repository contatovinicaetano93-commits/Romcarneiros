import { ensureSchema, getSql } from "@/lib/db";
import type { InternationalPaymentType } from "@/lib/paypal/money";

export type InternationalPaymentStatus =
  | "PENDING"
  | "APPROVED"
  | "PAID"
  | "FAILED"
  | "REFUNDED";

export type InternationalPayment = {
  id: string;
  bookingId: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  serviceItems: string[];
  paymentType: InternationalPaymentType;
  currency: "USD";
  amountUsd: string;
  amountUsdCents: number;
  chargeBrlCents: number;
  totalBrlCents: number;
  paypalOrderId: string;
  paypalCaptureId: string | null;
  payerEmail: string | null;
  status: InternationalPaymentStatus;
  rawPayload: unknown;
  createdAt: string;
  updatedAt: string;
};

const memory = new Map<string, InternationalPayment>();

function parsePayload(raw: unknown): InternationalPayment {
  if (raw && typeof raw === "object") return raw as InternationalPayment;
  return JSON.parse(String(raw)) as InternationalPayment;
}

async function readFromSql(
  query: (
    sql: NonNullable<ReturnType<typeof getSql>>,
  ) => PromiseLike<Array<Record<string, unknown>>>,
): Promise<InternationalPayment | null> {
  const sql = getSql();
  if (!sql) return null;
  await ensureSchema();
  const rows = await query(sql);
  const row = rows[0];
  if (!row) return null;
  const payment = parsePayload(row.payload);
  memory.set(payment.id, payment);
  return payment;
}

export async function saveInternationalPayment(payment: InternationalPayment): Promise<void> {
  memory.set(payment.id, payment);
  const sql = getSql();
  if (!sql) return;
  await ensureSchema();
  await sql`
    INSERT INTO international_payments (id, booking_id, paypal_order_id, paypal_capture_id, status, payload)
    VALUES (
      ${payment.id},
      ${payment.bookingId},
      ${payment.paypalOrderId},
      ${payment.paypalCaptureId},
      ${payment.status},
      ${JSON.stringify(payment)}
    )
    ON CONFLICT (id) DO UPDATE SET
      booking_id = EXCLUDED.booking_id,
      paypal_order_id = EXCLUDED.paypal_order_id,
      paypal_capture_id = EXCLUDED.paypal_capture_id,
      status = EXCLUDED.status,
      payload = EXCLUDED.payload
  `;
}

/**
 * Marca PAID só se o pedido ainda não estava pago.
 * Retorna o registro anterior quando outro request já confirmou.
 */
export async function claimInternationalPaymentPaid(
  paid: InternationalPayment,
): Promise<{ claimed: boolean; payment: InternationalPayment }> {
  const sql = getSql();
  if (!sql) {
    const current = memory.get(paid.id);
    if (!current) return { claimed: false, payment: paid };
    if (current.status !== "PENDING" && current.status !== "APPROVED") {
      return { claimed: false, payment: current };
    }
    memory.set(paid.id, paid);
    return { claimed: true, payment: paid };
  }

  await ensureSchema();
  const rows = await sql`
    UPDATE international_payments
    SET
      booking_id = ${paid.bookingId},
      paypal_order_id = ${paid.paypalOrderId},
      paypal_capture_id = ${paid.paypalCaptureId},
      status = 'PAID',
      payload = ${JSON.stringify(paid)}
    WHERE id = ${paid.id}
      AND status IN ('PENDING', 'APPROVED')
    RETURNING id
  `;

  if (rows.length === 0) {
    const existing = await findInternationalPaymentById(paid.id);
    if (existing) return { claimed: false, payment: existing };
  }

  memory.set(paid.id, paid);
  return { claimed: true, payment: paid };
}

export async function findInternationalPaymentByOrderId(
  orderId: string,
): Promise<InternationalPayment | null> {
  const fromSql = await readFromSql(
    (sql) => sql`
      SELECT payload FROM international_payments
      WHERE paypal_order_id = ${orderId}
      LIMIT 1
    `,
  );
  if (fromSql) return fromSql;
  if (getSql()) return null;
  for (const payment of memory.values()) {
    if (payment.paypalOrderId === orderId) return payment;
  }
  return null;
}

export async function findInternationalPaymentByCaptureId(
  captureId: string,
): Promise<InternationalPayment | null> {
  const fromSql = await readFromSql(
    (sql) => sql`
      SELECT payload FROM international_payments
      WHERE paypal_capture_id = ${captureId}
      LIMIT 1
    `,
  );
  if (fromSql) return fromSql;
  if (getSql()) return null;
  for (const payment of memory.values()) {
    if (payment.paypalCaptureId === captureId) return payment;
  }
  return null;
}

export async function findInternationalPaymentById(
  id: string,
): Promise<InternationalPayment | null> {
  const fromSql = await readFromSql(
    (sql) => sql`
      SELECT payload FROM international_payments WHERE id = ${id} LIMIT 1
    `,
  );
  if (fromSql) return fromSql;
  if (getSql()) return null;
  return memory.get(id) ?? null;
}

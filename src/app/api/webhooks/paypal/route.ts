import { NextResponse } from "next/server";
import { verifyPayPalWebhook } from "@/lib/paypal/client";
import {
  findInternationalPaymentByCaptureId,
  findInternationalPaymentById,
  findInternationalPaymentByOrderId,
} from "@/lib/paypal/international-payments";
import {
  applyInternationalRefund,
  markInternationalPaymentPaid,
  markInternationalPaymentStatus,
} from "@/lib/paypal/settle";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

type PayPalEvent = {
  event_type?: string;
  resource?: {
    id?: string;
    custom_id?: string;
    status?: string;
    supplementary_data?: { related_ids?: { order_id?: string; capture_id?: string } };
    amount?: { currency_code?: string; value?: string };
    seller_payable_breakdown?: {
      total_refunded_amount?: { currency_code?: string; value?: string };
    };
    links?: Array<{ href?: string; rel?: string }>;
  };
};

function captureIdFromLinks(links: Array<{ href?: string; rel?: string }> | undefined): string {
  const up = links?.find((link) => link.rel === "up")?.href ?? "";
  const match = up.match(/\/captures\/([^/?#]+)/);
  return match?.[1] ?? "";
}

export async function POST(request: Request) {
  await ensureStoreReady();
  const body = (await request.json().catch(() => null)) as PayPalEvent | null;
  if (!body) {
    return NextResponse.json({ error: "Payload inválido" }, { status: 400 });
  }

  const verified = await verifyPayPalWebhook({ headers: request.headers, body });
  if (!verified) {
    return NextResponse.json({ error: "Assinatura inválida" }, { status: 401 });
  }

  const eventType = body.event_type ?? "";
  const resource = body.resource ?? {};
  let orderId = resource.supplementary_data?.related_ids?.order_id ?? "";
  const captureId =
    resource.supplementary_data?.related_ids?.capture_id ||
    captureIdFromLinks(resource.links) ||
    resource.id ||
    "";
  if (!orderId && resource.custom_id) {
    const byCustom = await findInternationalPaymentById(resource.custom_id);
    orderId = byCustom?.paypalOrderId ?? "";
  }

  switch (eventType) {
    case "PAYMENT.CAPTURE.COMPLETED": {
      if (!orderId) {
        return NextResponse.json({ ok: true, ignored: true });
      }
      const settled = await markInternationalPaymentPaid({
        orderId,
        capture: {
          status: resource.status ?? "",
          captureId: captureId || null,
          currency: resource.amount?.currency_code ?? null,
          amountUsd: resource.amount?.value ?? null,
          payerEmail: null,
          customId: resource.custom_id ?? null,
          raw: body,
        },
      });
      if (!settled.ok) {
        return NextResponse.json({ error: settled.error }, { status: 409 });
      }
      return NextResponse.json({ ok: true, alreadyPaid: settled.alreadyPaid });
    }
    case "PAYMENT.CAPTURE.DENIED": {
      if (orderId) await markInternationalPaymentStatus(orderId, "FAILED", body);
      return NextResponse.json({ ok: true });
    }
    case "PAYMENT.CAPTURE.REFUNDED": {
      const payment =
        (captureId ? await findInternationalPaymentByCaptureId(captureId) : null) ??
        (orderId ? await findInternationalPaymentByOrderId(orderId) : null);
      if (payment) {
        await applyInternationalRefund({
          orderId: payment.paypalOrderId,
          refundedUsd: resource.amount?.value ?? null,
          totalRefundedUsd: resource.seller_payable_breakdown?.total_refunded_amount?.value ?? null,
          raw: body,
        });
      }
      return NextResponse.json({ ok: true });
    }
    default:
      return NextResponse.json({ ok: true, ignored: true });
  }
}

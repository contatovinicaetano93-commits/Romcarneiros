import { NextResponse } from "next/server";
import { assertBookableServiceIds } from "@/lib/catalog";
import { isOperationOpenDate } from "@/lib/constants";
import { isPayPalConfigured } from "@/lib/paypal/client";
import { quoteInternationalCharge, type InternationalPaymentType } from "@/lib/paypal/money";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

function parsePaymentType(raw: string | null): InternationalPaymentType | null {
  if (raw === "DEPOSIT" || raw === "FULL_SERVICE") return raw;
  return null;
}

export async function GET(request: Request) {
  await ensureStoreReady();
  if (!isPayPalConfigured()) {
    return NextResponse.json(
      { error: "Checkout internacional ainda não está configurado." },
      { status: 503 },
    );
  }
  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date")?.trim() ?? "";
  const serviceIds = (searchParams.get("serviceIds") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const paymentType = parsePaymentType(searchParams.get("paymentType"));

  if (!date || !isOperationOpenDate(date) || !paymentType || serviceIds.length === 0) {
    return NextResponse.json({ error: "Dados incompletos" }, { status: 400 });
  }
  const bookable = assertBookableServiceIds(serviceIds);
  if (!bookable.ok) {
    return NextResponse.json({ error: bookable.error }, { status: 400 });
  }

  const quoted = quoteInternationalCharge({ serviceIds, date, paymentType });
  if (!quoted.ok) {
    return NextResponse.json({ error: quoted.error }, { status: 400 });
  }

  return NextResponse.json(
    {
      currency: "USD",
      amountUsd: quoted.quote.amountUsd,
      paymentType,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

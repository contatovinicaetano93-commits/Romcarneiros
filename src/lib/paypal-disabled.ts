import { NextResponse } from "next/server";

/** PayPal saiu da operação. As rotas públicas não criam reserva nem cobrança. */
export function paypalDisabledResponse(): NextResponse {
  return NextResponse.json(
    { error: "Pagamento internacional indisponível." },
    { status: 410, headers: { "Cache-Control": "no-store" } },
  );
}

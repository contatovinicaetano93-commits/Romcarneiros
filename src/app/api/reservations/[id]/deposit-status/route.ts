import { NextResponse } from "next/server";
import { getItauCobStatus } from "@/lib/payments/itau/client";
import { applyItauPaymentEvent } from "@/lib/payments/reconcile";
import {
  ensureStoreReady,
  findLedgerByExternalReference,
  getReservation,
} from "@/lib/store";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * Status público do sinal (sem PII) — usado pelo formulário para
 * mostrar "Pagamento realizado!" assim que o PIX confirma.
 * Se ainda estiver pending, consulta a cob no Itaú (fallback do webhook).
 */
export async function GET(_request: Request, context: RouteContext) {
  await ensureStoreReady();

  const { id } = await context.params;
  const reservation = getReservation(id);
  if (!reservation) {
    return NextResponse.json({ error: "Reserva não encontrada" }, { status: 404 });
  }

  const ledger = reservation.depositExternalReference
    ? findLedgerByExternalReference(reservation.depositExternalReference)
    : undefined;

  let status = ledger?.status ?? "pending";
  let amountCents = ledger?.amountCents ?? reservation.depositCents;
  let paidAt = ledger?.paidAt ?? null;

  if (status !== "paid" && reservation.depositExternalReference) {
    const cob = await getItauCobStatus(reservation.depositExternalReference);
    if (cob?.paid) {
      const result = await applyItauPaymentEvent({
        status: "paid",
        externalReference: reservation.depositExternalReference,
        providerPaymentId: cob.endToEndId || cob.txid,
        nsu: cob.endToEndId || undefined,
        amountCents: cob.amountCents ?? amountCents,
        paidAt: cob.paidAt || new Date().toISOString(),
        channel: "pix_conta",
      });
      if (result.ok && result.entry) {
        status = result.entry.status;
        amountCents = result.entry.amountCents;
        paidAt = result.entry.paidAt;
      }
    }
  }

  const refreshed = getReservation(id);

  return NextResponse.json(
    {
      reservationId: id,
      reservationStatus: refreshed?.status ?? reservation.status,
      deposit: {
        status,
        amountCents,
        paidAt,
        externalReference: reservation.depositExternalReference ?? null,
      },
      confirmed: status === "paid" || refreshed?.status === "confirmed",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

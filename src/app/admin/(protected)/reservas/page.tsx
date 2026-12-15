import Link from "next/link";
import { CancelReservationButton } from "@/components/admin/CancelReservationButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { ReservationExpandable } from "@/components/admin/ReservationExpandable";
import { RestanteSettleCard } from "@/components/admin/RestanteSettleCard";
import { formatBRL, formatDate } from "@/lib/format";
import { RESERVATION_STATUS_LABEL } from "@/lib/labels";
import { OPERATION } from "@/lib/constants";
import { buildReservationDetail } from "@/lib/reservation-detail";
import { ensureStoreReady, findPendingRestante, listReservations } from "@/lib/store";

export const dynamic = "force-dynamic";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function amountBrlFromCents(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

function suggestedRestanteCents(totalCents: number | null, depositCents: number): number | null {
  if (totalCents == null) return null;
  return Math.max(totalCents - depositCents, 0);
}

export default async function ReservasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureStoreReady();
  const params = await searchParams;
  const baixa = firstParam(params.baixa);
  const cancelar = firstParam(params.cancelar);
  const flashCliente = firstParam(params.cliente);
  const msg = firstParam(params.msg);
  const reservations = listReservations();

  return (
    <div>
      <PageHeader
        title="Reservas"
        description={`Pedidos do site. Sinal ${OPERATION.depositPercent}% via PIX Conta; restante na maquininha. Toque no card para detalhe, baixa ou cancelar.`}
      />

      {baixa === "ok" ? (
        <p className="mt-4 rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Restante baixado. A reserva foi marcada como concluída.
        </p>
      ) : null}
      {baixa === "erro" ? (
        <p className="mt-4 rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível baixar o restante."}
        </p>
      ) : null}
      {cancelar === "ok" ? (
        <p className="mt-4 rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Reserva cancelada{flashCliente ? ` de ${flashCliente}` : ""}. Horário liberado.
        </p>
      ) : null}
      {cancelar === "erro" ? (
        <p className="mt-4 rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível cancelar a reserva."}
        </p>
      ) : null}

      <p className="mt-4 text-sm text-ink/55">
        Fluxo principal da Amanda:{" "}
        <Link href="/admin/caixa" className="font-medium text-sea underline-offset-2 hover:underline">
          Caixa → Baixa na maquininha
        </Link>
        .
      </p>

      <div className="mt-6 space-y-3">
        {reservations.length === 0 ? (
          <p className="rounded-2xl border border-ink/10 bg-foam px-4 py-6 text-sm text-ink/50">
            Nenhuma reserva ainda.
          </p>
        ) : (
          reservations.map((r) => {
            const detail = buildReservationDetail(r);
            const pending = findPendingRestante(r.id);
            const suggested = suggestedRestanteCents(r.totalCents, r.depositCents);
            const settleCents = pending?.amountCents ?? suggested;
            const canSettle =
              settleCents != null &&
              settleCents > 0 &&
              (r.status === "confirmed" ||
                (r.status === "pending_deposit" && Boolean(pending)));

            return (
              <ReservationExpandable
                key={r.id}
                detail={detail}
                summary={
                  <>
                    <p className="font-medium text-ink">{r.customerName}</p>
                    <p className="text-xs text-ink/50">
                      {formatDate(r.date)} · {r.startTime}
                      {detail.endTime ? `–${detail.endTime}` : ""} ·{" "}
                      {RESERVATION_STATUS_LABEL[r.status]}
                    </p>
                    <p className="mt-1 text-xs text-ink/45">
                      Restante: {detail.money.remainingLabel}
                      {detail.windows.length > 0
                        ? ` · ${detail.windows.map((w) => w.name).join(", ")}`
                        : ""}
                    </p>
                  </>
                }
                actions={
                  <div className="space-y-3">
                    {canSettle && settleCents != null ? (
                      <RestanteSettleCard
                        reservationId={r.id}
                        customerName={r.customerName}
                        dateLabel={formatDate(r.date)}
                        timeLabel={r.startTime}
                        amountBrl={amountBrlFromCents(settleCents)}
                        amountLabel={formatBRL(settleCents)}
                        nextPath="/admin/reservas"
                        actionsOnly
                      />
                    ) : r.status === "completed" ? (
                      <p className="text-sm text-ink/45">Quitado</p>
                    ) : r.status === "cancelled" ? (
                      <p className="text-sm text-ink/45">Reserva cancelada</p>
                    ) : null}
                    {r.status === "pending_deposit" ||
                    r.status === "confirmed" ||
                    r.status === "no_show" ? (
                      <CancelReservationButton
                        reservationId={r.id}
                        customerName={r.customerName}
                        nextPath="/admin/reservas"
                      />
                    ) : null}
                  </div>
                }
              />
            );
          })
        )}
      </div>
    </div>
  );
}

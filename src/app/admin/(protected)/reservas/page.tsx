import { settleRestanteAction } from "@/app/admin/actions";
import { PageHeader } from "@/components/admin/PageHeader";
import { ReservationExpandable } from "@/components/admin/ReservationExpandable";
import { formatBRL, formatDate } from "@/lib/format";
import { RESERVATION_STATUS_LABEL } from "@/lib/labels";
import { OPERATION } from "@/lib/constants";
import { buildReservationDetail } from "@/lib/reservation-detail";
import { ensureStoreReady, findPendingRestante, listReservations } from "@/lib/store";

export const dynamic = "force-dynamic";

function suggestedRestanteCents(totalCents: number | null, depositCents: number): number | null {
  if (totalCents == null) return null;
  return Math.max(totalCents - depositCents, 0);
}

export default async function ReservasPage() {
  await ensureStoreReady();
  const reservations = listReservations();

  return (
    <div>
      <PageHeader
        title="Reservas"
        description={`Pedidos do site. Sinal ${OPERATION.depositPercent}% via PIX Conta; restante (PIX Rede ou cartão) com baixa na chegada. Toque no card para ver serviços, horários e o que falta pagar.`}
      />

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
            const canSettle =
              r.status === "confirmed" ||
              (r.status === "pending_deposit" && Boolean(pending));

            const settleForm = canSettle ? (
              <form action={settleRestanteAction} className="flex flex-col gap-2 sm:max-w-sm">
                <input type="hidden" name="reservationId" value={r.id} />
                <input
                  name="amountBrl"
                  inputMode="decimal"
                  defaultValue={
                    pending
                      ? (pending.amountCents / 100).toFixed(2).replace(".", ",")
                      : suggested != null
                        ? (suggested / 100).toFixed(2).replace(".", ",")
                        : ""
                  }
                  className="rounded-lg border border-ink/10 bg-mist px-2 py-1.5 text-sm outline-none ring-olive focus:ring-2"
                />
                <select
                  name="channel"
                  defaultValue="card_machine"
                  className="rounded-lg border border-ink/10 bg-mist px-2 py-1.5 text-sm outline-none ring-olive focus:ring-2"
                >
                  <option value="card_machine">Crédito/Débito</option>
                  <option value="pix_rede">PIX Rede</option>
                </select>
                <input
                  name="nsu"
                  placeholder="NSU (opcional)"
                  className="rounded-lg border border-ink/10 bg-mist px-2 py-1.5 text-sm outline-none ring-olive focus:ring-2"
                />
                <button
                  type="submit"
                  className="relative z-10 cta-green min-h-10 rounded-full px-3 py-2 text-xs font-semibold"
                >
                  Dar baixa no restante
                </button>
                {pending ? (
                  <span className="text-xs text-ink/45">
                    Pendente: {formatBRL(pending.amountCents)}
                  </span>
                ) : null}
              </form>
            ) : r.status === "completed" ? (
              <p className="text-sm text-ink/45">Quitado</p>
            ) : null;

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
                actions={settleForm}
              />
            );
          })
        )}
      </div>
    </div>
  );
}

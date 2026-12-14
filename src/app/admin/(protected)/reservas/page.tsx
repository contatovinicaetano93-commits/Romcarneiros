import { settleRestanteAction } from "@/app/admin/actions";
import { PageHeader } from "@/components/admin/PageHeader";
import { formatBRL } from "@/lib/format";
import { RESERVATION_STATUS_LABEL } from "@/lib/labels";
import { OPERATION } from "@/lib/constants";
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
        description={`Pedidos do site. Sinal ${OPERATION.depositPercent}% via PIX Conta; restante (PIX Rede ou cartão) com baixa na chegada.`}
      />
      <div className="mt-6 overflow-x-auto rounded-2xl border border-ink/10 bg-foam">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-ink/10 text-ink/50">
            <tr>
              <th className="px-4 py-3 font-medium">Cliente</th>
              <th className="px-4 py-3 font-medium">Data</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Restante</th>
            </tr>
          </thead>
          <tbody>
            {reservations.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-ink/50">
                  Nenhuma reserva ainda.
                </td>
              </tr>
            ) : (
              reservations.map((r) => {
                const pending = findPendingRestante(r.id);
                const suggested = suggestedRestanteCents(r.totalCents, r.depositCents);
                const canSettle =
                  r.status === "confirmed" ||
                  (r.status === "pending_deposit" && Boolean(pending));

                return (
                  <tr key={r.id} className="border-t border-ink/5 align-top">
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{r.customerName}</p>
                      <p className="text-xs text-ink/55">{r.customerPhone}</p>
                      <p className="font-mono text-xs text-ink/40">{r.id}</p>
                    </td>
                    <td className="px-4 py-3">
                      {r.date} {r.startTime}
                    </td>
                    <td className="px-4 py-3">{RESERVATION_STATUS_LABEL[r.status]}</td>
                    <td className="px-4 py-3">
                      {r.status === "completed" ? (
                        <span className="text-ink/50">Quitado</span>
                      ) : canSettle ? (
                        <form action={settleRestanteAction} className="flex flex-col gap-2 sm:max-w-xs">
                          <input type="hidden" name="reservationId" value={r.id} />
                          <input
                            name="amountBrl"
                            inputMode="decimal"
                            placeholder={
                              pending
                                ? (pending.amountCents / 100).toFixed(2).replace(".", ",")
                                : suggested != null
                                  ? (suggested / 100).toFixed(2).replace(".", ",")
                                  : "Valor R$"
                            }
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
                      ) : (
                        <span className="text-ink/40">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

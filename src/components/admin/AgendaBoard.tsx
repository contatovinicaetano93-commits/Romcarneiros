import { CancelReservationButton } from "@/components/admin/CancelReservationButton";
import { ReservationExpandable } from "@/components/admin/ReservationExpandable";
import { RestanteSettleCard } from "@/components/admin/RestanteSettleCard";
import { formatBRL, formatDate } from "@/lib/format";
import { buildReservationDetail } from "@/lib/reservation-detail";
import type { LedgerEntry, Reservation, ReservationStatus } from "@/lib/types";

type AgendaBoardProps = {
  reservations: Reservation[];
  pendingByReservationId?: Map<string, LedgerEntry>;
};

function amountBrlFromCents(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

function canCancelReservation(status: ReservationStatus): boolean {
  switch (status) {
    case "pending_deposit":
    case "confirmed":
    case "no_show":
      return true;
    case "cancelled":
    case "completed":
      return false;
    default: {
      const _never: never = status;
      return _never;
    }
  }
}

export function AgendaBoard({
  reservations,
  pendingByReservationId = new Map(),
}: AgendaBoardProps) {
  const sorted = [...reservations].sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate !== 0) return byDate;
    return a.startTime.localeCompare(b.startTime);
  });

  if (sorted.length === 0) {
    return (
      <div className="rounded-2xl border border-ink/10 bg-foam p-6 text-sm text-ink/60">
        Nenhuma reserva ainda. Quando o site receber pedidos, eles aparecem aqui por data e horário.
      </div>
    );
  }

  const byDate = new Map<string, Reservation[]>();
  for (const reservation of sorted) {
    const list = byDate.get(reservation.date) ?? [];
    list.push(reservation);
    byDate.set(reservation.date, list);
  }

  return (
    <div className="space-y-6">
      {[...byDate.entries()].map(([date, items]) => (
        <section key={date}>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-[0.12em] text-olive">
            {formatDate(date)}
          </h3>
          <ul className="space-y-3">
            {items.map((reservation) => {
              const detail = buildReservationDetail(reservation);
              const pending = pendingByReservationId.get(reservation.id);
              const canSettleHere =
                pending != null &&
                (reservation.status === "confirmed" || reservation.status === "pending_deposit");
              const canCancelHere = canCancelReservation(reservation.status);
              const hasActions = (canSettleHere && pending != null) || canCancelHere;

              return (
                <li key={reservation.id}>
                  <ReservationExpandable
                    detail={detail}
                    actions={
                      hasActions ? (
                        <div className="space-y-3">
                          {canSettleHere && pending ? (
                            <RestanteSettleCard
                              reservationId={reservation.id}
                              customerName={reservation.customerName}
                              dateLabel={formatDate(reservation.date)}
                              timeLabel={reservation.startTime}
                              amountBrl={amountBrlFromCents(pending.amountCents)}
                              amountLabel={formatBRL(pending.amountCents)}
                              nextPath="/admin/agenda"
                              actionsOnly
                            />
                          ) : null}
                          {canCancelHere ? (
                            <CancelReservationButton
                              reservationId={reservation.id}
                              customerName={reservation.customerName}
                              nextPath="/admin/agenda"
                            />
                          ) : null}
                        </div>
                      ) : undefined
                    }
                  />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

import { ReservationExpandable } from "@/components/admin/ReservationExpandable";
import { formatDate } from "@/lib/format";
import { buildReservationDetail } from "@/lib/reservation-detail";
import type { Reservation } from "@/lib/types";

type AgendaBoardProps = {
  reservations: Reservation[];
};

export function AgendaBoard({ reservations }: AgendaBoardProps) {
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
            {items.map((reservation) => (
              <li key={reservation.id}>
                <ReservationExpandable detail={buildReservationDetail(reservation)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

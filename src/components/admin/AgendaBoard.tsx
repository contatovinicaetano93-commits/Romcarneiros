import { RESERVATION_STATUS_LABEL } from "@/lib/labels";
import { formatBRL } from "@/lib/format";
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
            {date}
          </h3>
          <ul className="divide-y divide-ink/10 rounded-2xl border border-ink/10 bg-foam">
            {items.map((reservation) => (
              <li key={reservation.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <p className="font-medium text-ink">
                    {reservation.startTime} · {reservation.customerName}
                  </p>
                  <p className="text-xs text-ink/50">
                    {reservation.customerPhone} · {RESERVATION_STATUS_LABEL[reservation.status]}
                  </p>
                </div>
                <p className="text-xs text-ink/55">
                  {reservation.totalCents != null
                    ? formatBRL(reservation.totalCents)
                    : "Total a definir"}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

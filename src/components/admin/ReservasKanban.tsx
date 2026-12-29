import Link from "next/link";
import { CancelReservationButton } from "@/components/admin/CancelReservationButton";
import { ChangeProfessionalForm } from "@/components/admin/ChangeProfessionalForm";
import { NoShowReservationButton } from "@/components/admin/NoShowReservationButton";
import { professionalChoicesForDetail } from "@/lib/professional-choices";
import { CompletePrepaidButton } from "@/components/admin/CompletePrepaidButton";
import { EncaixeChargeButton } from "@/components/admin/EncaixeChargeButton";
import { RescheduleReservationForm } from "@/components/admin/RescheduleReservationForm";
import { RestanteSettleCard } from "@/components/admin/RestanteSettleCard";
import { formatBRL, formatDate } from "@/lib/format";
import { unpaidReservationMessage } from "@/lib/unpaid-reservation-message";
import type { ReservationDetailModel } from "@/lib/reservation-detail";
import type { RescheduleOptions } from "@/lib/reschedule-types";
import type { Reservation } from "@/lib/types";
import { clientWhatsappUrl } from "@/lib/whatsapp";

export type ReservasKanbanItem = {
  reservation: Reservation;
  detail: ReservationDetailModel;
  settleCents: number | null;
  canChargeDeposit: boolean;
  rescheduleOptions?: RescheduleOptions;
};

const COLUMNS: Array<{
  id: string;
  title: string;
  hint: string;
  match: (status: Reservation["status"]) => boolean;
  tone: string;
}> = [
  {
    id: "pending",
    title: "Não atender",
    hint: "Ainda não pagou. O horário cai se o pagamento não entrar.",
    match: (status) => status === "pending_deposit",
    tone: "border-amber-200 bg-amber-50",
  },
  {
    id: "ready",
    title: "Pode atender",
    hint: "Pagamento ok. Estas clientes podem ser atendidas.",
    match: (status) => status === "confirmed",
    tone: "border-olive/20 bg-olive/5",
  },
  {
    id: "done",
    title: "Já terminou",
    hint: "Atendimento concluído ou falta marcada.",
    match: (status) => status === "completed" || status === "no_show",
    tone: "border-ink/10 bg-mist",
  },
  {
    id: "cancelled",
    title: "Canceladas",
    hint: "Horário já liberado.",
    match: (status) => status === "cancelled",
    tone: "border-ink/10 bg-foam",
  },
];

function amountBrlFromCents(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export function ReservasKanban({ items }: { items: ReservasKanbanItem[] }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink/60">
        Cada coluna é uma etapa. No celular, deslize para o lado. Para encaixar alguém em horário
        livre, abra a Agenda.
      </p>
      <div className="flex gap-3 overflow-x-auto pb-2">
        {COLUMNS.map((column) => {
          const columnItems = items
            .filter((item) => column.match(item.reservation.status))
            .sort((a, b) => {
              const byDate = a.reservation.date.localeCompare(b.reservation.date);
              if (byDate !== 0) return byDate;
              return a.reservation.startTime.localeCompare(b.reservation.startTime);
            });
          return (
            <section
              key={column.id}
              className={`w-[85vw] shrink-0 rounded-2xl border p-3 sm:w-72 ${column.tone}`}
            >
              <h2 className="font-sans text-base font-semibold text-ink">{column.title}</h2>
              <p className="mt-1 text-xs text-ink/55">{column.hint}</p>
              <p className="mt-2 text-xs font-medium text-ink/45">
                {columnItems.length} {columnItems.length === 1 ? "ficha" : "fichas"}
              </p>
              <div className="mt-3 space-y-2">
                {columnItems.length === 0 ? (
                  <p className="rounded-xl bg-white/70 px-3 py-4 text-sm text-ink/45">Nenhuma aqui.</p>
                ) : (
                  columnItems.map((item) => <KanbanCard key={item.reservation.id} item={item} />)
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function KanbanCard({ item }: { item: ReservasKanbanItem }) {
  const { reservation, detail, settleCents } = item;
  const whatsappUrl = clientWhatsappUrl(reservation.customerPhone);
  const canSettle =
    settleCents != null &&
    settleCents > 0 &&
    (reservation.status === "confirmed" ||
      (reservation.status === "pending_deposit" && detail.money.remainingSource === "ledger"));

  return (
    <article className="rounded-xl border border-ink/10 bg-white px-3 py-3">
      <p className="font-medium text-ink">{reservation.customerName}</p>
      {reservation.status === "pending_deposit" ? (
        <p className="mt-1 text-xs font-medium text-ink">
          {unpaidReservationMessage({
            date: reservation.date,
            startTime: reservation.startTime,
            customerName: reservation.customerName,
            professionalNames: detail.windows.map((window) => window.professionalName),
          })}
        </p>
      ) : (
        <p className="text-xs text-ink/55">
          {formatDate(reservation.date)} · {reservation.startTime}
          {detail.endTime ? `–${detail.endTime}` : ""}
        </p>
      )}
      <p className="mt-1 text-xs text-ink/60">
        {detail.windows.map((window) => window.name).join(", ") || "Serviço"}
      </p>
      <p className="mt-1 text-xs text-ink/50">Restante: {detail.money.remainingLabel}</p>
      <div className="mt-2 flex flex-wrap gap-3">
        {whatsappUrl ? (
          <a
            href={whatsappUrl}
            className="inline-flex text-xs font-medium text-olive"
            target="_blank"
            rel="noreferrer"
          >
            Chamar no WhatsApp
          </a>
        ) : null}
        <Link
          href={`/admin/agenda?dia=${reservation.date}`}
          className="inline-flex text-xs font-medium text-olive"
        >
          Ver na agenda
        </Link>
      </div>
      <div className="mt-3 space-y-2">
        {item.canChargeDeposit ? (
          <EncaixeChargeButton reservationId={reservation.id} />
        ) : null}
        {canSettle && settleCents != null ? (
          <RestanteSettleCard
            reservationId={reservation.id}
            customerName={reservation.customerName}
            dateLabel={formatDate(reservation.date)}
            timeLabel={reservation.startTime}
            amountBrl={amountBrlFromCents(settleCents)}
            amountLabel={formatBRL(settleCents)}
            nextPath="/admin/reservas"
            actionsOnly
          />
        ) : null}
        {reservation.status === "confirmed" && settleCents === 0 ? (
          <CompletePrepaidButton reservationId={reservation.id} nextPath="/admin/reservas" />
        ) : null}
        {item.rescheduleOptions ? (
          <RescheduleReservationForm
            key={`${reservation.id}-${reservation.date}-${reservation.startTime}`}
            reservationId={reservation.id}
            options={item.rescheduleOptions}
            nextPath="/admin/reservas"
            movesWholeReservation={reservation.serviceIds.length > 1}
          />
        ) : null}
        {reservation.status === "confirmed" ? (
          <NoShowReservationButton
            reservationId={reservation.id}
            customerName={reservation.customerName}
            nextPath="/admin/reservas"
          />
        ) : null}
        {reservation.status !== "cancelled" && reservation.status !== "no_show" ? (
          <ChangeProfessionalForm
            reservationId={reservation.id}
            services={professionalChoicesForDetail(detail)}
            nextPath="/admin/reservas"
          />
        ) : null}
        {reservation.status !== "cancelled" ? (
          <CancelReservationButton
            reservationId={reservation.id}
            customerName={reservation.customerName}
            nextPath="/admin/reservas"
          />
        ) : null}
      </div>
    </article>
  );
}

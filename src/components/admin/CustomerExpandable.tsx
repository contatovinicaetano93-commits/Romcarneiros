"use client";

import { useId, useState } from "react";
import { CancelReservationButton } from "@/components/admin/CancelReservationButton";
import { ChangeProfessionalForm } from "@/components/admin/ChangeProfessionalForm";
import { NoShowReservationButton } from "@/components/admin/NoShowReservationButton";
import { professionalChoicesForDetail } from "@/lib/professional-choices";
import { CompletePrepaidButton } from "@/components/admin/CompletePrepaidButton";
import { RescheduleReservationForm } from "@/components/admin/RescheduleReservationForm";
import { ReservationExpandable } from "@/components/admin/ReservationExpandable";
import { RestanteSettleCard } from "@/components/admin/RestanteSettleCard";
import { formatBRL, formatDate } from "@/lib/format";
import type { ReservationDetailModel } from "@/lib/reservation-detail";
import type { RescheduleOptions } from "@/lib/reschedule-types";
import type { ReservationStatus } from "@/lib/types";

type CustomerExpandableProps = {
  name: string;
  phone: string;
  reservationsCount: number;
  lastDate: string;
  reservations: ReservationDetailModel[];
  rescheduleOptions: Record<string, RescheduleOptions>;
};

function amountBrlFromCents(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

function canSettleRestante(detail: ReservationDetailModel): boolean {
  const cents = detail.money.remainingCents;
  if (cents == null || cents <= 0) return false;
  if (detail.status === "confirmed") return true;
  return detail.status === "pending_deposit" && detail.money.remainingSource === "ledger";
}

function canCancelReservation(status: ReservationStatus): boolean {
  switch (status) {
    case "pending_deposit":
    case "confirmed":
    case "completed":
    case "no_show":
      return true;
    case "cancelled":
      return false;
    default: {
      const _never: never = status;
      return _never;
    }
  }
}

export function CustomerExpandable({
  name,
  phone,
  reservationsCount,
  lastDate,
  reservations,
  rescheduleOptions,
}: CustomerExpandableProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const owingCount = reservations.filter(canSettleRestante).length;

  return (
    <div className="rounded-2xl border border-ink/10 bg-foam">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="relative z-10 flex w-full items-start justify-between gap-3 px-4 py-3 text-left text-sm"
      >
        <div className="min-w-0">
          <p className="font-medium text-ink">{name}</p>
          <p className="text-xs text-ink/50">{phone}</p>
          <p className="mt-1 text-xs text-ink/45">
            {reservationsCount} reserva{reservationsCount === 1 ? "" : "s"} · última{" "}
            {formatDate(lastDate)}
            {owingCount > 0
              ? ` · ${owingCount} restante${owingCount === 1 ? "" : "s"} em aberto`
              : ""}
          </p>
        </div>
        <span
          className={`shrink-0 text-ink/40 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        >
          ▾
        </span>
      </button>

      {open ? (
        <div id={panelId} className="space-y-3 px-4 pb-4">
          {reservations.length === 0 ? (
            <p className="text-sm text-ink/50">Sem reservas vinculadas.</p>
          ) : (
            reservations.map((detail) => {
              const settleCents = detail.money.remainingCents;
              const settle = canSettleRestante(detail) && settleCents != null;
              const canCancel = canCancelReservation(detail.status);
              const options = rescheduleOptions[detail.id];

              return (
                <ReservationExpandable
                  key={detail.id}
                  detail={detail}
                  defaultOpen={settle}
                  actions={
                    <div className="space-y-3">
                      {settle ? (
                        <RestanteSettleCard
                          reservationId={detail.id}
                          customerName={detail.customerName}
                          dateLabel={formatDate(detail.date)}
                          timeLabel={detail.startTime}
                          amountBrl={amountBrlFromCents(settleCents)}
                          amountLabel={formatBRL(settleCents)}
                          nextPath="/admin/clientes"
                          actionsOnly
                        />
                      ) : detail.status === "confirmed" && settleCents === 0 ? (
                        <CompletePrepaidButton reservationId={detail.id} nextPath="/admin/clientes" />
                      ) : detail.status === "completed" ? (
                        <p className="text-sm text-ink/45">Quitado</p>
                      ) : detail.status === "cancelled" ? (
                        <p className="text-sm text-ink/45">Reserva cancelada</p>
                      ) : detail.status === "no_show" ? (
                        <p className="text-sm text-ink/45">Falta marcada. Sinal permanece no caixa.</p>
                      ) : null}
                      {options ? (
                        <RescheduleReservationForm
                          key={`${detail.id}-${detail.date}-${detail.startTime}`}
                          reservationId={detail.id}
                          options={options}
                          nextPath="/admin/clientes"
                          movesWholeReservation={detail.windows.length > 1}
                        />
                      ) : null}
                      {detail.status === "confirmed" ? (
                        <NoShowReservationButton
                          reservationId={detail.id}
                          customerName={detail.customerName}
                          nextPath="/admin/clientes"
                        />
                      ) : null}
                      {detail.status !== "cancelled" && detail.status !== "no_show" ? (
                        <ChangeProfessionalForm
                          reservationId={detail.id}
                          services={professionalChoicesForDetail(detail)}
                          nextPath="/admin/clientes"
                        />
                      ) : null}
                      {canCancel ? (
                        <CancelReservationButton
                          reservationId={detail.id}
                          customerName={detail.customerName}
                          nextPath="/admin/clientes"
                        />
                      ) : null}
                    </div>
                  }
                />
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}

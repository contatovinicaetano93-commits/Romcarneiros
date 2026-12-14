"use client";

import { useId, useState } from "react";
import { ReservationExpandable } from "@/components/admin/ReservationExpandable";
import { formatDate } from "@/lib/format";
import type { ReservationDetailModel } from "@/lib/reservation-detail";

type CustomerExpandableProps = {
  name: string;
  phone: string;
  reservationsCount: number;
  lastDate: string;
  reservations: ReservationDetailModel[];
};

export function CustomerExpandable({
  name,
  phone,
  reservationsCount,
  lastDate,
  reservations,
}: CustomerExpandableProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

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
            reservations.map((detail) => (
              <ReservationExpandable key={detail.id} detail={detail} defaultOpen={false} />
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}

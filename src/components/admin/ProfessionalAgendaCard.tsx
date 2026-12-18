"use client";

import { useId, useState } from "react";
import { formatDate } from "@/lib/format";
import { RESERVATION_STATUS_LABEL } from "@/lib/labels";
import type { ProfessionalAgendaItem } from "@/lib/professional-agenda";

type ProfessionalAgendaCardProps = {
  name: string;
  roleLabel: string;
  notes?: string;
  serviceNames: string[];
  accessPin: string;
  panelHref: string;
  agenda: ProfessionalAgendaItem[];
};

export function ProfessionalAgendaCard({
  name,
  roleLabel,
  notes,
  serviceNames,
  accessPin,
  panelHref,
  agenda,
}: ProfessionalAgendaCardProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  const byDate = new Map<string, ProfessionalAgendaItem[]>();
  for (const item of agenda) {
    const list = byDate.get(item.date) ?? [];
    list.push(item);
    byDate.set(item.date, list);
  }

  return (
    <div className="rounded-2xl border border-ink/10 bg-foam px-4 py-3 text-sm">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="relative z-10 flex w-full items-start justify-between gap-3 text-left"
      >
        <div className="min-w-0">
          <p className="font-medium text-ink">{name}</p>
          <p className="text-xs text-ink/50">{roleLabel}</p>
          {notes ? <p className="mt-1 text-xs text-ink/55">{notes}</p> : null}
          <p className="mt-2 text-[11px] uppercase tracking-wide text-ink/40">
            Serviços no catálogo
          </p>
          <p className="mt-1 text-xs text-ink/65">{serviceNames.join(" · ")}</p>
          <p className="mt-2 text-xs text-ink/55">
            PIN{" "}
            <span className="font-mono font-semibold tracking-wider text-ink">{accessPin}</span>
            {" · "}
            {agenda.length} na agenda · toque para ver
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
        <div id={panelId} className="mt-3 space-y-3 border-t border-ink/10 pt-3">
          <p className="text-xs text-ink/50">
            Painel individual (só agenda):{" "}
            <a href={panelHref} className="font-medium text-sea underline-offset-2 hover:underline">
              /pro/{panelHref.split("/").pop()}
            </a>{" "}
            · PIN <span className="font-mono text-ink/70">{accessPin}</span>
          </p>
          {agenda.length === 0 ? (
            <p className="text-sm text-ink/45">Nenhum atendimento alocado ainda.</p>
          ) : (
            [...byDate.entries()].map(([date, items]) => (
              <section key={date}>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-olive">
                  {formatDate(date)}
                </h3>
                <ul className="space-y-2">
                  {items.map((item) => (
                    <li
                      key={`${item.reservationId}-${item.serviceId}-${item.startTime}`}
                      className="rounded-xl bg-mist/80 px-3 py-2"
                    >
                      <p className="font-medium text-ink">
                        {item.startTime}–{item.endTime} · {item.serviceName}
                      </p>
                      <p className="text-xs text-ink/55">
                        {item.customerName} · {item.customerPhone} ·{" "}
                        {RESERVATION_STATUS_LABEL[item.status]}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}

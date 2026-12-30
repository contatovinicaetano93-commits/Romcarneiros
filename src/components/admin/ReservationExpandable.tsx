"use client";

import { useId, useState, type ReactNode } from "react";
import { formatBRL, formatDate } from "@/lib/format";
import { RESERVATION_STATUS_LABEL } from "@/lib/labels";
import type { ReservationDetailModel } from "@/lib/reservation-detail";

type ReservationExpandableProps = {
  detail: ReservationDetailModel;
  /** Conteúdo da linha fechada (à esquerda do valor / seta). */
  summary?: ReactNode;
  /** Ações extras abertas (ex.: baixa do restante). */
  actions?: ReactNode;
  defaultOpen?: boolean;
};

export function ReservationDetailBody({
  detail,
  actions,
}: {
  detail: ReservationDetailModel;
  actions?: ReactNode;
}) {
  return (
    <div className="space-y-4 border-t border-ink/10 pt-3 text-sm">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <p className="text-[11px] uppercase tracking-wide text-ink/40">Total</p>
          <p className="font-medium text-ink">{detail.money.totalLabel}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wide text-ink/40">Sinal</p>
          <p className="font-medium text-ink">{detail.money.depositLabel}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wide text-ink/40">Restante</p>
          <p className="font-medium text-ink">{detail.money.remainingLabel}</p>
        </div>
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-wide text-ink/40">
          Serviços em sequência
          {detail.endTime ? ` · ${detail.startTime}–${detail.endTime}` : ""}
          {detail.durationMinutes ? ` (${detail.durationMinutes} min)` : ""}
        </p>
        {detail.windows.length === 0 ? (
          <p className="mt-1 text-ink/50">Nenhum serviço listado.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {detail.windows.map((window) => (
              <li
                key={`${detail.id}-${window.serviceId}-${window.startTime}`}
                className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-mist/80 px-3 py-2"
              >
                <span>
                  <span className="font-medium text-ink">{window.name}</span>
                  <span className="mt-0.5 block text-xs font-medium text-olive">
                    Profissional: {window.professionalName}
                  </span>
                  <span className="mt-0.5 block text-xs text-ink/50">
                    Preferência: {window.preferenceLabel}
                  </span>
                </span>
                <span className="text-xs text-ink/55">
                  {window.startTime}–{window.endTime}
                  {window.priceCents != null ? ` · ${formatBRL(window.priceCents)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-ink/45">
          Sequência do cliente + profissional de cada serviço. Ordem de chegada ocupa a agenda;
          entre profissionais livres, rodízio por carga e sorteio no empate.
        </p>
      </div>

      {detail.notes ? <p className="text-xs text-ink/55">Obs.: {detail.notes}</p> : null}

      {actions ? <div className="pt-1">{actions}</div> : null}
    </div>
  );
}

/**
 * Linha/card clicável: resumo fechado, detalhe (serviços, horários, valores) ao abrir.
 */
export function ReservationExpandable({
  detail,
  summary,
  actions,
  defaultOpen = false,
}: ReservationExpandableProps) {
  const [open, setOpen] = useState(defaultOpen);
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
        <div className="min-w-0 flex-1">
          {summary ?? (
            <>
              <p className="font-medium text-ink">
                {detail.startTime}
                {detail.endTime ? `–${detail.endTime}` : ""} · {detail.customerName}
              </p>
              <p className="text-xs text-ink/50">
                {formatDate(detail.date)} · {detail.customerPhone} ·{" "}
                {RESERVATION_STATUS_LABEL[detail.status]}
              </p>
              {detail.windows.length > 0 ? (
                <p className="mt-1 truncate text-xs text-ink/45">
                  {detail.windows
                    .map((w) => `${w.name} · ${w.professionalName}`)
                    .join(" · ")}
                </p>
              ) : null}
            </>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-xs text-ink/55">{detail.money.totalLabel}</span>
          <span
            className={`text-ink/40 transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden
          >
            ▾
          </span>
        </div>
      </button>

      {open ? (
        <div id={panelId} className="px-4 pb-4">
          <ReservationDetailBody detail={detail} actions={actions} />
        </div>
      ) : null}
    </div>
  );
}

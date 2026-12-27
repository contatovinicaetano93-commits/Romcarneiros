import Link from "next/link";
import { KpiCard } from "@/components/admin/KpiCard";
import { OPERATION } from "@/lib/constants";
import type { DayOverview } from "@/lib/day-overview";
import { formatDate } from "@/lib/format";

type DayOverviewPanelProps = {
  overview: DayOverview;
  /** Outros dias da temporada com reserva (atalhos). */
  busyDates?: string[];
};

export function DayOverviewPanel({ overview, busyDates = [] }: DayOverviewPanelProps) {
  const hasFloor = overview.reservationCount > 0;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-sans text-lg font-semibold text-ink">Dinâmica do dia</h2>
          <p className="mt-1 text-sm text-ink/55">
            {formatDate(overview.date)} — fichas, serviços e o que ainda falta receber.
          </p>
        </div>
        <form method="get" action="/admin" className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-medium uppercase tracking-wide text-ink/45">
            Dia
            <input
              type="date"
              name="dia"
              defaultValue={overview.date}
              min={OPERATION.startDate}
              max={OPERATION.endDate}
              className="ml-2 rounded-xl border border-ink/10 bg-foam px-3 py-2 text-sm text-ink outline-none ring-olive focus:ring-2"
            />
          </label>
          <button
            type="submit"
            className="rounded-full border border-ink/15 bg-mist px-4 py-2 text-sm font-medium text-ink transition hover:border-olive/40"
          >
            Ver
          </button>
          <Link
            href={`/admin/agenda?dia=${overview.date}`}
            className="rounded-full border border-olive/30 bg-olive/10 px-4 py-2 text-sm font-medium text-olive-deep transition hover:bg-olive/15"
          >
            Abrir agenda
          </Link>
          <Link
            href={`/admin/imprimir?dia=${overview.date}&modo=preenchida`}
            className="rounded-full border border-ink/15 bg-foam px-4 py-2 text-sm font-medium text-ink transition hover:border-olive/40"
          >
            Imprimir dia
          </Link>
          <Link
            href={`/admin/imprimir?dia=${overview.date}&modo=preenchida#planilha`}
            className="rounded-full border border-olive/30 bg-olive/10 px-4 py-2 text-sm font-medium text-olive-deep transition hover:bg-olive/15"
          >
            Planilha do dia
          </Link>
        </form>
      </div>

      {busyDates.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {busyDates.map((date) => (
            <Link
              key={date}
              href={`/admin?dia=${date}`}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                date === overview.date
                  ? "bg-olive text-foam"
                  : "border border-ink/10 bg-foam text-ink/70 hover:border-olive/30"
              }`}
            >
              {formatDate(date)}
            </Link>
          ))}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Fichas no dia"
          value={String(overview.reservationCount)}
          hint={
            overview.confirmedCount > 0
              ? `${overview.confirmedCount} confirmada${overview.confirmedCount === 1 ? "" : "s"}`
              : undefined
          }
          tone="sea"
        />
        <KpiCard
          label="Serviços agendados"
          value={String(overview.serviceCount)}
          hint={
            overview.byCategory.length > 0
              ? overview.byCategory.map((row) => `${row.label} ${row.count}`).join(" · ")
              : undefined
          }
        />
        <KpiCard
          label="Falta receber"
          value={overview.pendingRestanteLabel}
          hint={
            overview.pendingRestanteReservations > 0
              ? `${overview.pendingRestanteReservations} ficha${
                  overview.pendingRestanteReservations === 1 ? "" : "s"
                } com restante`
              : "Nada pendente neste dia"
          }
          tone={overview.pendingRestanteCents > 0 ? "warn" : "ok"}
        />
        <KpiCard
          label="Já recebido"
          value={overview.paidLabel}
          hint={`Previsto no dia: ${overview.expectedTotalLabel}`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <article className="rounded-2xl border border-ink/10 bg-foam p-5 lg:col-span-1">
          <h3 className="text-sm font-semibold text-ink">Status</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <StatusRow label="Confirmadas" value={overview.confirmedCount} />
            <StatusRow label="Aguardando sinal" value={overview.pendingDepositCount} />
            <StatusRow label="Concluídas" value={overview.completedCount} />
            <StatusRow label="No-show" value={overview.noShowCount} />
            <StatusRow label="Canceladas" value={overview.cancelledCount} muted />
          </ul>
          {overview.byCategory.length > 0 ? (
            <>
              <h3 className="mt-5 text-sm font-semibold text-ink">Por categoria</h3>
              <ul className="mt-3 space-y-2 text-sm">
                {overview.byCategory.map((row) => (
                  <StatusRow key={row.id} label={row.label} value={row.count} />
                ))}
              </ul>
            </>
          ) : null}
        </article>

        <article className="rounded-2xl border border-ink/10 bg-foam p-5 lg:col-span-2">
          <h3 className="text-sm font-semibold text-ink">Linha do dia</h3>
          {!hasFloor ? (
            <p className="mt-3 text-sm text-ink/55">
              Nenhuma ficha ativa neste dia. Escolha outra data ou cadastre uma entrada no balcão.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-ink/10">
              {overview.timeline.map((slot) => (
                <li
                  key={slot.reservationId}
                  className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-ink">
                      <span className="tabular-nums text-olive">{slot.startTime}</span>
                      {" · "}
                      {slot.customerName}
                    </p>
                    <p className="mt-0.5 text-ink/55">
                      {slot.serviceCount} serviço{slot.serviceCount === 1 ? "" : "s"}
                      {slot.serviceNames.length > 0
                        ? ` — ${slot.serviceNames.slice(0, 3).join(", ")}${
                            slot.serviceNames.length > 3 ? "…" : ""
                          }`
                        : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-medium uppercase tracking-wide text-ink/40">
                      {slot.statusLabel}
                    </p>
                    {slot.pendingRestanteLabel ? (
                      <p className="mt-0.5 font-semibold text-amber-800">
                        Falta {slot.pendingRestanteLabel}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-ink/45">Restante ok</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>
    </section>
  );
}

function StatusRow({
  label,
  value,
  muted = false,
}: {
  label: string;
  value: number;
  muted?: boolean;
}) {
  return (
    <li className="flex items-center justify-between rounded-xl bg-mist/70 px-3 py-2">
      <span className={muted ? "text-ink/45" : "text-ink/65"}>{label}</span>
      <span className={`font-semibold ${muted ? "text-ink/45" : "text-ink"}`}>{value}</span>
    </li>
  );
}

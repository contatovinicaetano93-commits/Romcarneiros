import { OPERATION } from "@/lib/constants";
import type { DonoSeasonOverview } from "@/lib/dono-overview";
import { formatDate } from "@/lib/format";

function peopleLabel(count: number): string {
  return count === 1 ? "1 pessoa" : `${count} pessoas`;
}

function atendimentosLabel(count: number): string {
  return count === 1 ? "1 atendimento" : `${count} atendimentos`;
}

export function DonoSeasonSection({ season }: { season: DonoSeasonOverview }) {
  return (
    <section className="mt-8">
      <h2 className="font-sans text-lg font-semibold text-ink">Temporada toda</h2>
      <p className="mt-1 text-sm text-ink/55">
        {formatDate(OPERATION.startDate)} a {formatDate(OPERATION.endDate)} · Villa Mouton
      </p>

      <div className="mt-4 rounded-3xl bg-olive px-5 py-6 text-foam">
        <p className="text-sm text-foam/75">{peopleLabel(season.reservationCount)} na temporada</p>
        <p className="mt-2 font-display text-3xl font-semibold leading-tight">
          Previsto {season.expectedLabel}
        </p>
        <p className="mt-2 text-base text-foam/85">
          Já entrou {season.paidLabel}
          {season.pendingCents > 0
            ? ` · ainda falta receber ${season.pendingLabel}`
            : " · nada pendente na operação"}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <article className="rounded-2xl border border-ink/10 bg-foam px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink/45">Clientes</p>
          <p className="mt-1 text-3xl font-bold text-ink">{season.reservationCount}</p>
        </article>
        <article className="rounded-2xl border border-ink/10 bg-foam px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink/45">Já recebido</p>
          <p className="mt-1 text-2xl font-bold text-ink">{season.paidLabel}</p>
        </article>
        <article className="rounded-2xl border border-ink/10 bg-foam px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink/45">Falta receber</p>
          <p className="mt-1 text-2xl font-bold text-ink">{season.pendingLabel}</p>
        </article>
        <article className="rounded-2xl border border-ink/10 bg-foam px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink/45">Previsto</p>
          <p className="mt-1 text-2xl font-bold text-ink">{season.expectedLabel}</p>
        </article>
      </div>

      <article className="mt-4 rounded-2xl border border-ink/10 bg-foam px-4 py-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink/45">
          Retido de canceladas
        </p>
        <p className="mt-1 text-2xl font-bold text-ink">{season.cancelledRetainedLabel}</p>
        <p className="mt-2 text-sm text-ink/55">
          {season.cancelledWithRetainedCount === 0
            ? "Nenhuma cancelada com valor retido."
            : `${season.cancelledWithRetainedCount} ${
                season.cancelledWithRetainedCount === 1 ? "reserva cancelada" : "reservas canceladas"
              } com pagamento mantido.`}{" "}
          Sinal {season.cancelledRetainedSinalLabel}
          {season.cancelledRetainedRestanteCents > 0
            ? ` · restante ${season.cancelledRetainedRestanteLabel}`
            : ""}
          . Esse valor fica à parte e não entra no já recebido da operação.
        </p>
      </article>

      {season.noShowCount > 0 ? (
        <p className="mt-3 text-sm text-ink/55">
          {season.noShowCount === 1 ? "1 falta marcada" : `${season.noShowCount} faltas marcadas`}.
          {season.noShowPaidCents > 0
            ? ` O valor já pago (${season.noShowPaidLabel}) continua no já recebido, como no painel do dia.`
            : ""}
        </p>
      ) : null}

      <ul className="mt-5 space-y-2 sm:hidden">
        {season.days.map((day) => (
          <li key={day.date} className="rounded-2xl border border-ink/10 bg-foam px-4 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <a href={`/dono?dia=${day.date}`} className="font-semibold text-olive">
                {formatDate(day.date)}
                {day.closed ? <span className="ml-2 text-xs font-medium text-ink/40">fechado</span> : null}
              </a>
              <p className="text-sm tabular-nums text-ink">
                {day.closed && day.reservationCount === 0
                  ? "—"
                  : day.reservationCount === 1
                    ? "1 reserva"
                    : `${day.reservationCount} reservas`}
              </p>
            </div>
            <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
              <div>
                <dt className="text-ink/45">Recebido</dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-ink">{day.paidLabel}</dd>
              </div>
              <div>
                <dt className="text-ink/45">Falta</dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-ink">{day.pendingLabel}</dd>
              </div>
              <div>
                <dt className="text-ink/45">Previsto</dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-ink">{day.expectedLabel}</dd>
              </div>
            </dl>
          </li>
        ))}
        <li className="rounded-2xl bg-olive px-4 py-3 text-foam">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-semibold">Total</p>
            <p className="text-sm tabular-nums">
              {season.reservationCount === 1 ? "1 reserva" : `${season.reservationCount} reservas`}
            </p>
          </div>
          <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
            <div>
              <dt className="text-foam/70">Recebido</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">{season.paidLabel}</dd>
            </div>
            <div>
              <dt className="text-foam/70">Falta</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">{season.pendingLabel}</dd>
            </div>
            <div>
              <dt className="text-foam/70">Previsto</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">{season.expectedLabel}</dd>
            </div>
          </dl>
        </li>
      </ul>

      <div className="mt-5 hidden overflow-x-auto rounded-2xl border border-ink/10 bg-foam sm:block">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="border-b border-ink/10 text-xs uppercase tracking-wide text-ink/45">
              <th className="px-3 py-3 font-semibold">Dia</th>
              <th className="px-3 py-3 text-right font-semibold">Reservas</th>
              <th className="px-3 py-3 text-right font-semibold">Recebido</th>
              <th className="px-3 py-3 text-right font-semibold">Falta</th>
              <th className="px-3 py-3 text-right font-semibold">Previsto</th>
            </tr>
          </thead>
          <tbody>
            {season.days.map((day) => (
              <tr key={day.date} className="border-b border-ink/5">
                <td className="px-3 py-3">
                  <a href={`/dono?dia=${day.date}`} className="font-semibold text-olive">
                    {formatDate(day.date)}
                  </a>
                  {day.closed ? (
                    <span className="mt-0.5 block text-[11px] text-ink/40">fechado</span>
                  ) : null}
                </td>
                <td className="px-3 py-3 text-right tabular-nums text-ink">
                  {day.closed && day.reservationCount === 0 ? "—" : day.reservationCount}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-ink">
                  {day.paidLabel}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-ink">
                  {day.pendingLabel}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-ink">
                  {day.expectedLabel}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-mist/80 font-semibold text-ink">
              <td className="px-3 py-3">Total</td>
              <td className="px-3 py-3 text-right tabular-nums">{season.reservationCount}</td>
              <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{season.paidLabel}</td>
              <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                {season.pendingLabel}
              </td>
              <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                {season.expectedLabel}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <h3 className="mt-6 font-sans text-base font-semibold text-ink">Por profissional</h3>
      <p className="mt-1 text-sm text-ink/55">
        Atendimentos confirmados ou concluídos. O valor é o total da ficha rateado pelos serviços.
      </p>
      <ul className="mt-3 space-y-2">
        {season.professionals.map((pro) => (
          <li
            key={pro.id}
            className="flex items-start justify-between gap-3 rounded-2xl border border-ink/10 bg-foam px-4 py-3"
          >
            <div className="min-w-0">
              <p className="truncate font-semibold text-ink">{pro.name}</p>
              <p className="text-sm text-ink/55">
                {pro.appointments > 0 ? atendimentosLabel(pro.appointments) : "sem atendimento"}
                {pro.reservationCount > 0
                  ? ` · ${pro.reservationCount === 1 ? "1 ficha" : `${pro.reservationCount} fichas`}`
                  : ""}
              </p>
            </div>
            <p className="shrink-0 text-right text-sm font-semibold tabular-nums text-ink">
              {pro.valueLabel}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

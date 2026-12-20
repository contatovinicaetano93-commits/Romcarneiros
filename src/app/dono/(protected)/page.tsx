import { signOutDono } from "@/app/dono/actions";
import { OPERATION } from "@/lib/constants";
import { buildDonoSnapshot, resolveDonoDate } from "@/lib/dono-overview";
import { formatBRL, formatDate } from "@/lib/format";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function peopleLabel(count: number): string {
  return count === 1 ? "1 pessoa" : `${count} pessoas`;
}

function atendimentosLabel(count: number): string {
  return count === 1 ? "1 atendimento" : `${count} atendimentos`;
}

function seasonLine(snapshot: ReturnType<typeof buildDonoSnapshot>): string {
  switch (snapshot.phase) {
    case "before":
      return `A temporada começa em ${formatDate(OPERATION.startDate)}. Enquanto isso, já dá para ver quem reservou.`;
    case "during":
      return (OPERATION.closedDates as readonly string[]).includes(snapshot.today)
        ? "Hoje o salão está fechado. Dá para olhar os outros dias."
        : `Hoje é ${formatDate(snapshot.today)}. Toque num dia para ver o movimento.`;
    case "after":
      return "A temporada em Carneiros chegou ao fim. Aqui fica o resumo.";
    default: {
      const _never: never = snapshot.phase;
      return _never;
    }
  }
}

function dayHeadline(snapshot: ReturnType<typeof buildDonoSnapshot>): string {
  const { day } = snapshot;
  if (snapshot.isClosed && day.reservationCount === 0) {
    return `${formatDate(day.date)} · salão fechado`;
  }
  if (day.reservationCount === 0) {
    return `${formatDate(day.date)} ainda está livre.`;
  }
  return `${formatDate(day.date)} · ${peopleLabel(day.reservationCount)}`;
}

export default async function DonoHomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureStoreReady();
  const params = await searchParams;
  const date = resolveDonoDate(firstParam(params.dia));
  const snapshot = buildDonoSnapshot(date);
  const { day, nextSlot } = snapshot;

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 pb-16">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-olive">
            ROM Carneiros
          </p>
          <h1 className="mt-1 font-display text-4xl font-semibold text-ink">
            {snapshot.greeting}, Henrique
          </h1>
          <p className="mt-2 text-base text-ink/65">{seasonLine(snapshot)}</p>
        </div>
        <form action={signOutDono}>
          <button
            type="submit"
            className="rounded-full border border-ink/15 px-3 py-2 text-sm font-medium text-ink/70"
          >
            Sair
          </button>
        </form>
      </header>

      <section className="mt-6 rounded-3xl bg-olive px-5 py-6 text-foam">
        <p className="text-sm text-foam/75">{dayHeadline(snapshot)}</p>
        <p className="mt-2 font-display text-3xl font-semibold leading-tight">
          {day.reservationCount === 0
            ? snapshot.isClosed
              ? "Sem atendimento neste dia"
              : "Ninguém marcado neste dia"
            : `Já entrou ${day.paidLabel}`}
        </p>
        {day.reservationCount > 0 ? (
          <p className="mt-2 text-base text-foam/85">
            {day.pendingRestanteCents > 0
              ? `Ainda falta receber ${day.pendingRestanteLabel}`
              : "Nada pendente neste dia"}
            {nextSlot ? ` · próximo às ${nextSlot.startTime}` : ""}
          </p>
        ) : null}
      </section>

      <section className="mt-4 grid grid-cols-2 gap-3">
        <article className="rounded-2xl border border-ink/10 bg-foam px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink/45">Clientes</p>
          <p className="mt-1 text-3xl font-bold text-ink">{day.reservationCount}</p>
        </article>
        <article className="rounded-2xl border border-ink/10 bg-foam px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink/45">Já recebido</p>
          <p className="mt-1 text-2xl font-bold text-ink">{day.paidLabel}</p>
        </article>
        <article className="rounded-2xl border border-ink/10 bg-foam px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink/45">Falta receber</p>
          <p className="mt-1 text-2xl font-bold text-ink">{day.pendingRestanteLabel}</p>
        </article>
        <article className="rounded-2xl border border-ink/10 bg-foam px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink/45">Próximo</p>
          <p className="mt-1 text-2xl font-bold text-ink">
            {nextSlot ? nextSlot.startTime : "—"}
          </p>
          {nextSlot ? (
            <p className="mt-1 truncate text-sm text-ink/55">{nextSlot.customerName}</p>
          ) : null}
        </article>
      </section>

      <section className="mt-6">
        <h2 className="font-sans text-lg font-semibold text-ink">Dias da temporada</h2>
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {snapshot.days.map((chip) => {
            const active = chip.date === snapshot.date;
            return (
              <a
                key={chip.date}
                href={`/dono?dia=${chip.date}`}
                className={`shrink-0 rounded-2xl px-3 py-2 text-center ${
                  active
                    ? "bg-olive text-foam"
                    : chip.closed
                      ? "border border-ink/10 bg-mist text-ink/40"
                      : "border border-ink/10 bg-foam text-ink"
                }`}
              >
                <span className="block text-sm font-semibold">{formatDate(chip.date)}</span>
                <span className={`block text-[11px] ${active ? "text-foam/75" : "text-ink/50"}`}>
                  {chip.closed
                    ? "fechado"
                    : chip.clientCount === 0
                      ? "livre"
                      : peopleLabel(chip.clientCount)}
                </span>
              </a>
            );
          })}
        </div>
      </section>

      <section className="mt-8">
        <h2 className="font-sans text-lg font-semibold text-ink">Quem vem neste dia</h2>
        {day.timeline.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-ink/10 bg-foam px-4 py-5 text-sm text-ink/55">
            {snapshot.isClosed
              ? "Salão fechado neste dia. Sem atendimentos."
              : "Nenhum cliente marcado. A equipe está pronta."}
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {day.timeline.map((slot) => (
              <li
                key={slot.reservationId}
                className="flex items-start justify-between gap-3 rounded-2xl border border-ink/10 bg-foam px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-ink">
                    <span className="tabular-nums text-olive">{slot.startTime}</span>
                    {" · "}
                    {slot.customerName}
                  </p>
                  <p className="mt-0.5 text-sm text-ink/55">
                    {slot.serviceNames.join(", ") || "Serviço"}
                  </p>
                </div>
                <p className="shrink-0 text-right text-xs font-medium text-ink/50">
                  {slot.statusLabel}
                  {slot.pendingRestanteLabel ? (
                    <span className="mt-1 block text-sm font-semibold text-amber-800">
                      falta {slot.pendingRestanteLabel}
                    </span>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2 className="font-sans text-lg font-semibold text-ink">A equipe neste dia</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {snapshot.team.map((pro) => (
            <li
              key={pro.id}
              className="flex items-center gap-3 rounded-2xl border border-ink/10 bg-foam px-3 py-3"
            >
              {pro.imageSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={pro.imageSrc}
                  alt=""
                  className="h-12 w-12 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-olive/15 text-sm font-semibold text-olive-deep">
                  {pro.name.slice(0, 1)}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">{pro.name}</p>
                <p className="text-sm text-ink/55">
                  {pro.dayCount > 0
                    ? atendimentosLabel(pro.dayCount)
                    : snapshot.isClosed
                      ? "folga neste dia"
                      : "livre neste dia"}
                  {pro.seasonCount > 0 ? ` · ${pro.seasonCount} na temporada` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8 rounded-3xl border border-ink/10 bg-foam px-5 py-5">
        <h2 className="font-sans text-lg font-semibold text-ink">A temporada inteira</h2>
        <div className="mt-4 grid grid-cols-3 gap-3 text-center">
          <div>
            <p className="text-3xl font-bold text-ink">{snapshot.seasonClients}</p>
            <p className="mt-1 text-xs text-ink/50">clientes</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-ink">{snapshot.seasonPaidLabel}</p>
            <p className="mt-1 text-xs text-ink/50">já entrou</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-ink">{snapshot.seasonPendingLabel}</p>
            <p className="mt-1 text-xs text-ink/50">falta receber</p>
          </div>
        </div>
        <p className="mt-4 text-sm text-ink/50">
          {formatDate(OPERATION.startDate)} a {formatDate(OPERATION.endDate)} · Villa Mouton
          {snapshot.seasonPendingCents > 0
            ? ` · previsto em aberto ${formatBRL(snapshot.seasonPendingCents)}`
            : ""}
        </p>
      </section>
    </main>
  );
}

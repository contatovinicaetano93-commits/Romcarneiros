import Link from "next/link";
import type { ReactNode } from "react";
import { CancelReservationButton } from "@/components/admin/CancelReservationButton";
import { PageHeader } from "@/components/admin/PageHeader";
import { ReservationExpandable } from "@/components/admin/ReservationExpandable";
import { RestanteSettleCard } from "@/components/admin/RestanteSettleCard";
import { formatBRL, formatDate } from "@/lib/format";
import { RESERVATION_STATUS_LABEL } from "@/lib/labels";
import { OPERATION } from "@/lib/constants";
import { expireUnpaidDeposits } from "@/lib/payments/expire-deposit";
import { buildReservationDetail } from "@/lib/reservation-detail";
import { ensureStoreReady, findPendingRestante, listReservations } from "@/lib/store";
import type { Reservation } from "@/lib/types";

export const dynamic = "force-dynamic";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function amountBrlFromCents(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

function suggestedRestanteCents(totalCents: number | null, depositCents: number): number | null {
  if (totalCents == null) return null;
  return Math.max(totalCents - depositCents, 0);
}

function compareByDateThenTime(a: Reservation, b: Reservation): number {
  const byDate = a.date.localeCompare(b.date);
  if (byDate !== 0) return byDate;
  const byTime = a.startTime.localeCompare(b.startTime);
  if (byTime !== 0) return byTime;
  return a.customerName.localeCompare(b.customerName, "pt-BR", { sensitivity: "base" });
}

function groupByDate(items: Reservation[]): Array<{ date: string; items: Reservation[] }> {
  const sorted = [...items].sort(compareByDateThenTime);
  const groups: Array<{ date: string; items: Reservation[] }> = [];
  for (const item of sorted) {
    const last = groups[groups.length - 1];
    if (last && last.date === item.date) {
      last.items.push(item);
    } else {
      groups.push({ date: item.date, items: [item] });
    }
  }
  return groups;
}

function ReservationCard({ reservation }: { reservation: Reservation }) {
  const detail = buildReservationDetail(reservation);
  const pending = findPendingRestante(reservation.id);
  const suggested = suggestedRestanteCents(reservation.totalCents, reservation.depositCents);
  const settleCents = pending?.amountCents ?? suggested;
  const canSettle =
    settleCents != null &&
    settleCents > 0 &&
    (reservation.status === "confirmed" ||
      (reservation.status === "pending_deposit" && Boolean(pending)));

  return (
    <ReservationExpandable
      detail={detail}
      summary={
        <>
          <p className="font-medium text-ink">{reservation.customerName}</p>
          <p className="text-xs text-ink/50">
            {formatDate(reservation.date)} · {reservation.startTime}
            {detail.endTime ? `–${detail.endTime}` : ""} ·{" "}
            {RESERVATION_STATUS_LABEL[reservation.status]}
          </p>
          <p className="mt-1 text-xs text-ink/45">
            Restante: {detail.money.remainingLabel}
            {detail.windows.length > 0
              ? ` · ${detail.windows.map((window) => window.name).join(", ")}`
              : ""}
          </p>
        </>
      }
      actions={
        <div className="space-y-3">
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
          ) : reservation.status === "completed" ? (
            <p className="text-sm text-ink/45">Quitado</p>
          ) : reservation.status === "cancelled" ? (
            <p className="text-sm text-ink/45">Reserva cancelada</p>
          ) : null}
          {reservation.status !== "cancelled" ? (
            <CancelReservationButton
              reservationId={reservation.id}
              customerName={reservation.customerName}
              nextPath="/admin/reservas"
            />
          ) : null}
        </div>
      }
    />
  );
}

function DayGroups({
  groups,
  empty,
}: {
  groups: Array<{ date: string; items: Reservation[] }>;
  empty: ReactNode;
}) {
  if (groups.length === 0) return <>{empty}</>;

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <section key={group.date} className="space-y-3">
          <h2 className="font-sans text-sm font-semibold uppercase tracking-wide text-ink/55">
            {formatDate(group.date)}
            <span className="ml-2 font-normal normal-case tracking-normal text-ink/40">
              {group.items.length}{" "}
              {group.items.length === 1 ? "reserva" : "reservas"}
            </span>
          </h2>
          <div className="space-y-3">
            {group.items.map((reservation) => (
              <ReservationCard key={reservation.id} reservation={reservation} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export default async function ReservasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureStoreReady();
  await expireUnpaidDeposits();
  const params = await searchParams;
  const baixa = firstParam(params.baixa);
  const cancelar = firstParam(params.cancelar);
  const flashCliente = firstParam(params.cliente);
  const msg = firstParam(params.msg);
  const reservations = listReservations();

  const awaitingPix = reservations.filter(
    (reservation) => reservation.status === "pending_deposit",
  );
  const active = reservations.filter(
    (reservation) =>
      reservation.status === "confirmed" ||
      reservation.status === "completed" ||
      reservation.status === "no_show",
  );
  const cancelled = reservations.filter((reservation) => reservation.status === "cancelled");
  const awaitingByDay = groupByDate(awaitingPix);
  const activeByDay = groupByDate(active);
  const cancelledByDay = groupByDate(cancelled);

  return (
    <div>
      <PageHeader
        title="Reservas"
        description={`Pedidos do site. Sinal ${OPERATION.depositPercent}% via PIX Conta; restante na maquininha. Organizado por dia; canceladas ficam no fim. Toque no card para detalhe, baixa ou cancelar.`}
      />

      {baixa === "ok" ? (
        <p className="mt-4 rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Restante baixado. A reserva foi marcada como concluída.
        </p>
      ) : null}
      {baixa === "erro" ? (
        <p className="mt-4 rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível baixar o restante."}
        </p>
      ) : null}
      {cancelar === "ok" ? (
        <p className="mt-4 rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
          Reserva cancelada{flashCliente ? ` de ${flashCliente}` : ""}. Horário liberado.
        </p>
      ) : null}
      {cancelar === "erro" ? (
        <p className="mt-4 rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {msg ?? "Não foi possível cancelar a reserva."}
        </p>
      ) : null}

      <p className="mt-4 text-sm text-ink/55">
        Fluxo principal da Amanda:{" "}
        <Link href="/admin/caixa" className="font-medium text-sea underline-offset-2 hover:underline">
          Caixa → Baixa na maquininha
        </Link>
        .
      </p>

      <div className="mt-6 space-y-10">
        {awaitingPix.length > 0 ? (
          <section className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
            <div>
              <h2 className="font-sans text-lg font-semibold text-ink">Aguardando PIX</h2>
              <p className="mt-1 text-sm text-ink/60">
                Ainda não pagaram o sinal. Não estão confirmadas — o horário cai se o PIX expirar.
              </p>
            </div>
            <DayGroups
              groups={awaitingByDay}
              empty={
                <p className="rounded-2xl border border-ink/10 bg-foam px-4 py-6 text-sm text-ink/50">
                  Nenhuma aguardando.
                </p>
              }
            />
          </section>
        ) : null}

        <DayGroups
          groups={activeByDay}
          empty={
            <p className="rounded-2xl border border-ink/10 bg-foam px-4 py-6 text-sm text-ink/50">
              {reservations.length === 0
                ? "Nenhuma reserva ainda."
                : awaitingPix.length > 0 && cancelled.length > 0
                  ? "Nenhuma reserva confirmada ainda — há aguardando PIX acima e canceladas abaixo."
                  : awaitingPix.length > 0
                    ? "Nenhuma reserva confirmada ainda — só aguardando PIX acima."
                    : "Nenhuma reserva ativa — só canceladas abaixo."}
            </p>
          }
        />

        {cancelled.length > 0 ? (
          <section className="space-y-4 border-t border-ink/10 pt-8">
            <div>
              <h2 className="font-sans text-lg font-semibold text-ink">Canceladas</h2>
              <p className="mt-1 text-sm text-ink/50">
                {cancelled.length}{" "}
                {cancelled.length === 1 ? "reserva cancelada" : "reservas canceladas"}, por dia.
              </p>
            </div>
            <DayGroups
              groups={cancelledByDay}
              empty={
                <p className="rounded-2xl border border-ink/10 bg-foam px-4 py-6 text-sm text-ink/50">
                  Nenhuma cancelada.
                </p>
              }
            />
          </section>
        ) : null}
      </div>
    </div>
  );
}

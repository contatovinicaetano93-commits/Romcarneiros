"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { EncaixeForm, type EncaixeServiceOption } from "@/components/admin/EncaixeForm";
import type { OpsBoardCard, OpsDayBoard } from "@/lib/ops-board";

type OpsKanbanBoardProps = {
  board: OpsDayBoard;
  dates: Array<{ iso: string; label: string }>;
  services: EncaixeServiceOption[];
  nextPath: string;
};

function statusLabel(card: OpsBoardCard): string {
  if (card.awaitingPayment) return "Não atender — falta pagar";
  if (card.status === "completed") return "Já atendida";
  if (card.status === "confirmed") return "Pode atender";
  return card.status;
}

function cardClass(card: OpsBoardCard): string {
  if (card.awaitingPayment) return "border-amber-300 bg-amber-50";
  if (card.status === "completed") return "border-ink/10 bg-mist";
  return "border-olive/25 bg-olive/10";
}

export function OpsKanbanBoard({ board, dates, services, nextPath }: OpsKanbanBoardProps) {
  const [professionalId, setProfessionalId] = useState(board.columns[0]?.professionalId ?? "");
  const [encaixe, setEncaixe] = useState<{ time: string; professionalId: string } | null>(null);

  const selectedColumn = useMemo(
    () => board.columns.find((column) => column.professionalId === professionalId) ?? board.columns[0],
    [board.columns, professionalId],
  );
  const encaixeColumn = board.columns.find((column) => column.professionalId === encaixe?.professionalId);

  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {dates.map((date) => (
          <Link
            key={date.iso}
            href={`/admin/agenda?dia=${date.iso}`}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium ${
              date.iso === board.date
                ? "bg-olive text-foam"
                : "border border-ink/10 bg-foam text-ink"
            }`}
          >
            {date.label}
          </Link>
        ))}
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-2xl border border-ink/10 bg-foam px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-ink/45">Fichas do dia</p>
          <p className="mt-1 text-2xl font-semibold text-ink">{board.reservationCount}</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-amber-900/70">Não atender ainda</p>
          <p className="mt-1 text-2xl font-semibold text-ink">{board.awaitingPaymentCount}</p>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-foam px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-ink/45">Horários livres</p>
          <p className="mt-1 text-2xl font-semibold text-ink">{board.freeSlotCount}</p>
        </div>
      </div>

      <p className="text-sm text-ink/60">
        Toque em um horário livre para encaixar. Amarelo = ainda não pagou, não atender como reserva
        confirmada.
      </p>

      <div className="flex gap-2 overflow-x-auto pb-1 lg:hidden">
        {board.columns.map((column) => (
          <button
            key={column.professionalId}
            type="button"
            onClick={() => setProfessionalId(column.professionalId)}
            className={`shrink-0 rounded-full px-3 py-2 text-sm ${
              selectedColumn?.professionalId === column.professionalId
                ? "bg-ink text-foam"
                : "border border-ink/10 bg-foam text-ink"
            }`}
          >
            {column.name.split(" ")[0]} · {column.freeSlots} livres
          </button>
        ))}
      </div>

      <div className="hidden gap-3 overflow-x-auto pb-2 lg:flex">
        {board.columns.map((column) => (
          <section
            key={column.professionalId}
            className="w-64 shrink-0 rounded-2xl border border-ink/10 bg-foam"
          >
            <header className="border-b border-ink/10 px-3 py-3">
              <p className="font-medium text-ink">{column.name}</p>
              <p className="text-xs text-ink/50">
                {column.roleLabel} · {column.freeSlots} livres
              </p>
            </header>
            <ol className="max-h-[70vh] space-y-1 overflow-y-auto p-2">
              {column.cells.map((cell) => (
                <li key={`${column.professionalId}-${cell.time}`}>
                  <SlotCell
                    cell={cell}
                    onEncaixe={() =>
                      setEncaixe({ time: cell.time, professionalId: column.professionalId })
                    }
                  />
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>

      {selectedColumn ? (
        <section className="rounded-2xl border border-ink/10 bg-foam lg:hidden">
          <header className="border-b border-ink/10 px-4 py-3">
            <p className="font-medium text-ink">{selectedColumn.name}</p>
            <p className="text-xs text-ink/50">{selectedColumn.roleLabel}</p>
          </header>
          <ol className="space-y-1 p-2">
            {selectedColumn.cells.map((cell) => (
              <li key={`mobile-${selectedColumn.professionalId}-${cell.time}`}>
                <SlotCell
                  cell={cell}
                  onEncaixe={() =>
                    setEncaixe({
                      time: cell.time,
                      professionalId: selectedColumn.professionalId,
                    })
                  }
                />
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {encaixe && encaixeColumn ? (
        <EncaixeForm
          date={board.date}
          dateLabel={board.dateLabel}
          time={encaixe.time}
          professionalId={encaixeColumn.professionalId}
          professionalName={encaixeColumn.name}
          services={services}
          nextPath={nextPath}
          onClose={() => setEncaixe(null)}
        />
      ) : null}
    </div>
  );
}

function SlotCell({
  cell,
  onEncaixe,
}: {
  cell: OpsDayBoard["columns"][number]["cells"][number];
  onEncaixe: () => void;
}) {
  if (cell.kind === "free") {
    return (
      <button
        type="button"
        onClick={onEncaixe}
        className="flex w-full items-center justify-between rounded-xl border border-dashed border-olive/30 bg-white px-3 py-2 text-left text-sm"
      >
        <span className="font-medium text-ink">{cell.time}</span>
        <span className="text-xs font-semibold text-olive">Encaixar</span>
      </button>
    );
  }

  if (cell.continues) {
    return (
      <div className="rounded-xl bg-mist px-3 py-2 text-xs text-ink/45">
        {cell.time} · continua {cell.card.customerName}
      </div>
    );
  }

  return (
    <article className={`rounded-xl border px-3 py-2 ${cardClass(cell.card)}`}>
      <p className="text-xs font-semibold text-ink/55">
        {cell.card.startTime}–{cell.card.endTime}
      </p>
      <p className="font-medium text-ink">{cell.card.customerName}</p>
      <p className="text-xs text-ink/60">{cell.card.services}</p>
      <p className="mt-1 text-xs font-medium text-ink/70">{statusLabel(cell.card)}</p>
    </article>
  );
}

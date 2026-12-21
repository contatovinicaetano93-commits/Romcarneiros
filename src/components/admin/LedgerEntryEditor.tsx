"use client";

import { useState } from "react";
import { deleteLedgerEntryAction, updateLedgerEntryAction } from "@/app/admin/actions";
import { formatBRL, formatDate } from "@/lib/format";
import {
  PAYMENT_CHANNEL_LABEL,
  PAYMENT_KIND_LABEL,
  PAYMENT_STATUS_LABEL,
} from "@/lib/labels";
import { canDeleteLedgerEntryView, ledgerDeleteBlockedReason } from "@/lib/ledger-delete";
import type {
  LedgerEntry,
  PaymentChannel,
  PaymentStatus,
  ReservationStatus,
} from "@/lib/types";

type LedgerEntryEditorProps = {
  entry: LedgerEntry;
  customerName: string;
  customerPhone?: string;
  reservationDate?: string;
  reservationTime?: string;
  serviceSummary?: string;
  reservationStatus?: ReservationStatus | null;
  reservationTotalCents?: number | null;
};

const STATUS_OPTIONS: PaymentStatus[] = [
  "pending",
  "paid",
  "failed",
  "refunded",
  "cancelled",
];

const CHANNEL_OPTIONS: PaymentChannel[] = [
  "pix_conta",
  "pix_rede",
  "card_machine",
  "manual",
  "paypal",
];

export function LedgerEntryEditor({
  entry,
  customerName,
  customerPhone,
  reservationDate,
  reservationTime,
  serviceSummary,
  reservationStatus = null,
  reservationTotalCents = null,
}: LedgerEntryEditorProps) {
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const canDelete = canDeleteLedgerEntryView(entry, reservationStatus);
  const deleteBlocked = ledgerDeleteBlockedReason(entry, reservationStatus);
  const kindLabel =
    entry.kind === "sinal" &&
    reservationTotalCents != null &&
    entry.amountCents >= reservationTotalCents
      ? "Pagamento integral"
      : PAYMENT_KIND_LABEL[entry.kind];

  return (
    <li className="rounded-2xl border border-ink/10 bg-foam p-4 text-sm">
      <button
        type="button"
        onClick={() => {
          setOpen((value) => !value);
          setConfirmDelete(false);
        }}
        className="relative z-10 flex w-full items-start justify-between gap-3 text-left"
      >
        <div className="min-w-0">
          <p className="font-medium text-ink">
            {kindLabel} · {customerName}
          </p>
          <p className="text-xs text-ink/50">
            {PAYMENT_CHANNEL_LABEL[entry.channel]} · {PAYMENT_STATUS_LABEL[entry.status]}
          </p>
          {reservationDate ? (
            <p className="mt-1 text-xs text-ink/45">
              {formatDate(reservationDate)}
              {reservationTime ? ` · ${reservationTime}` : ""}
              {customerPhone ? ` · ${customerPhone}` : ""}
            </p>
          ) : null}
          {serviceSummary ? (
            <p className="mt-1 truncate text-xs text-ink/45">{serviceSummary}</p>
          ) : null}
        </div>
        <div className="shrink-0 text-right">
          <p className="font-semibold text-ink">{formatBRL(entry.amountCents)}</p>
          <p className="text-[11px] text-ink/40">{open ? "Fechar" : "Editar"}</p>
        </div>
      </button>

      {open ? (
        <div className="mt-4 space-y-3 border-t border-ink/10 pt-3">
          <form action={updateLedgerEntryAction} className="space-y-3">
            <input type="hidden" name="entryId" value={entry.id} />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs text-ink/55">
                Status
                <select
                  name="status"
                  defaultValue={entry.status}
                  className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
                >
                  {STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {PAYMENT_STATUS_LABEL[status]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs text-ink/55">
                Canal
                <select
                  name="channel"
                  defaultValue={entry.channel}
                  className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
                >
                  {CHANNEL_OPTIONS.map((channel) => (
                    <option key={channel} value={channel}>
                      {PAYMENT_CHANNEL_LABEL[channel]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs text-ink/55">
                Valor (R$)
                <input
                  name="amountBrl"
                  inputMode="decimal"
                  defaultValue={(entry.amountCents / 100).toFixed(2).replace(".", ",")}
                  className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
                />
              </label>
              <label className="block text-xs text-ink/55">
                NSU / comprovante
                <input
                  name="nsu"
                  defaultValue={entry.nsu ?? ""}
                  placeholder="opcional"
                  className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
                />
              </label>
            </div>
            <label className="block text-xs text-ink/55">
              Nome no cartão / quem pagou (se diferente da reserva)
              <input
                name="payerNote"
                placeholder="ex.: cartão no nome da mãe"
                className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
              />
            </label>
            <p className="text-[11px] text-ink/40">
              Extrato Rede casa por valor/NSU/TID — o nome no cartão pode ser outro. Use o campo
              acima só para anotação operacional.
            </p>
            <button
              type="submit"
              className="relative z-10 cta-green min-h-11 w-full rounded-full px-4 py-2.5 text-sm font-semibold sm:w-auto"
            >
              Salvar alteração
            </button>
          </form>

          {canDelete ? (
            confirmDelete ? (
              <form
                action={deleteLedgerEntryAction}
                className="space-y-2 rounded-xl border border-coral/25 bg-coral/5 p-3"
              >
                <input type="hidden" name="entryId" value={entry.id} />
                <p className="text-sm text-ink">
                  Apagar este lançamento não finalizado? Não dá para desfazer.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    className="rounded-full bg-coral px-4 py-2 text-xs font-semibold text-foam"
                  >
                    Confirmar exclusão
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-full border border-ink/15 px-4 py-2 text-xs font-medium text-ink/70"
                  >
                    Voltar
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="relative z-10 rounded-full border border-coral/35 px-4 py-2 text-xs font-medium text-coral transition hover:bg-coral/10"
              >
                Apagar lançamento
              </button>
            )
          ) : (
            <p className="text-[11px] text-ink/40">
              {deleteBlocked ??
                "Só dá para apagar falhos/cancelados, ou pendentes de reserva já cancelada."}
            </p>
          )}
        </div>
      ) : null}
    </li>
  );
}

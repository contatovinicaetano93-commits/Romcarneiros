"use client";

import { useFormStatus } from "react-dom";
import { settleRestanteAction } from "@/app/admin/actions";

type RestanteSettleCardProps = {
  reservationId: string;
  customerName: string;
  customerPhone?: string;
  dateLabel: string;
  timeLabel: string;
  amountBrl: string;
  amountLabel: string;
  /** Para onde voltar após a baixa (default /admin/caixa). */
  nextPath?: string;
  compact?: boolean;
  /** Só botões + valor (quando o card pai já mostra cliente/horário). */
  actionsOnly?: boolean;
};

function ChannelSubmit({
  label,
  value,
  tone = "green",
}: {
  label: string;
  value: "pix_rede" | "card_machine";
  tone?: "green" | "sea";
}) {
  const { pending } = useFormStatus();
  const toneClass =
    tone === "sea"
      ? "bg-sea text-foam hover:bg-lagoon"
      : "cta-green";
  return (
    <button
      type="submit"
      name="channel"
      value={value}
      disabled={pending}
      className={`relative z-10 min-h-12 flex-1 rounded-full px-4 py-3 text-sm font-semibold disabled:cursor-wait disabled:opacity-60 ${toneClass}`}
    >
      {pending ? "Baixando…" : label}
    </button>
  );
}

/**
 * Card de baixa do restante — fluxo da Amanda na maquininha Rede.
 * Um toque em PIX Rede ou Cartão confirma o pagamento.
 */
export function RestanteSettleCard({
  reservationId,
  customerName,
  customerPhone,
  dateLabel,
  timeLabel,
  amountBrl,
  amountLabel,
  nextPath = "/admin/caixa",
  compact = false,
  actionsOnly = false,
}: RestanteSettleCardProps) {
  return (
    <div
      className={
        compact || actionsOnly
          ? "rounded-xl border border-ink/10 bg-mist/60 p-3"
          : "rounded-2xl border border-ink/10 bg-foam p-4 shadow-sm"
      }
    >
      {actionsOnly ? (
        <p className="mb-2 text-sm">
          <span className="text-ink/45">Restante </span>
          <span className="font-bold text-ink">{amountLabel}</span>
        </p>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink">{customerName}</p>
            {customerPhone ? (
              <p className="text-xs text-ink/50">{customerPhone}</p>
            ) : null}
            <p className="mt-1 text-sm text-ink/60">
              {dateLabel} · {timeLabel}
            </p>
          </div>
          <p className="shrink-0 text-right">
            <span className="block text-[11px] uppercase tracking-wide text-ink/40">Restante</span>
            <span className="text-lg font-bold text-ink">{amountLabel}</span>
          </p>
        </div>
      )}

      <form action={settleRestanteAction} className={actionsOnly ? "space-y-2.5" : "mt-3 space-y-2.5"}>
        <input type="hidden" name="reservationId" value={reservationId} />
        <input type="hidden" name="amountBrl" value={amountBrl} />
        <input type="hidden" name="next" value={nextPath} />

        <div className="flex gap-2">
          <ChannelSubmit label="PIX Rede" value="pix_rede" tone="sea" />
          <ChannelSubmit label="Cartão" value="card_machine" />
        </div>

        <label className="block text-xs text-ink/45">
          NSU / comprovante (opcional)
          <input
            name="nsu"
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
            placeholder="se tiver na maquininha"
            autoComplete="off"
          />
        </label>
      </form>
    </div>
  );
}

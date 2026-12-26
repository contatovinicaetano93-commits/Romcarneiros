"use client";

import { useEffect, useState } from "react";
import { PixQrCode } from "@/components/site/PixQrCode";
import type { EncaixeChargeView } from "@/lib/encaixe-types";
import { formatBRL, formatDate } from "@/lib/format";
import {
  clientWhatsappUrl,
  encaixeMachineWhatsappText,
  encaixePixWhatsappText,
} from "@/lib/whatsapp";

type EncaixeChargePanelProps = {
  view: EncaixeChargeView;
  onClose: () => void;
  onPaid: (view: EncaixeChargeView) => void;
};

export function EncaixeChargePanel({ view, onClose, onPaid }: EncaixeChargePanelProps) {
  const [current, setCurrent] = useState(view);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const amountLabel = formatBRL(current.amountCents);
  const dateLabel = formatDate(current.date);

  useEffect(() => {
    setCurrent(view);
  }, [view]);

  useEffect(() => {
    if (current.mode !== "pix" || current.confirmed) return;
    let cancelled = false;
    let attempts = 0;
    let timer: number | undefined;

    async function poll() {
      attempts += 1;
      try {
        const response = await fetch(`/api/reservations/${current.reservationId}/deposit-status`, {
          cache: "no-store",
        });
        if (response.status === 404) {
          setCurrent((prev) => ({ ...prev, mode: "cancelled", confirmed: false }));
          return;
        }
        const json = (await response.json().catch(() => null)) as {
          confirmed?: boolean;
          expired?: boolean;
        } | null;
        if (cancelled) return;
        if (json?.confirmed) {
          onPaid({ ...current, mode: "paid", confirmed: true });
          return;
        }
        if (json?.expired) {
          setCurrent((prev) => ({ ...prev, mode: "cancelled", confirmed: false }));
          return;
        }
      } catch {
        // Continua tentando — falha de rede temporária.
      }
      if (!cancelled) {
        const delayMs = attempts < 60 ? 2500 : 5000;
        timer = window.setTimeout(poll, delayMs);
      }
    }

    timer = window.setTimeout(poll, 1500);
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [current, onPaid]);

  async function copyPix() {
    if (!current.paymentUrl) return;
    try {
      await navigator.clipboard.writeText(current.paymentUrl);
      setCopied(true);
    } catch {
      setError("Não deu para copiar. Selecione o código e copie.");
    }
  }

  async function confirmMachine(channel: "card_machine" | "pix_rede") {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/encaixe/machine-paid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId: current.reservationId, channel }),
      });
      const json = (await response.json().catch(() => null)) as
        | (EncaixeChargeView & { error?: string })
        | null;
      if (!response.ok || !json || json.error) {
        setError(json?.error || "Não foi possível marcar o pagamento.");
        return;
      }
      onPaid(json);
    } catch {
      setError("Falha de conexão. Tente de novo.");
    } finally {
      setSaving(false);
    }
  }

  const pixWhatsapp =
    current.paymentUrl
      ? clientWhatsappUrl(
          current.customerPhone,
          encaixePixWhatsappText({
            customerName: current.customerName,
            dateLabel,
            time: current.startTime,
            serviceLabel: current.serviceLabel,
            amountLabel,
            pixCopy: current.paymentUrl,
          }),
        )
      : null;

  const machineWhatsapp = clientWhatsappUrl(
    current.customerPhone,
    encaixeMachineWhatsappText({
      customerName: current.customerName,
      dateLabel,
      time: current.startTime,
      serviceLabel: current.serviceLabel,
      amountLabel,
    }),
  );

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 p-3 sm:items-center">
      <div className="max-h-[92vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-foam p-5 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-olive">Sinal do encaixe</p>
            <h2 className="mt-1 font-sans text-xl font-semibold text-ink">{current.customerName}</h2>
            <p className="mt-1 text-sm text-ink/60">
              {dateLabel} às {current.startTime} · {current.serviceLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-ink/15 px-3 py-1.5 text-sm text-ink"
          >
            Fechar
          </button>
        </div>

        {current.mode === "paid" || current.confirmed ? (
          <p className="rounded-xl border border-olive/20 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
            Sinal pago. Pode atender.
          </p>
        ) : null}

        {current.mode === "cancelled" ? (
          <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
            O prazo do sinal acabou e o horário foi liberado. Faça o encaixe de novo se ainda estiver livre.
          </p>
        ) : null}

        {current.mode === "pix" ? (
          <div className="space-y-3">
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-ink">
              Ainda não atender. O horário só confirma quando o PIX cair.
            </p>
            <p className="text-center text-2xl font-semibold text-ink">{amountLabel}</p>
            {current.paymentUrl ? <PixQrCode payload={current.paymentUrl} /> : (
              <p className="text-sm text-coral">O código PIX não apareceu. Feche e toque de novo na ficha amarela.</p>
            )}
            {current.paymentUrl ? (
              <p className="break-all rounded-xl border border-ink/10 bg-mist px-3 py-2 text-xs text-ink/70">
                {current.paymentUrl}
              </p>
            ) : null}
            <div className="grid gap-2">
              {pixWhatsapp ? (
                <a
                  href={pixWhatsapp}
                  target="_blank"
                  rel="noreferrer"
                  className="cta-green rounded-full px-5 py-3 text-center text-sm font-semibold"
                >
                  Enviar PIX no WhatsApp
                </a>
              ) : (
                <p className="text-sm text-coral">WhatsApp incompleto. Confira o número da cliente.</p>
              )}
              <button
                type="button"
                onClick={() => void copyPix()}
                className="rounded-full border border-ink/15 px-5 py-3 text-sm font-medium text-ink"
              >
                {copied ? "Código copiado" : "Copiar código PIX"}
              </button>
            </div>
            <p className="text-xs text-ink/50">Aguardando o pagamento…</p>
          </div>
        ) : null}

        {current.mode === "machine" ? (
          <div className="space-y-3">
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-ink">
              Mostre a maquininha Rede e cobre este valor. Só confirme depois que a máquina aprovar. Se a cliente desistir, feche e cancele a ficha em Reservas.
            </p>
            <p className="text-center text-3xl font-semibold text-ink">{amountLabel}</p>
            <div className="grid gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void confirmMachine("card_machine")}
                className="cta-green rounded-full px-5 py-3 text-sm font-semibold disabled:opacity-40"
              >
                Pagou no cartão
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void confirmMachine("pix_rede")}
                className="rounded-full border border-ink/15 px-5 py-3 text-sm font-medium text-ink disabled:opacity-40"
              >
                Pagou no PIX da maquininha
              </button>
              {machineWhatsapp ? (
                <a
                  href={machineWhatsapp}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full border border-ink/15 px-5 py-3 text-center text-sm font-medium text-ink"
                >
                  Avisar no WhatsApp
                </a>
              ) : null}
            </div>
          </div>
        ) : null}

        {error ? <p className="text-sm text-coral">{error}</p> : null}
      </div>
    </div>
  );
}

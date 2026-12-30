"use client";

import { useMemo, useState } from "react";
import { EncaixeChargePanel } from "@/components/admin/EncaixeChargePanel";
import type { EncaixeChargeView, EncaixePaymentMode } from "@/lib/encaixe-types";
import { formatBRL, formatDate, todayIsoSaoPaulo } from "@/lib/format";
import { depositFromTotalCents } from "@/lib/pricing";

export type EncaixeServiceOption = {
  id: string;
  name: string;
  durationMinutes: number;
  priceCents: number | null;
  priceLabel: string;
  professionalIds: string[];
};

type EncaixeFormProps = {
  date: string;
  dateLabel: string;
  time: string;
  professionalId: string;
  professionalName: string;
  services: EncaixeServiceOption[];
  nextPath: string;
  onClose: () => void;
  onSaved: () => void;
};

export function EncaixeForm({
  date,
  dateLabel,
  time,
  professionalId,
  professionalName,
  services,
  onClose,
  onSaved,
}: EncaixeFormProps) {
  const available = useMemo(
    () => services.filter((service) => service.professionalIds.includes(professionalId)),
    [professionalId, services],
  );
  const [serviceId, setServiceId] = useState(available[0]?.id ?? "");
  const [paymentMode, setPaymentMode] = useState<EncaixePaymentMode>("pix_whatsapp");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [charge, setCharge] = useState<EncaixeChargeView | null>(null);
  const selected = available.find((service) => service.id === serviceId);
  const depositCents = depositFromTotalCents(selected?.priceCents ?? null);
  const today = todayIsoSaoPaulo();
  const otherDay = date !== today;

  async function submit() {
    if (!serviceId || !customerName.trim() || !customerPhone.trim()) {
      setError("Preencha nome, WhatsApp e o serviço.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const check = await fetch("/api/admin/duplicate-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerPhone,
          date,
          startTime: time,
          serviceIds: [serviceId],
        }),
      });
      const checkJson = (await check.json().catch(() => null)) as {
        warning?: { message?: string } | null;
      } | null;
      if (checkJson?.warning?.message) {
        const proceed = window.confirm(`${checkJson.warning.message}\n\nContinuar mesmo assim?`);
        if (!proceed) {
          setSaving(false);
          return;
        }
      }
    } catch {
      // Sem o aviso, a trava rígida do servidor continua valendo.
    }
    try {
      const response = await fetch("/api/admin/encaixe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerPhone,
          customerEmail: customerEmail.trim() || undefined,
          serviceIds: [serviceId],
          date,
          startTime: time,
          professionalId,
          paymentMode,
        }),
      });
      const json = (await response.json().catch(() => null)) as
        | (EncaixeChargeView & { error?: string })
        | null;
      if (!response.ok || !json || json.error) {
        setError(json?.error || "Não foi possível encaixar. Escolha outro horário livre.");
        return;
      }
      onSaved();
      if (paymentMode === "pay_later" || json.confirmed) {
        onClose();
        return;
      }
      setCharge(json);
    } catch {
      setError("Falha de conexão. Tente de novo.");
    } finally {
      setSaving(false);
    }
  }

  if (charge) {
    return (
      <EncaixeChargePanel
        view={charge}
        onClose={() => {
          onSaved();
          onClose();
        }}
        onPaid={(paid) => {
          setCharge(paid);
          onSaved();
        }}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-3 pb-[5.75rem] sm:items-center sm:pb-3">
      <div className="max-h-[92vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-foam p-5 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-olive">Encaixe</p>
            <p
              className={`mt-2 rounded-xl px-3 py-2 text-base font-semibold ${
                otherDay
                  ? "border border-amber-300 bg-amber-50 text-ink"
                  : "bg-olive/10 text-olive-deep"
              }`}
            >
              Data do encaixe: {formatDate(date)} ({dateLabel})
              {otherDay ? " — não é hoje. Confira o dia antes de salvar." : " — hoje"}
            </p>
            <h2 className="mt-1 font-sans text-xl font-semibold text-ink">
              {professionalName} · {time}
            </h2>
            <p className="mt-1 text-sm text-ink/60">
              Preencha só o essencial. O sistema confere se o horário ainda está livre.
            </p>
            {date === "2026-12-31" ? (
              <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-ink">
                Em 31/12 os serviços têm acréscimo de 20%. O valor abaixo já inclui esse acréscimo.
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-ink/15 px-3 py-1.5 text-sm text-ink"
          >
            Fechar
          </button>
        </div>

        <label className="block text-sm">
          <span className="font-medium text-ink">Nome da cliente</span>
          <input
            value={customerName}
            onChange={(event) => setCustomerName(event.target.value)}
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-3 text-base outline-none ring-olive focus:ring-2"
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">WhatsApp</span>
          <input
            value={customerPhone}
            onChange={(event) => setCustomerPhone(event.target.value)}
            inputMode="tel"
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-3 text-base outline-none ring-olive focus:ring-2"
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">E-mail (opcional — envia a confirmação)</span>
          <input
            value={customerEmail}
            onChange={(event) => setCustomerEmail(event.target.value)}
            type="email"
            autoComplete="email"
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-3 text-base outline-none ring-olive focus:ring-2"
          />
        </label>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-ink">Serviço</legend>
          {available.length === 0 ? (
            <p className="text-sm text-coral">Esta pessoa não tem serviço disponível para encaixe.</p>
          ) : (
            <div className="grid gap-2">
              {available.map((service) => (
                <button
                  key={service.id}
                  type="button"
                  onClick={() => setServiceId(service.id)}
                  className={`rounded-xl border px-3 py-3 text-left text-sm ${
                    serviceId === service.id
                      ? "border-olive bg-olive/10"
                      : "border-ink/10 bg-mist"
                  }`}
                >
                  <span className="font-medium text-ink">{service.name}</span>
                  <span className="mt-0.5 block text-xs text-ink/55">
                    {service.durationMinutes} min · {service.priceLabel}
                  </span>
                </button>
              ))}
            </div>
          )}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-ink">Como cobrar o sinal</legend>
          <PaymentChoice
            selected={paymentMode === "pix_whatsapp"}
            title="Gerar PIX e mandar no WhatsApp"
            detail={
              depositCents > 0
                ? `O sistema gera o sinal de ${formatBRL(depositCents)} para a cliente pagar.`
                : "O sistema gera o PIX do sinal para a cliente pagar."
            }
            onClick={() => setPaymentMode("pix_whatsapp")}
          />
          <PaymentChoice
            selected={paymentMode === "rede_machine"}
            title="Pagar na maquininha Rede"
            detail={
              depositCents > 0
                ? `Mostre a máquina e cobre ${formatBRL(depositCents)}.`
                : "Mostre a máquina e cobre o sinal."
            }
            onClick={() => setPaymentMode("rede_machine")}
          />
          <PaymentChoice
            selected={paymentMode === "pay_later"}
            title="Paga no final"
            detail="Encaixa agora e cobra o total depois do atendimento."
            onClick={() => setPaymentMode("pay_later")}
          />
        </fieldset>

        {selected ? (
          <p className="text-xs text-ink/55">
            Este serviço ocupa cerca de {selected.durationMinutes} minutos a partir das {time}. Valor{" "}
            {selected.priceLabel}.
          </p>
        ) : null}

        {error ? <p className="text-sm text-coral">{error}</p> : null}

        <button
          type="button"
          onClick={() => void submit()}
          disabled={!serviceId || saving}
          className="cta-green w-full rounded-full px-5 py-3 text-sm font-semibold disabled:opacity-40"
        >
          {saving ? "Salvando…" : "Confirmar encaixe"}
        </button>
      </div>
    </div>
  );
}

function PaymentChoice({
  selected,
  title,
  detail,
  onClick,
}: {
  selected: boolean;
  title: string;
  detail: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full rounded-xl border px-3 py-3 text-left text-sm ${
        selected ? "border-olive bg-olive/10" : "border-ink/10 bg-mist"
      }`}
    >
      <span className="font-medium text-ink">{title}</span>
      <span className="mt-0.5 block text-xs text-ink/55">{detail}</span>
    </button>
  );
}

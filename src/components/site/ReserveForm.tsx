"use client";

import { useMemo, useState } from "react";
import { listActiveServices, SERVICE_CATEGORIES } from "@/lib/catalog";
import { getBrand } from "@/lib/brand";
import { isOperationOpenDate, OPERATION, priceMultiplierForDate } from "@/lib/constants";
import { formatBRL } from "@/lib/format";

type DepositResult = {
  paymentUrl: string | null;
  amountCents: number;
  live: boolean;
  externalReference: string;
};

const SERVICES = listActiveServices();

export function ReserveForm() {
  const brand = getBrand();
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("10:00");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deposit, setDeposit] = useState<DepositResult | null>(null);
  const [whatsappUrl, setWhatsappUrl] = useState("");

  const selectedServices = useMemo(
    () => SERVICES.filter((s) => selected.includes(s.id)),
    [selected],
  );

  const multiplier = priceMultiplierForDate(date);
  const estimateCents = useMemo(() => {
    if (selectedServices.length === 0) return null;
    if (selectedServices.some((s) => s.priceCents == null)) return null;
    const base = selectedServices.reduce((sum, s) => sum + (s.priceCents ?? 0), 0);
    return Math.round(base * multiplier);
  }, [selectedServices, multiplier]);

  const estimateDepositCents =
    estimateCents == null
      ? null
      : Math.round((estimateCents * OPERATION.depositPercent) / 100);

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name || !phone || !date || selected.length === 0 || sending) return;

    if (!isOperationOpenDate(date)) {
      setError("Atendimento só nos dias 26/12 a 31/12 e 02/01.");
      return;
    }

    setSending(true);
    setError(null);

    const payload = {
      customerName: name,
      customerPhone: phone,
      serviceIds: selected,
      date,
      startTime: time,
    };

    const serviceNames = selectedServices.map((s) => s.name).join(", ");
    const text = `Olá! Quero reservar no Rom Carneiros.\nNome: ${name}\nTelefone: ${phone}\nData: ${date} ${time}\nServiços: ${serviceNames}`;
    const nextWhatsappUrl = `https://wa.me/${brand.whatsappE164}?text=${encodeURIComponent(text)}`;
    setWhatsappUrl(nextWhatsappUrl);

    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await response.json().catch(() => null)) as {
        error?: string;
        deposit?: DepositResult;
      } | null;

      if (!response.ok || !json?.deposit) {
        setError(json?.error || "Não foi possível registrar a reserva. Fale no WhatsApp.");
        setSending(false);
        return;
      }

      setDeposit(json.deposit);
      if (json.deposit.paymentUrl) {
        // Mantém a cliente na página com o PIX; WhatsApp fica como apoio.
      } else {
        window.open(nextWhatsappUrl, "_blank", "noopener,noreferrer");
      }
    } catch {
      setError("Falha de conexão. Tente de novo ou fale no WhatsApp.");
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-8 rounded-2xl bg-foam p-6 shadow-sm md:p-8">
      <div>
        <h2 className="font-sans text-xl font-semibold text-ink">1. Escolha os serviços</h2>
        <p className="mt-2 text-xs text-ink/50">
          Valores da tabela Amanda. No dia 31/12 aplica-se +20%.
        </p>
        <div className="mt-4 space-y-6">
          {SERVICE_CATEGORIES.map((category) => (
            <div key={category.id}>
              <p className="text-sm font-medium uppercase tracking-[0.14em] text-olive">
                {category.label}
              </p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {SERVICES.filter((s) => s.category === category.id).map((service) => {
                  const active = selected.includes(service.id);
                  const shownCents =
                    service.priceCents == null
                      ? null
                      : Math.round(service.priceCents * multiplier);
                  return (
                    <li key={service.id}>
                      <button
                        type="button"
                        onClick={() => toggle(service.id)}
                        className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left text-sm transition ${
                          active
                            ? "border-olive bg-olive/10 text-ink"
                            : "border-ink/10 bg-mist text-ink/80 hover:border-olive/40"
                        }`}
                      >
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                            active ? "bg-olive" : "bg-ink/20"
                          }`}
                        />
                        <span className="flex min-w-0 flex-1 items-baseline justify-between gap-2">
                          <span className="truncate">{service.name}</span>
                          {shownCents != null ? (
                            <span className="shrink-0 text-xs text-ink/55">
                              {formatBRL(shownCents)}
                            </span>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="text-ink/60">Nome</span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 outline-none ring-olive focus:ring-2"
          />
        </label>
        <label className="block text-sm">
          <span className="text-ink/60">WhatsApp</span>
          <input
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 outline-none ring-olive focus:ring-2"
          />
        </label>
        <label className="block text-sm">
          <span className="text-ink/60">Data</span>
          <input
            required
            type="date"
            min={OPERATION.startDate}
            max={OPERATION.endDate}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 outline-none ring-olive focus:ring-2"
          />
        </label>
        <label className="block text-sm">
          <span className="text-ink/60">Horário</span>
          <input
            required
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 outline-none ring-olive focus:ring-2"
          />
        </label>
      </div>

      {estimateCents != null && estimateDepositCents != null ? (
        <p className="text-sm text-ink/70">
          Total estimado: <strong>{formatBRL(estimateCents)}</strong>
          {multiplier > 1 ? " (já com +20% do dia 31/12)" : ""} · sinal{" "}
          {OPERATION.depositPercent}%: <strong>{formatBRL(estimateDepositCents)}</strong>
        </p>
      ) : null}

      <p className="text-xs leading-relaxed text-ink/45">{OPERATION.lateToleranceNote}</p>

      <button
        type="submit"
        disabled={selected.length === 0 || sending}
        className="cta-green w-full rounded-full px-5 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40"
      >
        {sending ? "Registrando…" : `Continuar com sinal de ${OPERATION.depositPercent}%`}
      </button>

      {error ? <p className="text-center text-sm text-coral">{error}</p> : null}

      {deposit ? (
        <div className="space-y-3 rounded-2xl border border-olive/25 bg-olive/5 p-4 text-sm text-ink">
          <p className="font-medium">Reserva registrada.</p>
          {deposit.amountCents > 0 ? (
            <p>
              Sinal: <strong>{formatBRL(deposit.amountCents)}</strong>
              {deposit.live ? "" : " (PIX ao vivo assim que a API Itaú estiver ligada)."}
            </p>
          ) : (
            <p>
              Os preços ainda estão sendo definidos no catálogo — confirme o sinal com a operação no
              WhatsApp.
            </p>
          )}
          {deposit.paymentUrl ? (
            <div className="space-y-2">
              <p className="text-ink/60">PIX copia e cola</p>
              <textarea
                readOnly
                value={deposit.paymentUrl}
                className="w-full rounded-xl border border-ink/10 bg-mist px-3 py-2 font-mono text-xs"
                rows={4}
              />
              <button
                type="button"
                className="rounded-full border border-ink/15 px-4 py-2 text-xs font-semibold"
                onClick={() => navigator.clipboard.writeText(deposit.paymentUrl || "")}
              >
                Copiar PIX
              </button>
            </div>
          ) : (
            <a
              href={whatsappUrl}
              className="inline-flex rounded-full bg-sea px-4 py-2 text-xs font-semibold text-foam"
              target="_blank"
              rel="noreferrer"
            >
              Confirmar no WhatsApp ({brand.whatsappDisplay})
            </a>
          )}
        </div>
      ) : null}
    </form>
  );
}

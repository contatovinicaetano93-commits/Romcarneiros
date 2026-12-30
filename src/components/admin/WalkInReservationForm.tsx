"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createWalkInReservationAction } from "@/app/admin/actions";
import { AdminSubmitButton } from "@/components/admin/AdminStickySubmit";
import { SERVICE_CATEGORIES } from "@/lib/catalog";
import { isOperationOpenDate, OPERATION, priceMultiplierForDate } from "@/lib/constants";
import { formatBRL, formatDate, todayIsoSaoPaulo } from "@/lib/format";
import { depositFromTotalCents, type PricedService } from "@/lib/pricing";
import { professionalsForService } from "@/lib/professionals";

type WalkInReservationFormProps = {
  services: PricedService[];
  /** Data sugerida (ex.: hoje em SP). */
  defaultDate: string;
  nextPath?: string;
};

function amountBrlFromCents(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

/**
 * Frente de caixa: cadastra cliente + serviços fora do site.
 * Modo sinal (30% agora) ou pagamento integral (cobra o total depois).
 */
export function WalkInReservationForm({
  services,
  defaultDate,
  nextPath = "/admin/caixa",
}: WalkInReservationFormProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [paymentMode, setPaymentMode] = useState<"sinal" | "integral">("sinal");
  const [depositOverride, setDepositOverride] = useState("");
  const [totalOverride, setTotalOverride] = useState("");
  /** Preferência por serviço — string vazia = equipe escolhe. */
  const [proByService, setProByService] = useState<Record<string, string>>({});
  const isIntegral = paymentMode === "integral";
  const today = todayIsoSaoPaulo();
  const otherDay = Boolean(date) && date !== today;
  const [duplicateMessage, setDuplicateMessage] = useState<string | null>(null);
  const confirmDuplicateRef = useRef(false);

  const selectedServices = useMemo(
    () => services.filter((service) => selected.includes(service.id)),
    [services, selected],
  );

  const preferredByService = useMemo(() => {
    const out: Record<string, string> = {};
    for (const service of selectedServices) {
      const proId = proByService[service.id]?.trim();
      if (proId) out[service.id] = proId;
    }
    return out;
  }, [proByService, selectedServices]);

  const prefsQuery = useMemo(() => {
    return Object.entries(preferredByService)
      .map(([serviceId, professionalId]) => `${serviceId}:${professionalId}`)
      .join(",");
  }, [preferredByService]);

  const baseTotal = useMemo(() => {
    if (selectedServices.length === 0) return null;
    let total = 0;
    for (const service of selectedServices) {
      if (service.priceCents == null) return null;
      total += service.priceCents;
    }
    return Math.round(total * priceMultiplierForDate(date));
  }, [selectedServices, date]);

  const suggestedDeposit = depositFromTotalCents(baseTotal);

  useEffect(() => {
    if (!date || selected.length === 0) {
      setSlots([]);
      setSlotsError(null);
      setTime("");
      return;
    }

    const controller = new AbortController();
    setSlotsLoading(true);
    setSlotsError(null);

    const params = new URLSearchParams({
      date,
      serviceIds: selected.join(","),
      staff: "1",
    });
    if (prefsQuery) params.set("prefs", prefsQuery);

    void fetch(`/api/availability?${params.toString()}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        const data = (await response.json()) as {
          slots?: string[];
          error?: string;
        };
        if (!response.ok) {
          throw new Error(data.error ?? "Não foi possível carregar horários");
        }
        const nextSlots = data.slots ?? [];
        setSlots(nextSlots);
        setSlotsError(data.error ?? null);
        setTime((current) => (current && nextSlots.includes(current) ? current : ""));
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setSlots([]);
        setTime("");
        setSlotsError(error instanceof Error ? error.message : "Falha ao buscar horários");
      })
      .finally(() => {
        if (!controller.signal.aborted) setSlotsLoading(false);
      });

    return () => controller.abort();
  }, [date, selected, prefsQuery]);

  function toggleService(serviceId: string) {
    setSelected((current) => {
      const removing = current.includes(serviceId);
      const next = removing
        ? current.filter((id) => id !== serviceId)
        : [...current, serviceId];
      if (removing) {
        setProByService((prev) => {
          if (!(serviceId in prev)) return prev;
          const cleaned = { ...prev };
          delete cleaned[serviceId];
          return cleaned;
        });
      }
      return next;
    });
  }

  function setProfessionalForService(serviceId: string, professionalId: string) {
    setProByService((prev) => {
      const next = { ...prev };
      if (!professionalId) {
        delete next[serviceId];
      } else {
        next[serviceId] = professionalId;
      }
      return next;
    });
  }

  return (
    <section
      id="entrada-balcao"
      className="scroll-mt-24 rounded-2xl border border-ink/10 bg-foam p-5"
    >
      <h2 className="font-sans text-lg font-semibold text-ink">Entrada no balcão</h2>
      <p className="mt-1 text-sm text-ink/55">
        Cliente sem reserva no site: cadastre serviços, profissional (opcional) e horário. Com
        sinal, registra o que já cobrou; com pagamento integral, a ficha entra para atender agora
        e cobrar o total depois.
      </p>

      <form
        action={createWalkInReservationAction}
        className="mt-4 space-y-4"
        onSubmit={(event) => {
          if (confirmDuplicateRef.current) return;
          const form = event.currentTarget;
          const name = String(new FormData(form).get("customerName") ?? "");
          const phone = String(new FormData(form).get("customerPhone") ?? "");
          if (!name || !phone || !date || !time || selected.length === 0) return;
          event.preventDefault();
          void fetch("/api/admin/duplicate-check", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              customerName: name,
              customerPhone: phone,
              date,
              startTime: time,
              serviceIds: selected,
            }),
          })
            .then(async (response) => {
              const json = (await response.json().catch(() => null)) as {
                warning?: { message?: string } | null;
              } | null;
              if (json?.warning?.message) {
                setDuplicateMessage(json.warning.message);
                return;
              }
              confirmDuplicateRef.current = true;
              form.requestSubmit();
            })
            .catch(() => {
              confirmDuplicateRef.current = true;
              form.requestSubmit();
            });
        }}
      >
        <input type="hidden" name="next" value={nextPath} />
        <input type="hidden" name="paymentMode" value={paymentMode} />
        {Object.entries(preferredByService).map(([serviceId, professionalId]) => (
          <input
            key={`${serviceId}:${professionalId}`}
            type="hidden"
            name="preferredPro"
            value={`${serviceId}:${professionalId}`}
          />
        ))}

        <fieldset>
          <legend className="text-sm font-medium text-ink">Forma de pagamento</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <label
              className={`flex cursor-pointer flex-col gap-1 rounded-xl border px-3 py-3 text-sm ${
                !isIntegral ? "border-olive/40 bg-olive/10" : "border-ink/10 bg-mist/70"
              }`}
            >
              <span className="flex items-center gap-2 font-medium text-ink">
                <input
                  type="radio"
                  name="paymentModeUi"
                  checked={!isIntegral}
                  onChange={() => setPaymentMode("sinal")}
                />
                Sinal {OPERATION.depositPercent}% agora
              </span>
              <span className="pl-6 text-xs text-ink/55">
                Registra o sinal cobrado; restante fica para baixa depois.
              </span>
            </label>
            <label
              className={`flex cursor-pointer flex-col gap-1 rounded-xl border px-3 py-3 text-sm ${
                isIntegral ? "border-olive/40 bg-olive/10" : "border-ink/10 bg-mist/70"
              }`}
            >
              <span className="flex items-center gap-2 font-medium text-ink">
                <input
                  type="radio"
                  name="paymentModeUi"
                  checked={isIntegral}
                  onChange={() => setPaymentMode("integral")}
                />
                Pagamento integral
              </span>
              <span className="pl-6 text-xs text-ink/55">
                Faz o serviço e paga o total depois — uma baixa no caixa.
              </span>
            </label>
          </div>
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-ink/60">
            Nome
            <input
              name="customerName"
              required
              autoComplete="name"
              className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
              placeholder="Nome do cliente"
            />
          </label>
          <label className="block text-sm text-ink/60">
            WhatsApp
            <input
              name="customerPhone"
              required
              inputMode="tel"
              autoComplete="tel"
              className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
              placeholder="(11) 9……"
            />
          </label>
        </div>

        <label className="block text-sm text-ink/60">
          E-mail (opcional — envia confirmação se preencher)
          <input
            name="customerEmail"
            type="email"
            autoComplete="email"
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
            placeholder="se tiver"
          />
        </label>

        <fieldset>
          <legend className="text-sm font-medium text-ink">Serviços</legend>
          <div className="mt-2 space-y-3">
            {SERVICE_CATEGORIES.map((category) => {
              const items = services.filter((service) => service.category === category.id);
              if (items.length === 0) return null;
              return (
                <div key={category.id}>
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink/45">
                    {category.label}
                  </p>
                  <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                    {items.map((service) => {
                      const checked = selected.includes(service.id);
                      return (
                        <li key={service.id}>
                          <label
                            className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-sm ${
                              checked
                                ? "border-olive/40 bg-olive/10"
                                : "border-ink/10 bg-mist/70"
                            }`}
                          >
                            <input
                              type="checkbox"
                              name="serviceIds"
                              value={service.id}
                              checked={checked}
                              onChange={() => toggleService(service.id)}
                              className="mt-0.5"
                            />
                            <span>
                              <span className="font-medium text-ink">{service.name}</span>
                              <span className="mt-0.5 block text-xs text-ink/50">
                                {service.priceCents != null
                                  ? formatBRL(service.priceCents)
                                  : "Sob consulta"}
                                {service.durationMinutes != null
                                  ? ` · ${service.durationMinutes} min`
                                  : ""}
                              </span>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </fieldset>

        {selectedServices.length > 0 ? (
          <fieldset>
            <legend className="text-sm font-medium text-ink">Profissional por serviço</legend>
            <p className="mt-1 text-xs text-ink/50">
              Opcional — se não escolher, a equipe encaixa quem estiver livre.
            </p>
            <ul className="mt-2 space-y-2">
              {selectedServices.map((service) => {
                const options = professionalsForService(service.id);
                return (
                  <li
                    key={service.id}
                    className="rounded-xl border border-ink/10 bg-mist/70 px-3 py-3 sm:flex sm:items-center sm:justify-between sm:gap-4"
                  >
                    <p className="text-sm font-medium text-ink">{service.name}</p>
                    <label className="mt-2 block text-sm sm:mt-0 sm:min-w-[14rem]">
                      <span className="sr-only">Profissional para {service.name}</span>
                      <select
                        value={proByService[service.id] ?? ""}
                        onChange={(event) =>
                          setProfessionalForService(service.id, event.target.value)
                        }
                        className="w-full rounded-xl border border-ink/10 bg-foam px-3 py-2.5 text-sm text-ink outline-none ring-olive focus:ring-2"
                      >
                        <option value="">Sem preferência</option>
                        {options.map((pro) => (
                          <option key={pro.id} value={pro.id}>
                            {pro.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        ) : null}

        <p
          className={`rounded-xl px-3 py-2 text-sm font-semibold ${
            otherDay
              ? "border border-amber-300 bg-amber-50 text-ink"
              : "bg-olive/10 text-olive-deep"
          }`}
        >
          Data do atendimento: {date ? formatDate(date) : "escolha a data"}
          {date && otherDay ? " — não é hoje. Confira o dia antes de salvar." : date ? " — hoje" : ""}
        </p>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-ink/60">
            Data
            <input
              type="date"
              name="date"
              required
              value={date}
              min={OPERATION.startDate}
              max={OPERATION.endDate}
              onChange={(event) => {
                const next = event.target.value;
                if (next && !isOperationOpenDate(next)) {
                  setDate("");
                  setTime("");
                  window.alert(
                    (OPERATION.closedDates as readonly string[]).includes(next)
                      ? `${formatDate(next)} estamos fechados. Escolha outro dia.`
                      : "Data fora dos dias de atendimento.",
                  );
                  return;
                }
                setDate(next);
              }}
              className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
            />
          </label>
          <label className="block text-sm text-ink/60">
            Horário de início
            <select
              name="startTime"
              required
              value={time}
              onChange={(event) => setTime(event.target.value)}
              disabled={slotsLoading || selected.length === 0}
              className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2 disabled:opacity-60"
            >
              <option value="">
                {slotsLoading
                  ? "Buscando horários…"
                  : selected.length === 0
                    ? "Escolha os serviços"
                    : slots.length === 0
                      ? "Sem horário livre"
                      : "Selecione"}
              </option>
              {slots.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
          </label>
        </div>
        {slotsError ? <p className="text-xs text-coral">{slotsError}</p> : null}
        {Object.keys(preferredByService).length > 0 && !slotsLoading && slots.length === 0 && !slotsError ? (
          <p className="text-xs text-ink/55">
            Com essa preferência não há horário livre — tente outro profissional ou “Sem preferência”.
          </p>
        ) : null}

        <div className="rounded-xl bg-mist/80 px-3 py-3 text-sm text-ink/70">
          <p>
            Total estimado:{" "}
            <strong className="text-ink">
              {baseTotal != null ? formatBRL(baseTotal) : "Sob consulta"}
            </strong>
            {priceMultiplierForDate(date) > 1 ? " (tabela do dia)" : ""}
          </p>
          {!isIntegral ? (
            <p className="mt-1">
              Sinal sugerido ({OPERATION.depositPercent}%):{" "}
              <strong className="text-ink">
                {suggestedDeposit > 0 ? formatBRL(suggestedDeposit) : "—"}
              </strong>
            </p>
          ) : (
            <p className="mt-1 text-ink/60">
              Sem sinal agora — o valor total fica pendente para baixa após o atendimento.
            </p>
          )}
        </div>

        {isIntegral ? (
          <label className="block text-sm text-ink/60">
            Valor total a cobrar (R$)
            {baseTotal == null ? " — obrigatório" : " — deixe em branco para usar o catálogo"}
            <input
              name="totalBrl"
              value={totalOverride}
              onChange={(event) => setTotalOverride(event.target.value)}
              required={baseTotal == null}
              inputMode="decimal"
              placeholder={
                baseTotal != null ? amountBrlFromCents(baseTotal) : "ex.: 450,00"
              }
              className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
            />
          </label>
        ) : (
          <>
            <label className="block text-sm text-ink/60">
              Sinal cobrado (R$) — deixe em branco para usar o {OPERATION.depositPercent}%
              <input
                name="depositBrl"
                value={depositOverride}
                onChange={(event) => setDepositOverride(event.target.value)}
                inputMode="decimal"
                placeholder={
                  suggestedDeposit > 0 ? amountBrlFromCents(suggestedDeposit) : "ex.: 150,00"
                }
                className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
              />
            </label>

            <fieldset>
              <legend className="text-sm font-medium text-ink">Como o sinal foi pago</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                <label className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-mist px-3 py-2 text-sm">
                  <input type="radio" name="channel" value="pix_rede" defaultChecked />
                  PIX Rede
                </label>
                <label className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-mist px-3 py-2 text-sm">
                  <input type="radio" name="channel" value="card_machine" />
                  Cartão
                </label>
                <label className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-mist px-3 py-2 text-sm">
                  <input type="radio" name="channel" value="manual" />
                  Outro / manual
                </label>
              </div>
            </fieldset>

            <label className="block text-sm text-ink/60">
              NSU / comprovante (opcional)
              <input
                name="nsu"
                className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
                placeholder="se tiver na maquininha"
                autoComplete="off"
              />
            </label>
          </>
        )}

        <label className="block text-sm text-ink/60">
          Observação (opcional)
          <input
            name="notes"
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-2.5 text-sm outline-none ring-olive focus:ring-2"
            placeholder="ex.: chegou sem reserva no WhatsApp"
            autoComplete="off"
          />
        </label>

        {duplicateMessage ? (
          <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-ink">
            <p>{duplicateMessage}</p>
            <button
              type="button"
              className="rounded-full bg-olive px-4 py-2 text-xs font-semibold text-foam"
              onClick={(event) => {
                const form = event.currentTarget.form;
                confirmDuplicateRef.current = true;
                setDuplicateMessage(null);
                form?.requestSubmit();
              }}
            >
              Confirmar e criar mesmo assim
            </button>
          </div>
        ) : null}

        <AdminSubmitButton
          label={isIntegral ? "Criar ficha (paga depois)" : "Criar ficha e registrar sinal"}
          pendingLabel="Criando ficha…"
          className="cta-green relative z-10 min-h-12 w-full rounded-full px-4 py-3 text-sm font-semibold disabled:cursor-wait disabled:opacity-70"
        />
      </form>
    </section>
  );
}

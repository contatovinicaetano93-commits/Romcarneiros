"use client";

import { useMemo, useState } from "react";
import { createWalkInReservationAction } from "@/app/admin/actions";
import { formatBRL } from "@/lib/format";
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
};

export function EncaixeForm({
  date,
  dateLabel,
  time,
  professionalId,
  professionalName,
  services,
  nextPath,
  onClose,
}: EncaixeFormProps) {
  const available = useMemo(
    () => services.filter((service) => service.professionalIds.includes(professionalId)),
    [professionalId, services],
  );
  const [serviceId, setServiceId] = useState(available[0]?.id ?? "");
  const [payLater, setPayLater] = useState(true);
  const [channel, setChannel] = useState<"card_machine" | "pix_rede">("card_machine");
  const selected = available.find((service) => service.id === serviceId);
  const depositCents = depositFromTotalCents(selected?.priceCents ?? null);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 p-3 sm:items-center">
      <form
        action={createWalkInReservationAction}
        className="max-h-[92vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-foam p-5 shadow-lg"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-olive">Encaixe</p>
            <h2 className="mt-1 font-sans text-xl font-semibold text-ink">
              {professionalName} · {dateLabel} às {time}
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

        <input type="hidden" name="date" value={date} />
        <input type="hidden" name="startTime" value={time} />
        <input type="hidden" name="next" value={nextPath} />
        <input type="hidden" name="paymentMode" value={payLater ? "integral" : "sinal"} />
        <input type="hidden" name="channel" value={channel} />
        {serviceId ? (
          <>
            <input type="hidden" name="serviceIds" value={serviceId} />
            <input type="hidden" name="preferredPro" value={`${serviceId}:${professionalId}`} />
          </>
        ) : null}

        <label className="block text-sm">
          <span className="font-medium text-ink">Nome da cliente</span>
          <input
            required
            name="customerName"
            className="mt-1 w-full rounded-xl border border-ink/10 bg-mist px-3 py-3 text-base outline-none ring-olive focus:ring-2"
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink">WhatsApp</span>
          <input
            required
            name="customerPhone"
            inputMode="tel"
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
          <legend className="text-sm font-medium text-ink">Pagamento</legend>
          <button
            type="button"
            onClick={() => setPayLater(true)}
            className={`w-full rounded-xl border px-3 py-3 text-left text-sm ${
              payLater ? "border-olive bg-olive/10" : "border-ink/10 bg-mist"
            }`}
          >
            <span className="font-medium text-ink">Paga no final</span>
            <span className="mt-0.5 block text-xs text-ink/55">
              Encaixa agora e cobra o total depois do atendimento.
            </span>
          </button>
          <button
            type="button"
            onClick={() => setPayLater(false)}
            className={`w-full rounded-xl border px-3 py-3 text-left text-sm ${
              !payLater ? "border-olive bg-olive/10" : "border-ink/10 bg-mist"
            }`}
          >
            <span className="font-medium text-ink">Já recebi o sinal de 30%</span>
            <span className="mt-0.5 block text-xs text-ink/55">
              Use só se o sinal de 30% já entrou.
              {depositCents > 0 ? ` Sinal: ${formatBRL(depositCents)}.` : ""}
            </span>
          </button>
          {!payLater ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setChannel("card_machine")}
                className={`rounded-xl border px-3 py-3 text-sm ${
                  channel === "card_machine" ? "border-olive bg-olive/10" : "border-ink/10 bg-mist"
                }`}
              >
                Cartão
              </button>
              <button
                type="button"
                onClick={() => setChannel("pix_rede")}
                className={`rounded-xl border px-3 py-3 text-sm ${
                  channel === "pix_rede" ? "border-olive bg-olive/10" : "border-ink/10 bg-mist"
                }`}
              >
                PIX da maquininha
              </button>
            </div>
          ) : null}
        </fieldset>

        {selected ? (
          <p className="text-xs text-ink/55">
            Este serviço ocupa cerca de {selected.durationMinutes} minutos a partir das {time}. Valor{" "}
            {selected.priceLabel}.
          </p>
        ) : null}

        <button
          type="submit"
          disabled={!serviceId}
          className="cta-green w-full rounded-full px-5 py-3 text-sm font-semibold disabled:opacity-40"
        >
          Confirmar encaixe
        </button>
      </form>
    </div>
  );
}

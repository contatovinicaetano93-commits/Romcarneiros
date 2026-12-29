"use client";

import { useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { rescheduleReservationAction } from "@/app/admin/actions";
import { formatBRL } from "@/lib/format";
import type { RescheduleOptions } from "@/lib/reschedule-types";

type RescheduleReservationFormProps = {
  reservationId: string;
  options: RescheduleOptions;
  nextPath: string;
  movesWholeReservation?: boolean;
};

function SubmitButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className="rounded-full bg-olive px-3 py-1.5 text-xs font-semibold text-foam disabled:opacity-50"
    >
      {pending ? "Salvando…" : "Salvar novo agendamento"}
    </button>
  );
}

export function RescheduleReservationForm({
  reservationId,
  options,
  nextPath,
  movesWholeReservation = false,
}: RescheduleReservationFormProps) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(options.currentDate);
  const [startTime, setStartTime] = useState("");
  const [acceptedPrice, setAcceptedPrice] = useState(false);

  const selectedDay = useMemo(
    () => options.days.find((day) => day.date === date) ?? options.days[0],
    [date, options.days],
  );
  const preview = selectedDay?.preview;
  const slots = selectedDay?.slots ?? [];
  const needsPriceAck = Boolean(preview?.priceChanged);
  const blocked = Boolean(preview?.blockedReason);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative z-10 rounded-full border border-olive/35 bg-white px-3 py-1.5 text-xs font-semibold text-olive-deep transition hover:bg-olive/10"
      >
        Ajustar agendamento
      </button>
    );
  }

  return (
    <form
      action={rescheduleReservationAction}
      className="relative z-10 space-y-2 rounded-xl border border-olive/25 bg-white p-3"
    >
      <input type="hidden" name="reservationId" value={reservationId} />
      <input type="hidden" name="next" value={nextPath} />
      <p className="text-xs text-ink/60">
        Atual:{" "}
        <strong className="text-ink">
          {options.currentDateLabel} às {options.currentStartTime}
        </strong>
        . O sinal já pago continua. Os profissionais e a duração permanecem.
        {movesWholeReservation ? " Todos os serviços desta reserva mudam juntos." : ""}
      </p>
      <label className="block text-xs text-ink/60">
        Novo dia
        <select
          name="date"
          required
          value={date}
          onChange={(event) => {
            setDate(event.target.value);
            setStartTime("");
            setAcceptedPrice(false);
          }}
          className="mt-1 w-full rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm text-ink outline-none ring-olive focus:ring-2"
        >
          {options.days.map((day) => (
            <option key={day.date} value={day.date}>
              {day.dateLabel}
              {day.date === "2026-12-31" ? " · +20%" : ""}
            </option>
          ))}
        </select>
      </label>
      {preview ? (
        <div className="rounded-xl bg-mist px-3 py-2 text-xs text-ink/70">
          <p>{preview.summary}</p>
          {preview.remainingDeltaCents !== 0 ? (
            <p className="mt-1 font-medium text-ink">
              Diferença no restante: {formatBRL(preview.remainingDeltaCents)}
            </p>
          ) : null}
        </div>
      ) : null}
      {blocked ? <p className="text-xs text-coral">{preview?.blockedReason}</p> : null}
      {!blocked && slots.length === 0 ? (
        <p className="text-xs text-coral">
          Não há horário livre neste dia com os mesmos profissionais.
        </p>
      ) : null}
      {!blocked && slots.length > 0 ? (
        <label className="block text-xs text-ink/60">
          Novo horário de início
          <select
            name="startTime"
            required
            value={startTime}
            onChange={(event) => setStartTime(event.target.value)}
            className="mt-1 w-full rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm text-ink outline-none ring-olive focus:ring-2"
          >
            <option value="">Selecione</option>
            {slots.map((slot) => (
              <option key={slot} value={slot}>
                {slot}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {needsPriceAck && !blocked ? (
        <label className="flex items-start gap-2 text-xs text-ink">
          <input
            type="checkbox"
            checked={acceptedPrice}
            onChange={(event) => setAcceptedPrice(event.target.checked)}
            className="mt-0.5"
          />
          <span>Vi a diferença de preço e confirmo o novo restante antes de salvar.</span>
        </label>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {!blocked && slots.length > 0 ? (
          <SubmitButton disabled={!startTime || (needsPriceAck && !acceptedPrice)} />
        ) : null}
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setDate(options.currentDate);
            setStartTime("");
            setAcceptedPrice(false);
          }}
          className="px-2 py-1.5 text-xs font-medium text-ink/55"
        >
          Voltar
        </button>
      </div>
    </form>
  );
}

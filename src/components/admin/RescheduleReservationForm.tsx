"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { rescheduleReservationAction } from "@/app/admin/actions";

type RescheduleReservationFormProps = {
  reservationId: string;
  currentStartTime: string;
  slots: string[];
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
      {pending ? "Salvando…" : "Salvar novo horário"}
    </button>
  );
}

export function RescheduleReservationForm({
  reservationId,
  currentStartTime,
  slots,
  nextPath,
  movesWholeReservation = false,
}: RescheduleReservationFormProps) {
  const [open, setOpen] = useState(false);
  const [startTime, setStartTime] = useState("");

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative z-10 rounded-full border border-olive/35 bg-white px-3 py-1.5 text-xs font-semibold text-olive-deep transition hover:bg-olive/10"
      >
        Ajustar horário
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
        Início atual: <strong className="text-ink">{currentStartTime}</strong>. O pagamento e os
        profissionais continuam os mesmos.
        {movesWholeReservation ? " Todos os serviços desta reserva mudam juntos." : ""}
      </p>
      {slots.length === 0 ? (
        <p className="text-xs text-coral">
          Não há outro horário livre neste dia com os mesmos profissionais.
        </p>
      ) : (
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
      )}
      <div className="flex flex-wrap items-center gap-2">
        {slots.length > 0 ? <SubmitButton disabled={!startTime} /> : null}
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setStartTime("");
          }}
          className="px-2 py-1.5 text-xs font-medium text-ink/55"
        >
          Voltar
        </button>
      </div>
    </form>
  );
}

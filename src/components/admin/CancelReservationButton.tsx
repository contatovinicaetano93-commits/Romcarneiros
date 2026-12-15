"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { cancelReservationAction } from "@/app/admin/actions";

type CancelReservationButtonProps = {
  reservationId: string;
  customerName: string;
  nextPath?: string;
};

function CancelFormActions({ onBack }: { onBack: () => void }) {
  const { pending } = useFormStatus();

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="submit"
        disabled={pending}
        className="rounded-full bg-coral px-4 py-2 text-xs font-semibold text-foam disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? "Cancelando…" : "Confirmar cancelamento"}
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={onBack}
        className="rounded-full border border-ink/15 px-4 py-2 text-xs font-medium text-ink/70 disabled:opacity-50"
      >
        Voltar
      </button>
    </div>
  );
}

/**
 * Cancela a ficha (libera horário). Confirma antes de enviar.
 */
export function CancelReservationButton({
  reservationId,
  customerName,
  nextPath = "/admin/clientes",
}: CancelReservationButtonProps) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="relative z-10 rounded-full border border-coral/35 px-3 py-1.5 text-xs font-medium text-coral transition hover:bg-coral/10"
      >
        Cancelar reserva
      </button>
    );
  }

  return (
    <form
      action={cancelReservationAction}
      className="relative z-10 space-y-2 rounded-xl border border-coral/25 bg-coral/5 p-3"
    >
      <input type="hidden" name="reservationId" value={reservationId} />
      <input type="hidden" name="next" value={nextPath} />
      <p className="text-sm text-ink">
        Cancelar a ficha de <strong>{customerName}</strong>? O horário volta a ficar livre.
      </p>
      <label className="block text-xs text-ink/55">
        Motivo (opcional)
        <input
          name="reason"
          className="mt-1 w-full rounded-xl border border-ink/10 bg-foam px-3 py-2 text-sm outline-none ring-olive focus:ring-2"
          placeholder="ex.: desistiu / remarcou"
          autoComplete="off"
        />
      </label>
      <CancelFormActions onBack={() => setConfirming(false)} />
    </form>
  );
}

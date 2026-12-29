"use client";

import { useState } from "react";
import { markNoShowReservationAction } from "@/app/admin/actions";

type NoShowReservationButtonProps = {
  reservationId: string;
  customerName: string;
  nextPath?: string;
};

/** Marca falta: libera o horário e mantém o sinal no caixa. */
export function NoShowReservationButton({
  reservationId,
  customerName,
  nextPath = "/admin/reservas",
}: NoShowReservationButtonProps) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="relative z-10 rounded-full border border-ink/20 px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-mist"
      >
        Marcar falta
      </button>
    );
  }

  return (
    <form
      action={markNoShowReservationAction}
      className="relative z-10 space-y-2 rounded-xl border border-ink/15 bg-mist p-3"
    >
      <input type="hidden" name="reservationId" value={reservationId} />
      <input type="hidden" name="next" value={nextPath} />
      <p className="text-sm text-ink">
        Marcar falta de <strong>{customerName}</strong>? O horário volta a ficar livre. O sinal já
        pago permanece no caixa e não é reembolsado.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-foam"
        >
          Confirmar falta
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className="rounded-full border border-ink/15 px-4 py-2 text-xs font-medium text-ink/70"
        >
          Voltar
        </button>
      </div>
    </form>
  );
}

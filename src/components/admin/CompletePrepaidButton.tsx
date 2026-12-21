import { completePrepaidReservationAction } from "@/app/admin/actions";

export function CompletePrepaidButton({
  reservationId,
  nextPath,
}: {
  reservationId: string;
  nextPath: string;
}) {
  return (
    <form action={completePrepaidReservationAction}>
      <input type="hidden" name="reservationId" value={reservationId} />
      <input type="hidden" name="next" value={nextPath} />
      <button
        type="submit"
        className="relative z-10 rounded-full border border-olive/30 px-3 py-1.5 text-xs font-medium text-olive transition hover:bg-olive/10"
      >
        Concluir atendimento
      </button>
    </form>
  );
}

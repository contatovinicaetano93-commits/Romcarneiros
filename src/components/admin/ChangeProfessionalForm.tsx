"use client";

import { useFormStatus } from "react-dom";
import { changeReservationProfessionalAction } from "@/app/admin/actions";
import type { ChangeProfessionalService } from "@/lib/professional-choices";

type ChangeProfessionalFormProps = {
  reservationId: string;
  services: ChangeProfessionalService[];
  nextPath: string;
};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-full bg-olive px-3 py-1.5 text-xs font-semibold text-foam disabled:opacity-70"
    >
      {pending ? "Salvando…" : "Trocar profissional"}
    </button>
  );
}

export function ChangeProfessionalForm({
  reservationId,
  services,
  nextPath,
}: ChangeProfessionalFormProps) {
  if (services.length === 0) return null;

  return (
    <div className="space-y-2">
      {services.map((service) => (
        <form
          key={`${reservationId}-${service.serviceId}`}
          action={changeReservationProfessionalAction}
          className="space-y-2 rounded-xl border border-ink/10 bg-mist/70 p-3"
        >
          <input type="hidden" name="reservationId" value={reservationId} />
          <input type="hidden" name="serviceId" value={service.serviceId} />
          <input type="hidden" name="next" value={nextPath} />
          <label className="block text-xs text-ink/60">
            {service.serviceName}
            <select
              name="professionalId"
              defaultValue={service.professionalId ?? ""}
              className="mt-1 w-full rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm text-ink outline-none ring-olive focus:ring-2"
            >
              {service.professionalId &&
              !service.options.some((option) => option.id === service.professionalId) ? (
                <option value={service.professionalId}>Equipe (a definir)</option>
              ) : null}
              {service.options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-start gap-2 text-xs text-ink/65">
            <input type="checkbox" name="allowOverlap" value="1" className="mt-0.5" />
            <span>Se esse profissional já tiver cliente nesse horário, manter as duas juntas.</span>
          </label>
          <SubmitButton />
        </form>
      ))}
    </div>
  );
}

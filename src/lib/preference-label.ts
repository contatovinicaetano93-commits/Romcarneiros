import { getProfessional } from "@/lib/professionals";
import type { Reservation } from "@/lib/types";

/** Texto da preferência gravada. Fichas antigas não têm o campo. */
export function preferenceLabelForService(
  reservation: Reservation,
  serviceId: string,
): string {
  const prefs = reservation.professionalPreferenceByService;
  if (!prefs) return "Preferência não registrada";
  if (!(serviceId in prefs)) return "Sem preferência";
  const professionalId = prefs[serviceId];
  if (!professionalId) return "Sem preferência";
  return getProfessional(professionalId)?.name ?? professionalId;
}

export function preferenceRecordFromChoice(
  serviceIds: string[],
  preferredByService: Readonly<Record<string, string>>,
): Record<string, string | null> {
  const recorded: Record<string, string | null> = {};
  for (const serviceId of serviceIds) {
    recorded[serviceId] = preferredByService[serviceId] ?? null;
  }
  return recorded;
}

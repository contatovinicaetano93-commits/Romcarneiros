import { SERVICES } from "@/lib/catalog";
import { getProfessional } from "@/lib/professionals";
import { resolveReservationAssignments } from "@/lib/scheduling";
import { listReservations } from "@/lib/store";
import type { Reservation, ServiceAssignment } from "@/lib/types";

export type ProfessionalAgendaItem = {
  reservationId: string;
  customerName: string;
  customerPhone: string;
  date: string;
  serviceId: string;
  serviceName: string;
  startTime: string;
  endTime: string;
  status: Reservation["status"];
};

/** Agenda de um profissional a partir das alocações (salvas ou reconstruídas). */
export function listAgendaForProfessional(professionalId: string): ProfessionalAgendaItem[] {
  const pro = getProfessional(professionalId);
  if (!pro) return [];

  const reservations = listReservations().filter(
    (r) => r.status === "confirmed" || r.status === "completed" || r.status === "pending_deposit",
  );
  const byDate = new Map<string, Reservation[]>();
  for (const reservation of reservations) {
    const list = byDate.get(reservation.date) ?? [];
    list.push(reservation);
    byDate.set(reservation.date, list);
  }

  const servicesById = new Map(SERVICES.map((s) => [s.id, s.name]));
  const items: ProfessionalAgendaItem[] = [];

  for (const reservation of reservations) {
    const peers = byDate.get(reservation.date) ?? [reservation];
    const assignments: ServiceAssignment[] = resolveReservationAssignments(reservation, peers);
    for (const assignment of assignments) {
      if (assignment.professionalId !== professionalId) continue;
      items.push({
        reservationId: reservation.id,
        customerName: reservation.customerName,
        customerPhone: reservation.customerPhone,
        date: reservation.date,
        serviceId: assignment.serviceId,
        serviceName: servicesById.get(assignment.serviceId) ?? assignment.serviceId,
        startTime: assignment.startTime,
        endTime: assignment.endTime,
        status: reservation.status,
      });
    }
  }

  return items.sort((a, b) => {
    const byDateCmp = a.date.localeCompare(b.date);
    if (byDateCmp !== 0) return byDateCmp;
    return a.startTime.localeCompare(b.startTime);
  });
}

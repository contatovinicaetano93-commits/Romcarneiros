import { professionalsForService } from "@/lib/professionals";
import type { ReservationDetailModel } from "@/lib/reservation-detail";

export type ProfessionalChoice = {
  id: string;
  name: string;
};

export type ChangeProfessionalService = {
  serviceId: string;
  serviceName: string;
  professionalId: string | null;
  options: ProfessionalChoice[];
};

export function professionalChoicesForDetail(
  detail: ReservationDetailModel,
): ChangeProfessionalService[] {
  return detail.windows.map((window) => ({
    serviceId: window.serviceId,
    serviceName: window.name,
    professionalId: window.professionalId,
    options: professionalsForService(window.serviceId).map((pro) => ({
      id: pro.id,
      name: pro.name,
    })),
  }));
}

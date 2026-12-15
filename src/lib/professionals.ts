import type { ServiceCategory } from "@/lib/types";

export type ProfessionalRole = "hairstylist" | "make_up" | "nail_designer";

export type Professional = {
  id: string;
  name: string;
  role: ProfessionalRole;
  roleLabel: string;
  /** Serviços do catálogo que esta pessoa realiza. */
  serviceIds: string[];
  /** PIN do painel individual (`/pro`) — só agenda, sem operação. */
  accessPin: string;
  notes?: string;
};

const HAIR_CORE = [
  "svc_escova",
  "svc_escova-babyliss",
  "svc_hidratacao",
] as const;

const HAIR_CUT = ["svc_corte", "svc_corte-masculino"] as const;
const HAIR_PENTEADO = ["svc_penteado"] as const;
const HAIR_BARBA = ["svc_barba"] as const;

const MAKE = ["svc_maquiagem-social", "svc_maquiagem-festival"] as const;

const NAILS = [
  "svc_mao-e-pe",
  "svc_mao",
  "svc_pe",
  "svc_esmaltacao-gel",
  "svc_blindagem",
] as const;

/**
 * Equipe Carneiros — quem faz o quê (lista operacional da Amanda).
 * Serviços sem profissional mapeado usam capacidade reserva (1 cadeira virtual).
 */
export const PROFESSIONALS: Professional[] = [
  {
    id: "pro_alex_mello",
    name: "Alex Mello",
    role: "hairstylist",
    roleLabel: "Hairstylist",
    serviceIds: ["svc_teste", ...HAIR_CUT, ...HAIR_BARBA, ...HAIR_CORE, ...HAIR_PENTEADO],
    accessPin: "1101",
    notes: "Corte masculino e feminino, barba, escova, babyliss e finalizações",
  },
  {
    id: "pro_elvis_teixeira",
    name: "Elvis Teixeira",
    role: "hairstylist",
    roleLabel: "Hairstylist",
    serviceIds: ["svc_teste", ...HAIR_CUT, ...HAIR_BARBA, ...HAIR_CORE, ...HAIR_PENTEADO],
    accessPin: "1102",
    notes: "Corte masculino e feminino, barba, escova, babyliss e finalizações",
  },
  {
    id: "pro_lucas_sales",
    name: "Lucas Sales",
    role: "hairstylist",
    roleLabel: "Hairstylist",
    serviceIds: [...HAIR_CUT, ...HAIR_PENTEADO, ...HAIR_CORE],
    accessPin: "1103",
    notes: "Corte, penteados, manutenção de mega, escova, babyliss e finalizações",
  },
  {
    id: "pro_narcelho_alves",
    name: "Narcelho Alves",
    role: "hairstylist",
    roleLabel: "Hairstylist",
    serviceIds: [...HAIR_CUT, ...HAIR_PENTEADO, ...HAIR_CORE],
    accessPin: "1104",
    notes: "Corte, penteados, escova, babyliss e finalizações",
  },
  {
    id: "pro_tata_sanntoro",
    name: "Tata Sanntoro",
    role: "hairstylist",
    roleLabel: "Hairstylist",
    serviceIds: [...HAIR_PENTEADO, ...HAIR_CORE],
    accessPin: "1105",
    notes: "Penteados, escova, babyliss e finalizações (sem corte)",
  },
  {
    id: "pro_anderson_augusto",
    name: "Anderson Augusto",
    role: "make_up",
    roleLabel: "Make-up artist",
    serviceIds: [...MAKE],
    accessPin: "2201",
  },
  {
    id: "pro_francine_couto",
    name: "Francine Couto",
    role: "make_up",
    roleLabel: "Make-up artist",
    serviceIds: [...MAKE],
    accessPin: "2202",
  },
  {
    id: "pro_gisele_faglioni",
    name: "Gisele Faglioni",
    role: "make_up",
    roleLabel: "Make-up artist",
    serviceIds: [...MAKE],
    accessPin: "2203",
  },
  {
    id: "pro_samila_santos",
    name: "Samila Santos",
    role: "nail_designer",
    roleLabel: "Nail designer",
    serviceIds: [...NAILS],
    accessPin: "3301",
  },
];

/** Cadeira virtual quando o serviço ainda não tem profissional na lista. */
export const FALLBACK_CHAIR_ID = "pro_fallback_chair";

export function listProfessionals(): Professional[] {
  return PROFESSIONALS;
}

export function getProfessional(id: string): Professional | undefined {
  return PROFESSIONALS.find((pro) => pro.id === id);
}

export function professionalsForService(serviceId: string): Professional[] {
  return PROFESSIONALS.filter((pro) => pro.serviceIds.includes(serviceId));
}

export function professionalsByRole(role: ProfessionalRole): Professional[] {
  return PROFESSIONALS.filter((pro) => pro.role === role);
}

export function professionalIdsForService(serviceId: string): string[] {
  const pros = professionalsForService(serviceId);
  if (pros.length > 0) return pros.map((pro) => pro.id);
  return [FALLBACK_CHAIR_ID];
}

export const PROFESSIONAL_ROLE_ORDER: ProfessionalRole[] = [
  "hairstylist",
  "make_up",
  "nail_designer",
];

export const PROFESSIONAL_ROLE_LABEL: Record<ProfessionalRole, string> = {
  hairstylist: "Feminino / masculino",
  make_up: "Maquiagem",
  nail_designer: "Unhas",
};

export function categoryHintForRole(role: ProfessionalRole): ServiceCategory[] {
  switch (role) {
    case "hairstylist":
      return ["cabelo", "barbearia"];
    case "make_up":
      return ["rosto"];
    case "nail_designer":
      return ["unhas"];
    default: {
      const _exhaustive: never = role;
      return _exhaustive;
    }
  }
}

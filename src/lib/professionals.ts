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
  /** Handle do Instagram sem @ (ex.: oficial_alexmello). */
  instagram?: string;
  /** Foto na landing (seção Equipe). */
  imageSrc?: string;
};

export function professionalInstagramUrl(handle: string): string {
  const clean = handle.trim().replace(/^@/, "");
  return `https://www.instagram.com/${encodeURIComponent(clean)}/`;
}

const HAIR_CORE = [
  "svc_escova",
  "svc_escova-babyliss",
  "svc_hidratacao",
] as const;

const HAIR_CUT = ["svc_corte", "svc_corte-masculino"] as const;
const HAIR_PENTEADO = ["svc_penteado"] as const;
const HAIR_BARBA = ["svc_barba"] as const;

const MAKE = ["svc_maquiagem-social", "svc_maquiagem-festival"] as const;

/** Sobrancelha / depilação — mesma equipe de make. */
const ROSTO_EXTRA = [
  "svc_design-sobrancelha",
  "svc_depilacao-rosto",
  "svc_depilacao-buco",
  "svc_depilacao-queixo",
  "svc_tintura-sobrancelhas",
] as const;

const NAILS = [
  "svc_mao-e-pe",
  "svc_mao",
  "svc_pe",
  "svc_esmaltacao-gel",
  "svc_blindagem",
  "svc_remocao-gel",
  "svc_conserto-unha",
  "svc_remover-alongamento",
  "svc_remover-esmalte-gel",
] as const;

/** Finalizações de barbearia além de corte/barba. */
const BARB_FINISH = ["svc_hidratacao-barbearia", "svc_celagem", "svc_tonalizante"] as const;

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
    serviceIds: [...HAIR_CUT, ...HAIR_BARBA, ...BARB_FINISH, ...HAIR_CORE, ...HAIR_PENTEADO],
    accessPin: "1101",
    notes: "Corte masculino e feminino, barba, escova, babyliss e finalizações",
    instagram: "oficial_alexmello",
    imageSrc: "/images/team/alex-mello.jpg",
  },
  {
    id: "pro_elvis_teixeira",
    name: "Elvis Teixeira",
    role: "hairstylist",
    roleLabel: "Hairstylist",
    serviceIds: [...HAIR_CUT, ...HAIR_BARBA, ...BARB_FINISH, ...HAIR_CORE, ...HAIR_PENTEADO],
    accessPin: "1102",
    notes: "Corte masculino e feminino, barba, escova, babyliss e finalizações",
    instagram: "elvisteixeirastyles",
    imageSrc: "/images/team/elvis-teixeira.jpg",
  },
  {
    id: "pro_lucas_sales",
    name: "Lucas Sales",
    role: "hairstylist",
    roleLabel: "Hairstylist",
    serviceIds: [...HAIR_CUT, ...HAIR_PENTEADO, ...HAIR_CORE, "svc_manutencao-mega"],
    accessPin: "1103",
    notes: "Corte, penteados, manutenção de mega, escova, babyliss e finalizações",
    instagram: "lucassalescabelos",
    imageSrc: "/images/team/lucas-sales.jpg",
  },
  {
    id: "pro_narcelho_alves",
    name: "Narcelho Alves",
    role: "hairstylist",
    roleLabel: "Hairstylist",
    serviceIds: [...HAIR_CUT, ...HAIR_PENTEADO, ...HAIR_CORE],
    accessPin: "1104",
    notes: "Corte, penteados, escova, babyliss e finalizações",
    instagram: "narcelhoalves",
    imageSrc: "/images/team/narcelho-alves.jpg",
  },
  {
    id: "pro_tata_sanntoro",
    name: "Tata Sanntoro",
    role: "hairstylist",
    roleLabel: "Hairstylist",
    serviceIds: [...HAIR_PENTEADO, ...HAIR_CORE],
    accessPin: "1105",
    notes: "Penteados, escova, babyliss e finalizações (sem corte)",
    instagram: "tatasanntoro",
    imageSrc: "/images/team/tata-sanntoro.jpg",
  },
  {
    id: "pro_anderson_augusto",
    name: "Anderson Augusto",
    role: "make_up",
    roleLabel: "Make-up artist",
    serviceIds: [...MAKE, ...ROSTO_EXTRA],
    accessPin: "2201",
    instagram: "augustomakeup",
    imageSrc: "/images/team/anderson-augusto.jpg",
  },
  {
    id: "pro_francine_couto",
    name: "Francine Couto",
    role: "make_up",
    roleLabel: "Make-up artist",
    serviceIds: [...MAKE, ...ROSTO_EXTRA],
    accessPin: "2202",
    instagram: "francouto",
    imageSrc: "/images/team/francine-couto.jpg",
  },
  {
    id: "pro_gisele_faglioni",
    name: "Gisele Faglioni",
    role: "make_up",
    roleLabel: "Make-up artist",
    serviceIds: [...MAKE, ...ROSTO_EXTRA],
    accessPin: "2203",
    instagram: "gi_faglioni",
    imageSrc: "/images/team/gisele-faglioni.jpg",
  },
  {
    id: "pro_samila_santos",
    name: "Samila Santos",
    role: "nail_designer",
    roleLabel: "Nail designer",
    serviceIds: [...NAILS],
    accessPin: "3301",
    instagram: "samilasantos21",
    imageSrc: "/images/team/samila-santos.jpg",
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

import type { Service, ServiceCategory } from "./types";

const svc = (
  slug: string,
  name: string,
  category: ServiceCategory,
  description: string,
  priceCents: number,
  durationMinutes: number,
): Service => ({
  id: `svc_${slug}`,
  slug,
  name,
  category,
  description,
  priceCents,
  durationMinutes,
  active: true,
});

/** Catálogo Amanda — temporada Carneiros (valores base da tabela). */
export const SERVICES: Service[] = [
  // Fluxo PIX de homologação — oculto do site/público; reative só se precisar testar.
  {
    ...svc(
      "teste",
      "Teste",
      "cabelo",
      "Produto de teste do fluxo de sinal PIX (uso interno).",
      333,
      15,
    ),
    active: false,
  },

  // Cabelo
  svc("escova", "Escova", "cabelo", "Finalização com movimento e brilho de verão.", 43000, 45),
  svc(
    "escova-babyliss",
    "Escova + Babyliss",
    "cabelo",
    "Escova com babyliss para ondas e volume.",
    54000,
    60,
  ),
  svc("penteado", "Penteado", "cabelo", "Penteado para evento, praia e fim de ano.", 75000, 75),
  svc("hidratacao", "Hidratação", "cabelo", "Reposição profunda pós-sol e sal.", 43000, 45),
  svc("corte", "Corte", "cabelo", "Corte sob medida para o clima da praia.", 65000, 45),
  svc(
    "manutencao-mega",
    "Manutenção de Mega",
    "cabelo",
    "Manutenção do mega hair para manter volume e comprimento.",
    90000,
    60,
  ),

  // Barbearia
  svc("corte-masculino", "Corte Masculino", "barbearia", "Corte masculino completo.", 50000, 40),
  svc("barba", "Barba", "barbearia", "Design e acabamento de barba.", 30000, 30),
  svc(
    "hidratacao-barbearia",
    "Hidratação",
    "barbearia",
    "Hidratação no protocolo de barbearia.",
    19000,
    30,
  ),
  svc("celagem", "Celagem", "barbearia", "Celagem para brilho e proteção.", 65000, 60),
  svc("tonalizante", "Tonalizante", "barbearia", "Tonalização e correção de cor.", 38500, 45),

  // Maquiagem / rosto
  svc("maquiagem-social", "Maquiagem Social", "rosto", "Maquiagem social com glow natural.", 75000, 60),
  svc(
    "maquiagem-festival",
    "Maquiagem Festival",
    "rosto",
    "Maquiagem para festa e réveillon.",
    80000,
    75,
  ),
  // Fora da temporada — ocultos do site/balcão; IDs preservados por fichas antigas.
  {
    ...svc("lash-lifting", "Lash Lifting", "rosto", "Curvatura e definição dos cílios.", 52000, 45),
    active: false,
  },
  {
    ...svc(
      "brow-lamination",
      "Brow Lamination",
      "rosto",
      "Alinhamento e fixação das sobrancelhas.",
      59000,
      45,
    ),
    active: false,
  },
  svc(
    "design-sobrancelha",
    "Design Sobrancelha",
    "rosto",
    "Design que valoriza o olhar.",
    35000,
    30,
  ),
  svc(
    "depilacao-rosto",
    "Depilação facial com linha (rosto)",
    "rosto",
    "Depilação facial com linha — rosto completo.",
    40000,
    30,
  ),
  svc(
    "depilacao-buco",
    "Depilação facial com linha (buço)",
    "rosto",
    "Depilação facial com linha — buço.",
    20000,
    15,
  ),
  svc(
    "depilacao-queixo",
    "Depilação facial com linha (queixo)",
    "rosto",
    "Depilação facial com linha — queixo.",
    15000,
    15,
  ),
  svc(
    "tintura-sobrancelhas",
    "Tintura de Sobrancelhas",
    "rosto",
    "Tintura para definição das sobrancelhas.",
    25000,
    20,
  ),

  // Unhas
  svc("mao-e-pe", "Mão e Pé", "unhas", "Cuidado completo mãos e pés.", 40000, 75),
  svc("mao", "Mão", "unhas", "Manicure com acabamento de verão.", 20000, 40),
  svc("pe", "Pé", "unhas", "Pedicure com acabamento de verão.", 22000, 45),
  svc(
    "esmaltacao-gel",
    "Esmaltação em Gel",
    "unhas",
    "Gel de longa duração com brilho de verão.",
    43000,
    50,
  ),
  svc("blindagem", "Blindagem 300", "unhas", "Blindagem para proteção e resistência.", 46000, 50),
  svc("remocao-gel", "Remoção em Gel", "unhas", "Remoção cuidadosa do gel.", 26000, 30),
  svc("conserto-unha", "Conserto de Unha", "unhas", "Reparo de unha quebrada ou danificada.", 10000, 30),
  svc(
    "remover-alongamento",
    "Remover Alongamento",
    "unhas",
    "Remoção do alongamento de unhas.",
    26000,
    30,
  ),
  svc(
    "remover-esmalte-gel",
    "Remover Esmalte em Gel",
    "unhas",
    "Remoção da esmaltação em gel.",
    16000,
    30,
  ),
];

export const SERVICE_CATEGORIES: {
  id: ServiceCategory;
  label: string;
  blurb: string;
  image: string;
}[] = [
  {
    id: "cabelo",
    label: "Feminino",
    blurb: "Cabelos impecáveis para celebrar — escova, babyliss, penteado, hidratação e corte.",
    image: "/images/svc-cabelo.jpg",
  },
  {
    id: "barbearia",
    label: "Masculino",
    blurb: "Corte masculino, barba e finalizações para a temporada.",
    image: "/images/svc-masculino.jpg",
  },
  {
    id: "rosto",
    label: "Maquiagem",
    blurb: "Da make social à produção de festival — sobrancelhas, cílios e depilação com linha.",
    image: "/images/svc-rosto.jpg",
  },
  {
    id: "unhas",
    label: "Unhas",
    blurb: "Unhas feitas, produção completa — manicure, pedicure, gel e blindagem.",
    image: "/images/svc-unhas.jpg",
  },
];

export function listActiveServices(): Service[] {
  return SERVICES.filter((service) => service.active);
}

/** Inclui serviços inativos — útil para nome em reservas/e-mails históricos. */
export function getServiceById(id: string): Service | undefined {
  return SERVICES.find((service) => service.id === id);
}

/** Só serviços ativos podem ser reservados no site / balcão. */
export function assertBookableServiceIds(
  serviceIds: string[],
): { ok: true } | { ok: false; error: string } {
  const activeIds = new Set(listActiveServices().map((service) => service.id));
  for (const id of serviceIds) {
    if (!activeIds.has(id)) {
      return { ok: false, error: "Um ou mais serviços não estão disponíveis para reserva." };
    }
  }
  return { ok: true };
}

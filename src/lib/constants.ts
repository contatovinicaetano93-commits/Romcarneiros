export const BRAND = {
  name: "Rom Carneiros",
  shortName: "ROM",
  domain: "romcarneiros.com.br",
  tagline: "Cuide da sua beleza onde o Réveillon acontece",
  whatsappE164: "5581999999999",
  whatsappDisplay: "(81) 99999-9999",
} as const;

export const OPERATION = {
  unitSlug: "carneiros",
  unitName: "Rom Carneiros",
  city: "Tamandaré — PE",
  venue: "Villa Mouton",
  address: "Estrada Praia dos Carneiros, Tamandaré (PE)",
  /** Primeiro dia de atendimento (Amanda). */
  startDate: "2026-12-26",
  /** Último dia de atendimento (02/01). */
  endDate: "2027-01-02",
  /** Dias sem atendimento dentro do intervalo (ex.: 01/01). */
  closedDates: ["2027-01-01"] as readonly string[],
  /**
   * Multiplicador de preço por data.
   * 26–30/12 e 02/01 = tabela base; 31/12 = +20%.
   */
  priceMultiplierByDate: {
    "2026-12-31": 1.2,
  } as Readonly<Record<string, number>>,
  openHour: 10,
  closeHour: 22,
  depositPercent: 30,
  lateToleranceMinutes: 10,
  /** Aviso sutil no fluxo de reserva. */
  lateToleranceNote: "Tolerância de 10 minutos de atraso no horário marcado.",
  cancelPolicy:
    "Há tolerância de 10 minutos de atraso. Depois disso, o horário é considerado não comparecimento e o sinal não é reembolsado. A mesma regra vale para cancelamentos. Em 31/12, os serviços têm acréscimo de 20%.",
} as const;

export const DEPOSIT_PERCENT = OPERATION.depositPercent;

export function isOperationOpenDate(date: string): boolean {
  if (date < OPERATION.startDate || date > OPERATION.endDate) return false;
  return !OPERATION.closedDates.includes(date);
}

/** Multiplicador da tabela Amanda: 31/12 = 1,2; demais dias abertos = 1. */
export function priceMultiplierForDate(date: string | undefined | null): number {
  if (!date) return 1;
  return OPERATION.priceMultiplierByDate[date] ?? 1;
}

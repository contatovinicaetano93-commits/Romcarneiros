import { listActiveServices, SERVICES } from "@/lib/catalog";
import { OPERATION, priceMultiplierForDate } from "@/lib/constants";
import { getServicePriceOverrides } from "@/lib/store";
import type { Service } from "@/lib/types";

export type PricedService = Service & { priceCents: number | null; durationMinutes: number | null };

/** Catálogo com overrides de preço/duração definidos pela Amanda no admin. */
export function listPricedServices(options?: { activeOnly?: boolean }): PricedService[] {
  const overrides = getServicePriceOverrides();
  const source = options?.activeOnly ? listActiveServices() : SERVICES;
  return source.map((service) => {
    const override = overrides[service.id];
    return {
      ...service,
      priceCents: override?.priceCents ?? service.priceCents,
      durationMinutes: override?.durationMinutes ?? service.durationMinutes,
    };
  });
}

export function getPricedService(id: string): PricedService | undefined {
  return listPricedServices().find((s) => s.id === id);
}

export function sumServicesTotalCents(
  serviceIds: string[],
  date?: string | null,
): number | null {
  const priced = listPricedServices({ activeOnly: true });
  let total = 0;
  let missing = false;

  for (const id of serviceIds) {
    const service = priced.find((s) => s.id === id);
    if (!service || service.priceCents == null) {
      missing = true;
      continue;
    }
    total += service.priceCents;
  }

  if (missing || serviceIds.length === 0) return null;
  const multiplier = priceMultiplierForDate(date);
  return Math.round(total * multiplier);
}

export function depositFromTotalCents(totalCents: number | null): number {
  if (totalCents == null || totalCents <= 0) return 0;
  return Math.round((totalCents * OPERATION.depositPercent) / 100);
}

/** Snapshot de preço efetivo por serviço (já com multiplicador da data) no momento da reserva. */
export function snapshotServicePricesCents(
  serviceIds: string[],
  date?: string | null,
): Record<string, number | null> {
  const priced = listPricedServices();
  const multiplier = priceMultiplierForDate(date);
  const snapshot: Record<string, number | null> = {};
  for (const id of serviceIds) {
    const service = priced.find((s) => s.id === id);
    snapshot[id] =
      service?.priceCents == null ? null : Math.round(service.priceCents * multiplier);
  }
  return snapshot;
}

export function formatPriceInput(cents: number | null): string {
  if (cents == null) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}

export function parsePriceBrlToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/R\$\s?/i, "").replace(/\s/g, "");
  if (!cleaned) return null;
  const normalized = cleaned.includes(",")
    ? cleaned.replace(/\./g, "").replace(",", ".")
    : cleaned;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

/**
 * Aceita "45", "45min", "1h", "1h30", "1:30" → minutos.
 * Vazio → null. Inválido → NaN (caller trata).
 */
export function parseDurationMinutes(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, "");
  if (!cleaned) return null;

  const hourMinute = /^(\d{1,2}):(\d{2})$/.exec(cleaned);
  if (hourMinute) {
    const hours = Number(hourMinute[1]);
    const minutes = Number(hourMinute[2]);
    if (!Number.isFinite(hours) || !Number.isFinite(minutes) || minutes >= 60) {
      return Number.NaN;
    }
    return hours * 60 + minutes;
  }

  const hourOnly = /^(\d+(?:[.,]\d+)?)\s*h(?:oras?)?$/.exec(cleaned);
  if (hourOnly) {
    const hours = Number(hourOnly[1].replace(",", "."));
    if (!Number.isFinite(hours) || hours < 0) return Number.NaN;
    return Math.round(hours * 60);
  }

  const hourPlusMin = /^(\d+)\s*h(?:oras?)?(\d{1,2})(?:m(?:in(?:utos?)?)?)?$/.exec(cleaned);
  if (hourPlusMin) {
    const hours = Number(hourPlusMin[1]);
    const minutes = Number(hourPlusMin[2]);
    if (!Number.isFinite(hours) || !Number.isFinite(minutes) || minutes >= 60) {
      return Number.NaN;
    }
    return hours * 60 + minutes;
  }

  const minutesOnly = /^(\d+(?:[.,]\d+)?)\s*(?:m(?:in(?:utos?)?)?)?$/.exec(cleaned);
  if (minutesOnly) {
    const minutes = Number(minutesOnly[1].replace(",", "."));
    if (!Number.isFinite(minutes) || minutes < 0) return Number.NaN;
    return Math.round(minutes);
  }

  return Number.NaN;
}

export { priceMultiplierForDate };

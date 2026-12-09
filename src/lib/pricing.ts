import { SERVICES } from "@/lib/catalog";
import { OPERATION } from "@/lib/constants";
import { getServicePriceOverrides } from "@/lib/store";
import type { Service } from "@/lib/types";

export type PricedService = Service & { priceCents: number | null; durationMinutes: number | null };

/** Catálogo com overrides de preço/duração definidos pela Amanda no admin. */
export function listPricedServices(): PricedService[] {
  const overrides = getServicePriceOverrides();
  return SERVICES.map((service) => {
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

export function sumServicesTotalCents(serviceIds: string[]): number | null {
  const priced = listPricedServices();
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
  return total;
}

export function depositFromTotalCents(totalCents: number | null): number {
  if (totalCents == null || totalCents <= 0) return 0;
  return Math.round((totalCents * OPERATION.depositPercent) / 100);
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

"use client";

import { AdminStickySubmit, AdminSubmitButton } from "@/components/admin/AdminStickySubmit";
import type { PricedService } from "@/lib/pricing";

export function ServiceCatalogForm({
  services,
  action,
}: {
  services: PricedService[];
  action: (formData: FormData) => void | Promise<void>;
}) {
  return (
    <form action={action} className="mt-6 space-y-3">
      <ul className="divide-y divide-ink/10 rounded-2xl border border-ink/10 bg-foam">
        {services.map((service) => (
          <li
            key={service.id}
            className="grid gap-3 px-4 py-3 text-sm sm:grid-cols-[1.4fr_1fr_1fr] sm:items-end"
          >
            <div>
              <p className="font-medium text-ink">{service.name}</p>
              <p className="capitalize text-ink/45">{service.category}</p>
            </div>
            <label className="block text-xs text-ink/55">
              Preço (R$)
              <input
                name={`price_${service.id}`}
                defaultValue={
                  service.priceCents == null
                    ? ""
                    : (service.priceCents / 100).toFixed(2).replace(".", ",")
                }
                placeholder="ex. 150,00"
                inputMode="decimal"
                autoComplete="off"
                className="mt-1 w-full rounded-lg border border-ink/10 bg-mist px-2 py-1.5 text-sm outline-none ring-olive focus:ring-2"
              />
            </label>
            <label className="block text-xs text-ink/55">
              Duração (minutos)
              <input
                name={`duration_${service.id}`}
                type="number"
                min={5}
                max={480}
                step={1}
                defaultValue={service.durationMinutes ?? ""}
                placeholder="ex. 45"
                inputMode="numeric"
                autoComplete="off"
                className="mt-1 w-full rounded-lg border border-ink/10 bg-mist px-2 py-1.5 text-sm outline-none ring-olive focus:ring-2"
              />
            </label>
          </li>
        ))}
      </ul>

      <AdminStickySubmit hint="A duração (em minutos) define quanto tempo cada serviço ocupa na agenda.">
        <AdminSubmitButton label="Salvar catálogo" pendingLabel="Salvando catálogo…" />
      </AdminStickySubmit>
    </form>
  );
}

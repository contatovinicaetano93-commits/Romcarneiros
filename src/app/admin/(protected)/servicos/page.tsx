import { saveServicePricesAction } from "@/app/admin/actions";
import { PageHeader } from "@/components/admin/PageHeader";
import { formatPriceInput, listPricedServices } from "@/lib/pricing";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ServicosAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; erro?: string }>;
}) {
  await ensureStoreReady();
  const params = await searchParams;
  const services = listPricedServices();

  return (
    <div>
      <PageHeader
        title="Serviços"
        description="Tabela base Amanda. No dia 31/12 o sistema aplica +20% automaticamente no total/sinal."
      />
      {params.ok ? (
        <p className="mt-4 rounded-xl border border-olive/30 bg-olive/10 px-3 py-2 text-sm text-ink">
          Preços salvos.
        </p>
      ) : null}
      {params.erro ? (
        <p className="mt-4 rounded-xl border border-terracotta/30 bg-terracotta/10 px-3 py-2 text-sm text-ink">
          {params.erro}
        </p>
      ) : null}
      <form action={saveServicePricesAction} className="mt-6 space-y-3">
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
                  defaultValue={formatPriceInput(service.priceCents)}
                  placeholder="ex. 150,00"
                  className="mt-1 w-full rounded-lg border border-ink/10 bg-mist px-2 py-1.5 text-sm outline-none ring-olive focus:ring-2"
                />
              </label>
              <label className="block text-xs text-ink/55">
                Duração (min)
                <input
                  name={`duration_${service.id}`}
                  defaultValue={service.durationMinutes ?? ""}
                  placeholder="ex. 45"
                  inputMode="numeric"
                  className="mt-1 w-full rounded-lg border border-ink/10 bg-mist px-2 py-1.5 text-sm outline-none ring-olive focus:ring-2"
                />
              </label>
            </li>
          ))}
        </ul>
        <button type="submit" className="cta-green rounded-full px-5 py-2.5 text-sm font-semibold">
          Salvar catálogo
        </button>
      </form>
    </div>
  );
}

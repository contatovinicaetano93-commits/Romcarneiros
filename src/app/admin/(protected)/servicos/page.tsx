import { saveServicePricesAction } from "@/app/admin/actions";
import { PageHeader } from "@/components/admin/PageHeader";
import { ServiceCatalogForm } from "@/components/admin/ServiceCatalogForm";
import { listPricedServices } from "@/lib/pricing";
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
        description="Tabela base Amanda. Preço + duração (minutos) por serviço. No dia 31/12 o sistema aplica +20% no total/sinal."
      />
      {params.ok ? (
        <p className="mt-4 rounded-xl border border-olive/30 bg-olive/10 px-3 py-2 text-sm text-ink">
          Catálogo salvo — preços e durações atualizados na agenda.
        </p>
      ) : null}
      {params.erro ? (
        <p className="mt-4 rounded-xl border border-terracotta/30 bg-terracotta/10 px-3 py-2 text-sm text-ink">
          {params.erro}
        </p>
      ) : null}
      <ServiceCatalogForm
        key={`catalog-${params.ok ?? "0"}-${params.erro ?? "0"}`}
        services={services}
        action={saveServicePricesAction}
      />
    </div>
  );
}

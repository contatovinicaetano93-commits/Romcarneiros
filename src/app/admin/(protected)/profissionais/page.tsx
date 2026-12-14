import { PageHeader } from "@/components/admin/PageHeader";
import { listActiveServices } from "@/lib/catalog";
import {
  PROFESSIONAL_ROLE_LABEL,
  PROFESSIONAL_ROLE_ORDER,
  listProfessionals,
} from "@/lib/professionals";

export const dynamic = "force-dynamic";

export default function ProfissionaisPage() {
  const professionals = listProfessionals();
  const servicesById = new Map(listActiveServices().map((service) => [service.id, service]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profissionais"
        description="Cada serviço vai direto para quem sabe fazê-lo. Clientes por ordem de chegada; entre profissionais livres, rodízio por carga e sorteio no empate — sem ficar sempre na mesma pessoa."
      />

      {PROFESSIONAL_ROLE_ORDER.map((role) => {
        const group = professionals.filter((pro) => pro.role === role);
        if (group.length === 0) return null;
        return (
          <section key={role} className="space-y-3">
            <h2 className="font-sans text-lg font-semibold text-ink">
              {PROFESSIONAL_ROLE_LABEL[role]}
            </h2>
            <ul className="space-y-3">
              {group.map((pro) => (
                <li
                  key={pro.id}
                  className="rounded-2xl border border-ink/10 bg-foam px-4 py-3 text-sm"
                >
                  <p className="font-medium text-ink">{pro.name}</p>
                  <p className="text-xs text-ink/50">{pro.roleLabel}</p>
                  {pro.notes ? (
                    <p className="mt-1 text-xs text-ink/55">{pro.notes}</p>
                  ) : null}
                  <p className="mt-2 text-[11px] uppercase tracking-wide text-ink/40">
                    Serviços no catálogo
                  </p>
                  <p className="mt-1 text-xs text-ink/65">
                    {pro.serviceIds
                      .map((id) => servicesById.get(id)?.name ?? id)
                      .join(" · ")}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

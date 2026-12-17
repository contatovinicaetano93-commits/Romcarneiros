import { PageHeader } from "@/components/admin/PageHeader";
import { ProfessionalAgendaCard } from "@/components/admin/ProfessionalAgendaCard";
import { listActiveServices } from "@/lib/catalog";
import {
  PROFESSIONAL_ROLE_LABEL,
  PROFESSIONAL_ROLE_ORDER,
  listProfessionals,
} from "@/lib/professionals";
import { listAgendaForProfessional } from "@/lib/professional-agenda";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ProfissionaisPage() {
  await ensureStoreReady();
  const professionals = listProfessionals();
  const activeServicesById = new Map(
    listActiveServices().map((service) => [service.id, service]),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profissionais"
        description="Toque em cada um para ver a agenda alocada. O painel individual (/pro) mostra só a agenda dele — sem caixa nem operação."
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
                <li key={pro.id}>
                  <ProfessionalAgendaCard
                    name={pro.name}
                    roleLabel={pro.roleLabel}
                    notes={pro.notes}
                    serviceNames={pro.serviceIds.flatMap((id) => {
                      const service = activeServicesById.get(id);
                      return service ? [service.name] : [];
                    })}
                    accessPin={pro.accessPin}
                    panelHref={`/pro/${pro.id}`}
                    agenda={listAgendaForProfessional(pro.id)}
                  />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

import { PageHeader } from "@/components/admin/PageHeader";
import { ProfessionalAgendaCard } from "@/components/admin/ProfessionalAgendaCard";
import { SERVICES } from "@/lib/catalog";
import {
  PROFESSIONAL_ROLE_LABEL,
  PROFESSIONAL_ROLE_ORDER,
  listProfessionals,
} from "@/lib/professionals";
import { listAgendaForProfessional } from "@/lib/professional-agenda";
import { expireUnpaidDeposits } from "@/lib/payments/expire-deposit";
import { ensureStoreReady } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ProfissionaisPage() {
  await ensureStoreReady();
  await expireUnpaidDeposits();
  const professionals = listProfessionals();
  const servicesById = new Map(SERVICES.map((service) => [service.id, service]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profissionais"
        description="Toque em cada um para ver a agenda alocada. O painel individual (/pro) mostra só a agenda dele — sem caixa nem operação."
      />

      <section className="rounded-2xl border border-olive/25 bg-olive/10 px-4 py-4">
        <h2 className="font-sans text-base font-semibold text-ink">Códigos de acesso (/pro)</h2>
        <p className="mt-1 text-sm text-ink/60">
          Link:{" "}
          <a
            href="/pro/login"
            className="font-medium text-sea underline-offset-2 hover:underline"
          >
            romcarneiros.com.br/pro/login
          </a>
          . Cada um escolhe o nome e digita o PIN.
        </p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {professionals.map((pro) => (
            <li
              key={pro.id}
              className="flex items-center justify-between gap-3 rounded-xl bg-foam/90 px-3 py-2 text-sm"
            >
              <span className="min-w-0 truncate font-medium text-ink">{pro.name}</span>
              <span className="shrink-0 font-mono text-base font-semibold tracking-wider text-olive-deep">
                {pro.accessPin}
              </span>
            </li>
          ))}
        </ul>
      </section>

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
                    serviceNames={pro.serviceIds.map(
                      (id) => servicesById.get(id)?.name ?? id,
                    )}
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

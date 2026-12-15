import {
  listProfessionals,
  PROFESSIONAL_ROLE_LABEL,
  PROFESSIONAL_ROLE_ORDER,
} from "@/lib/professionals";
import { SITE_COPY } from "@/lib/site-copy";

export function TeamRom() {
  const professionals = listProfessionals();

  return (
    <section id="equipe" className="bg-foam px-5 py-20 md:px-8 md:py-28">
      <div className="mx-auto max-w-6xl">
        <span className="accent-line mb-5" />
        <p className="text-sm font-medium uppercase tracking-[0.18em] text-olive">Equipe</p>
        <h2 className="mt-3 max-w-2xl font-sans text-3xl font-bold tracking-tight text-ink md:text-5xl">
          {SITE_COPY.team.title}
        </h2>
        <p className="landing-prose mt-4 max-w-2xl text-base leading-relaxed text-ink/90 md:text-lg">
          {SITE_COPY.team.subtitle}
        </p>

        <div className="mt-14 grid gap-12 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-10">
          {PROFESSIONAL_ROLE_ORDER.map((role) => {
            const members = professionals.filter((pro) => pro.role === role);
            if (members.length === 0) return null;

            return (
              <div key={role}>
                <h3 className="font-sans text-lg font-semibold tracking-tight text-ink">
                  {PROFESSIONAL_ROLE_LABEL[role]}
                </h3>
                <p className="mt-1 text-xs font-medium uppercase tracking-[0.14em] text-olive">
                  {members[0]?.roleLabel}
                </p>
                <ul className="mt-4 space-y-3">
                  {members.map((pro) => (
                    <li key={pro.id} className="border-t border-ink/10 pt-3">
                      <p className="font-medium text-ink">{pro.name}</p>
                      {pro.notes ? (
                        <p className="mt-1 text-sm leading-relaxed text-ink/70">{pro.notes}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

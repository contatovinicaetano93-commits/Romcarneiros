import Image from "next/image";
import {
  listProfessionals,
  PROFESSIONAL_ROLE_LABEL,
  PROFESSIONAL_ROLE_ORDER,
  professionalInstagramUrl,
} from "@/lib/professionals";
import { SITE_COPY } from "@/lib/site-copy";

export function TeamRom() {
  const professionals = listProfessionals();
  const withPhotos = professionals.filter((pro) => pro.imageSrc);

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

        {withPhotos.length > 0 ? (
          <ul className="mt-12 grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-4 md:grid-cols-4 lg:grid-cols-5 lg:gap-x-5">
            {withPhotos.map((pro) => {
              const ig = pro.instagram?.trim();
              return (
                <li key={pro.id} className="min-w-0">
                  <figure>
                    <div className="relative aspect-[4/5] overflow-hidden bg-greige">
                      <Image
                        src={pro.imageSrc!}
                        alt={`${pro.name} — ${pro.roleLabel}`}
                        fill
                        className="object-cover object-[center_20%]"
                        sizes="(max-width: 640px) 45vw, (max-width: 1024px) 22vw, 160px"
                      />
                    </div>
                    <figcaption className="mt-3">
                      <p className="font-sans text-sm font-semibold tracking-tight text-ink">
                        {pro.name}
                      </p>
                      <p className="mt-0.5 text-xs text-ink/55">{pro.roleLabel}</p>
                      {ig ? (
                        <a
                          href={professionalInstagramUrl(ig)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 inline-block text-xs font-medium text-olive transition hover:text-ink"
                        >
                          @{ig}
                        </a>
                      ) : null}
                    </figcaption>
                  </figure>
                </li>
              );
            })}
          </ul>
        ) : null}

        <div className="mt-16 grid gap-12 border-t border-ink/10 pt-14 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-10">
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
                  {members.map((pro) => {
                    const ig = pro.instagram?.trim();
                    return (
                      <li key={pro.id} className="border-t border-ink/10 pt-3">
                        <p className="font-medium text-ink">{pro.name}</p>
                        {pro.notes ? (
                          <p className="mt-1 text-sm leading-relaxed text-ink/70">{pro.notes}</p>
                        ) : null}
                        {ig ? (
                          <a
                            href={professionalInstagramUrl(ig)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1.5 inline-block text-sm font-medium text-olive transition hover:text-ink"
                          >
                            @{ig}
                          </a>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

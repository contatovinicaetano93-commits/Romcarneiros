import Image from "next/image";
import { listProfessionals, professionalInstagramUrl } from "@/lib/professionals";
import { SITE_COPY } from "@/lib/site-copy";

export function TeamRom() {
  const professionals = listProfessionals().filter((pro) => pro.imageSrc);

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

        <ul className="mt-12 grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-4 md:grid-cols-4 lg:grid-cols-5 lg:gap-x-5">
          {professionals.map((pro) => {
            const ig = pro.instagram?.trim();
            const specialty = pro.notes?.trim() || pro.roleLabel;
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
                    <p className="mt-1 text-xs leading-snug text-ink/65">{specialty}</p>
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
      </div>
    </section>
  );
}

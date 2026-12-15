import Image from "next/image";
import { HENRIQUE_IMAGE, LOGO_SRC, ROMEU_IMAGE } from "@/lib/images";
import { SITE_COPY } from "@/lib/site-copy";

const FOUNDERS = [
  {
    src: ROMEU_IMAGE,
    name: "Romeu Felipe",
    role: "Hairstylist e educador · co-fundador",
    objectPosition: "object-[center_18%]",
  },
  {
    src: HENRIQUE_IMAGE,
    name: "Henrique Rocha",
    role: "Empresário · co-fundador",
    objectPosition: "object-[center_12%]",
  },
] as const;

export function AboutRom() {
  return (
    <section id="rom" className="paper-surface relative overflow-hidden px-5 py-20 md:px-8 md:py-28">
      <div className="watercolor-splash-soft pointer-events-none absolute -right-20 top-10 h-72 w-72 opacity-50" />
      <div className="relative mx-auto grid max-w-6xl items-start gap-12 md:grid-cols-2 md:gap-16">
        <div className="relative">
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {FOUNDERS.map((founder) => (
              <figure key={founder.name} className="min-w-0">
                <div className="rom-blob-mask relative aspect-[4/5] overflow-hidden bg-greige">
                  <Image
                    src={founder.src}
                    alt={`${founder.name} — ${founder.role}`}
                    fill
                    className={`object-cover ${founder.objectPosition}`}
                    sizes="(max-width: 768px) 45vw, 20vw"
                    priority={false}
                  />
                </div>
                <figcaption className="mt-3 px-1">
                  <p className="font-sans text-sm font-semibold tracking-tight text-ink">
                    {founder.name}
                  </p>
                  <p className="mt-0.5 text-xs leading-snug text-ink/60">{founder.role}</p>
                </figcaption>
              </figure>
            ))}
          </div>
          <div className="absolute -bottom-3 right-0 sm:-bottom-4 sm:-right-2 md:-right-4">
            <Image
              src={LOGO_SRC}
              alt="ROM. CARNEIROS"
              width={96}
              height={36}
              className="logo-mark h-auto w-14 md:w-20"
            />
          </div>
        </div>
        <div>
          <span className="accent-line mb-5" />
          <p className="text-sm font-medium uppercase tracking-[0.18em] text-olive">
            Assinatura ROM
          </p>
          <h2 className="mt-3 font-sans text-3xl font-bold tracking-tight text-ink md:text-4xl">
            {SITE_COPY.about.title}
          </h2>
          <div className="landing-prose mt-5 space-y-4 text-base leading-relaxed text-ink/90 md:text-lg">
            {SITE_COPY.about.lead.map((paragraph) => (
              <p key={paragraph.slice(0, 40)}>{paragraph}</p>
            ))}
          </div>

          <h3 className="mt-10 font-sans text-lg font-semibold text-ink">
            {SITE_COPY.about.romTitle}
          </h3>
          <p className="landing-prose mt-3 text-sm leading-relaxed text-ink/85 md:text-base">
            {SITE_COPY.about.romBody}
          </p>

          <h3 className="mt-8 font-sans text-lg font-semibold text-ink">
            {SITE_COPY.about.wellaTitle}
          </h3>
          <p className="landing-prose mt-3 text-sm leading-relaxed text-ink/85 md:text-base">
            {SITE_COPY.about.wellaBody}
          </p>
        </div>
      </div>
    </section>
  );
}

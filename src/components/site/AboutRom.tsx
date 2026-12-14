import Image from "next/image";
import { LOGO_SRC, ROMEU_IMAGE } from "@/lib/images";
import { SITE_COPY } from "@/lib/site-copy";

export function AboutRom() {
  return (
    <section id="rom" className="paper-surface relative overflow-hidden px-5 py-20 md:px-8 md:py-28">
      <div className="watercolor-splash-soft pointer-events-none absolute -right-20 top-10 h-72 w-72 opacity-50" />
      <div className="relative mx-auto grid max-w-6xl items-start gap-12 md:grid-cols-2 md:gap-16">
        <div className="relative">
          <div className="rom-blob-mask relative aspect-[4/5] overflow-hidden bg-greige">
            <Image
              src={ROMEU_IMAGE}
              alt="Romeu Felipe — assinatura ROM Concept"
              fill
              className="object-cover object-[center_18%]"
              sizes="(max-width: 768px) 100vw, 40vw"
              priority={false}
            />
          </div>
          <div className="absolute -bottom-4 -right-2 md:-right-4">
            <Image
              src={LOGO_SRC}
              alt="ROM. CARNEIROS"
              width={96}
              height={36}
              className="logo-mark h-auto w-16 md:w-20"
            />
          </div>
        </div>
        <div>
          <span className="accent-line mb-5" />
          <p className="text-sm font-medium uppercase tracking-[0.18em] text-olive">
            Assinatura ROM Concept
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

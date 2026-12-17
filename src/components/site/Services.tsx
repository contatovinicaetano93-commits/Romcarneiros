import Image from "next/image";
import Link from "next/link";
import { listActiveServices, SERVICE_CATEGORIES } from "@/lib/catalog";
import { formatBRL } from "@/lib/format";
import type { ServiceCategory } from "@/lib/types";
import { SITE_COPY } from "@/lib/site-copy";

export function Services() {
  const services = listActiveServices();

  return (
    <section id="servicos" className="bg-greige px-5 py-20 md:px-8 md:py-28">
      <div className="mx-auto max-w-6xl">
        <span className="accent-line mb-5" />
        <p className="text-sm font-medium uppercase tracking-[0.18em] text-olive">Serviços</p>
        <h2 className="mt-3 max-w-2xl font-sans text-3xl font-bold tracking-tight text-ink md:text-5xl">
          {SITE_COPY.services.title}
        </h2>
        <p className="landing-prose mt-4 max-w-2xl text-base leading-relaxed text-ink/90 md:text-lg">
          {SITE_COPY.services.subtitle}
        </p>

        <div className="mt-14 grid gap-12 sm:grid-cols-2 sm:gap-x-10 sm:gap-y-14">
          {SERVICE_CATEGORIES.map((category) => {
            const items = services.filter((s) => s.category === category.id);
            const card = SITE_COPY.services.cards[category.id as ServiceCategory];
            return (
              <article key={category.id} className="group">
                <div className="rom-blob-mask relative mx-auto aspect-[4/5] w-full max-w-[320px] overflow-hidden bg-beige">
                  <Image
                    src={category.image}
                    alt={`Serviço ${category.label}`}
                    fill
                    className="object-cover transition duration-700 group-hover:scale-[1.03]"
                    sizes="(max-width: 640px) 320px, 40vw"
                  />
                </div>
                <h3 className="mt-6 font-sans text-2xl font-bold tracking-tight text-ink">
                  {category.label}
                </h3>
                <p className="mt-2 text-sm font-medium text-olive">{card.call}</p>
                <p className="landing-prose mt-2 text-sm text-ink/85">{category.blurb}</p>
                <ul className="mt-4 space-y-2 text-sm text-ink/90">
                  {items.map((service) => (
                    <li
                      key={service.id}
                      className="service-dot relative flex items-baseline justify-between gap-3 pl-4"
                    >
                      <span>
                        {service.name}
                        {service.durationMinutes != null && service.durationMinutes > 0 ? (
                          <span className="ml-1.5 text-xs text-ink/45">
                            {service.durationMinutes} min
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 tabular-nums text-ink/70">
                        {formatBRL(service.priceCents)}
                      </span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>

        <p className="mt-10 text-sm font-medium text-ink/80">{SITE_COPY.services.newYearNote}</p>

        <div className="mt-8">
          <Link
            href="/reservar"
            className="cta-green inline-flex items-center gap-3 rounded-full px-5 py-3 text-sm font-semibold transition"
          >
            Ver horários e reservar
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-foam text-base font-bold text-olive">
              +
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}

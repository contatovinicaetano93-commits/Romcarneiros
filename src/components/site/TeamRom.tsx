"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import {
  listProfessionals,
  professionalInstagramUrl,
  type ProfessionalRole,
} from "@/lib/professionals";
import { SITE_COPY } from "@/lib/site-copy";

type TeamFilter = "all" | ProfessionalRole;

const FILTERS: { id: TeamFilter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "hairstylist", label: "Cabelo" },
  { id: "make_up", label: "Make" },
  { id: "nail_designer", label: "Unhas" },
];

export function TeamRom() {
  const professionals = useMemo(
    () => listProfessionals().filter((pro) => pro.imageSrc),
    [],
  );
  const [filter, setFilter] = useState<TeamFilter>("all");

  const visible = useMemo(() => {
    if (filter === "all") return professionals;
    return professionals.filter((pro) => pro.role === filter);
  }, [filter, professionals]);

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

        <div
          className="mt-8 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="Filtrar equipe"
        >
          {FILTERS.map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(item.id)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-olive text-foam"
                    : "border border-ink/15 bg-transparent text-ink/70 hover:border-ink/30 hover:text-ink"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <ul className="mt-10 grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-4 md:grid-cols-4 lg:grid-cols-5 lg:gap-x-5">
          {visible.map((pro) => {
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

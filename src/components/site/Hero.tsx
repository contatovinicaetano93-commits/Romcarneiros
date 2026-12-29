"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { HERO_SLIDES } from "@/lib/images";
import { SITE_COPY } from "@/lib/site-copy";

const INTERVAL_MS = 2000;

export function Hero() {
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState<number[]>([0, 1]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setIndex((current) => (current + 1) % HERO_SLIDES.length);
    }, INTERVAL_MS);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const previous = (index - 1 + HERO_SLIDES.length) % HERO_SLIDES.length;
    const next = (index + 1) % HERO_SLIDES.length;
    setLoaded((current) => {
      const merged = new Set(current);
      merged.add(index);
      merged.add(previous);
      merged.add(next);
      merged.add(0);
      return [...merged];
    });
  }, [index]);

  return (
    <section id="inicio" className="relative min-h-[100svh] overflow-hidden bg-olive-deep">
      {HERO_SLIDES.map((slide, i) => {
        const next = (index + 1) % HERO_SLIDES.length;
        const previous = (index - 1 + HERO_SLIDES.length) % HERO_SLIDES.length;
        const shouldLoad =
          loaded.includes(i) || i === index || i === next || i === previous || i === 0;
        return (
          <div
            key={slide.src}
            className={`hero-slide ${i === index ? "is-active" : ""}`}
            style={shouldLoad ? { backgroundImage: `url(${slide.src})` } : undefined}
            role="img"
            aria-label={slide.alt}
            aria-hidden={i !== index}
          />
        );
      })}

      <div className="hero-scrim pointer-events-none absolute inset-0" aria-hidden />

      <div className="relative z-10 mx-auto flex min-h-[100svh] max-w-6xl items-center px-5 pb-32 pt-28 md:px-8 md:pb-40">
        <div className="max-w-xl">
          <p className="hero-copy animate-rise text-[11px] font-semibold uppercase tracking-[0.16em] md:text-xs">
            {SITE_COPY.seasonBadge}
          </p>
          <h1 className="hero-copy animate-rise-delay mt-4 max-w-xl font-sans text-3xl font-bold leading-tight tracking-tight md:text-5xl">
            {SITE_COPY.hero.title}
          </h1>
          <p className="hero-copy animate-rise-delay mt-4 max-w-md text-base font-medium leading-relaxed md:text-lg">
            {SITE_COPY.hero.support}
          </p>
          <p className="hero-copy animate-rise-delay mt-3 max-w-md text-sm font-medium leading-relaxed">
            {SITE_COPY.hero.placeLine}
          </p>
          <div className="animate-rise-delay-2 mt-8">
            <Link
              href="/reservar"
              className="cta-green inline-flex items-center gap-3 rounded-full px-5 py-3 text-sm font-semibold shadow-lg shadow-ink/40 transition"
            >
              {SITE_COPY.hero.cta}
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-foam text-base font-bold text-olive">
                +
              </span>
            </Link>
          </div>
          <div className="animate-rise-delay-2 mt-8 flex gap-2">
            {HERO_SLIDES.map((slide, i) => (
              <button
                key={slide.src}
                type="button"
                aria-label={`Ir para imagem ${i + 1}`}
                aria-current={i === index ? "true" : undefined}
                onClick={() => setIndex(i)}
                className={`h-1.5 rounded-full transition-all ${
                  i === index ? "w-8 bg-olive" : "w-1.5 bg-beige/55"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="hero-watercolor z-10" aria-hidden />
    </section>
  );
}

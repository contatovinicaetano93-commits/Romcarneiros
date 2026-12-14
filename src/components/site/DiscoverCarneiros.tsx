import { SITE_COPY } from "@/lib/site-copy";

export function DiscoverCarneiros() {
  return (
    <section id="descobrir" className="bg-beige">
      <div className="mx-auto flex max-w-6xl justify-center px-5 py-16 md:px-10 md:py-24 lg:px-14">
        <div className="flex w-full max-w-2xl flex-col justify-center">
          <span className="accent-line mb-5" />
          <p className="text-sm font-medium uppercase tracking-[0.18em] text-olive">Destino</p>
          <h2 className="mt-3 font-sans text-3xl font-bold tracking-tight text-ink md:text-4xl lg:text-[2.75rem] lg:leading-tight">
            {SITE_COPY.discover.title}
          </h2>
          <div className="landing-prose mt-6 space-y-4 text-base leading-relaxed text-ink md:text-lg">
            {SITE_COPY.discover.paragraphs.map((paragraph) => (
              <p key={paragraph.slice(0, 48)}>{paragraph}</p>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

import Link from "next/link";

/**
 * CTA fixo só no mobile — fora do hero, sem poluir a navegação desktop.
 */
export function MobileReserveBar() {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 p-3 md:hidden">
      <div className="pointer-events-auto mx-auto max-w-lg rounded-2xl border border-ink/10 bg-foam/95 p-2 shadow-[0_-8px_30px_rgba(44,46,40,0.12)] backdrop-blur">
        <Link
          href="/reservar"
          className="cta-green flex w-full items-center justify-center rounded-full px-5 py-3 text-sm font-semibold transition"
        >
          Reservar horário
        </Link>
      </div>
    </div>
  );
}

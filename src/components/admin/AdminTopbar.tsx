import Link from "next/link";
import { signOutAdmin } from "@/app/admin/actions";
import { AdminMobileNav } from "@/components/admin/AdminMobileNav";
import { getBrand } from "@/lib/brand";
import { OPERATION } from "@/lib/constants";
import { formatDate } from "@/lib/format";

export function AdminTopbar() {
  const brand = getBrand();

  return (
    <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 bg-foam px-4 py-3 md:px-10">
      <div className="flex min-w-0 items-center gap-3">
        <AdminMobileNav />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">{OPERATION.unitName}</p>
          <p className="text-xs text-ink/50">
            {OPERATION.city} · {formatDate(OPERATION.startDate)} – {formatDate(OPERATION.endDate)} ·{" "}
            {OPERATION.openHour}h–{OPERATION.closeHour}h
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Link
          href="/admin/clientes#entrada-balcao"
          className="rounded-full bg-sea px-3 py-1.5 text-xs font-semibold text-foam hover:bg-lagoon"
        >
          Nova reserva
        </Link>
        <a
          href={`https://wa.me/${brand.whatsappE164}`}
          className="hidden rounded-full border border-ink/15 px-3 py-1.5 text-xs font-medium text-ink/70 hover:border-ink/40 sm:inline"
          target="_blank"
          rel="noreferrer"
        >
          WhatsApp
        </a>
        <form action={signOutAdmin}>
          <button
            type="submit"
            className="rounded-full border border-ink/15 px-3 py-1.5 text-xs font-medium text-ink/70 hover:border-ink/40"
          >
            Sair
          </button>
        </form>
      </div>
    </div>
  );
}

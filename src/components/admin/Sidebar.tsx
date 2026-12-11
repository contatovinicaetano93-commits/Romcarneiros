import { AdminNavLinks } from "@/components/admin/AdminNavLinks";
import { BRAND } from "@/lib/constants";

export function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] border-r border-ink/10 bg-foam px-5 py-6 md:block">
      <p className="font-sans text-lg font-semibold lowercase tracking-[0.04em] text-ink">
        {BRAND.shortName.toLowerCase()}
        <span className="text-olive">.</span>
      </p>
      <p className="mt-1 text-xs uppercase tracking-[0.16em] text-ink/40">Operação</p>
      <div className="mt-8">
        <AdminNavLinks />
      </div>
    </aside>
  );
}

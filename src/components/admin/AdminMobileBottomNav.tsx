"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ADMIN_NAV, adminNavHref } from "@/lib/admin-view";

function isActivePath(pathname: string, href: string) {
  if (href === "/admin") {
    return pathname === "/admin";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminMobileBottomNav() {
  const pathname = usePathname();
  const day = useSearchParams().get("dia");

  if (pathname === "/admin/login") {
    return null;
  }

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/10 bg-foam/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur md:hidden"
      aria-label="Menu do painel"
    >
      <div className="flex gap-1 overflow-x-auto pb-1">
        {ADMIN_NAV.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={adminNavHref(item.href, day)}
              aria-current={active ? "page" : undefined}
              className={`shrink-0 rounded-full px-3 py-2 text-xs font-medium transition ${
                active
                  ? "bg-sea text-foam"
                  : "border border-ink/10 text-ink/70 hover:border-ink/30 hover:text-ink"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

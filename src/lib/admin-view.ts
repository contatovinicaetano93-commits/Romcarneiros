export type AdminNavItem = {
  href: string;
  label: string;
};

export const ADMIN_NAV: AdminNavItem[] = [
  { href: "/admin", label: "Visão geral" },
  { href: "/admin/agenda", label: "Agenda" },
  { href: "/admin/reservas", label: "Reservas" },
  { href: "/admin/clientes", label: "Clientes" },
  { href: "/admin/servicos", label: "Serviços" },
  { href: "/admin/profissionais", label: "Profissionais" },
  { href: "/admin/caixa", label: "Caixa" },
  { href: "/admin/insights", label: "Insights" },
];

/** Mantém o dia escolhido ao trocar entre Visão geral e Agenda. */
export function adminNavHref(href: string, day: string | null): string {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return href;
  if (href === "/admin" || href === "/admin/agenda") return `${href}?dia=${day}`;
  return href;
}

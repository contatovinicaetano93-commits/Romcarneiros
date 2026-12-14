"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

/**
 * Barra sticky acima do menu inferior mobile — evita o mesmo problema
 * do "Salvar catálogo" (botão atrás da bottom nav).
 */
export function AdminStickySubmit({
  children,
  hint,
}: {
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="sticky bottom-[4.75rem] z-30 -mx-4 mt-4 border-t border-ink/10 bg-foam/95 px-4 py-3 backdrop-blur md:static md:mx-0 md:mt-4 md:border-0 md:bg-transparent md:px-0 md:py-0 md:backdrop-blur-none">
      {hint ? <p className="mb-2 text-xs text-ink/45 md:mb-3">{hint}</p> : null}
      {children}
    </div>
  );
}

export function AdminSubmitButton({
  label,
  pendingLabel = "Salvando…",
  className = "cta-green w-full rounded-full px-5 py-3 text-sm font-semibold disabled:cursor-wait disabled:opacity-70 sm:w-auto",
  disabled,
}: {
  label: string;
  pendingLabel?: string;
  className?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={disabled || pending} className={className}>
      {pending ? pendingLabel : label}
    </button>
  );
}

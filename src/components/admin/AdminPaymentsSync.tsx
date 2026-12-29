"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * A tela abre com o banco atual. Em seguida consulta o Itaú e atualiza
 * só se algum sinal tiver sido confirmado ou expirado.
 */
export function AdminPaymentsSync() {
  const router = useRouter();
  const pathname = usePathname();
  const dia = useSearchParams().get("dia");
  const [label, setLabel] = useState<string | null>("Conferindo pagamentos…");

  useEffect(() => {
    let cancelled = false;

    async function sync() {
      try {
        const response = await fetch("/api/admin/sync-payments", {
          method: "POST",
          cache: "no-store",
        });
        if (!response.ok) {
          if (!cancelled) setLabel(null);
          return;
        }
        const data = (await response.json()) as { changed?: boolean };
        if (cancelled) return;
        if (data.changed) {
          router.refresh();
        }
        setLabel(null);
      } catch {
        if (!cancelled) setLabel(null);
      }
    }

    void sync();
    return () => {
      cancelled = true;
    };
  }, [router, pathname, dia]);

  if (!label) return null;

  return (
    <p
      className="mb-4 rounded-xl border border-ink/10 bg-foam px-4 py-2 text-sm text-ink/65"
      role="status"
    >
      {label}
    </p>
  );
}

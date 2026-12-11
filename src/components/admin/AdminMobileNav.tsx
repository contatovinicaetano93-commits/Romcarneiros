"use client";

import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { AdminNavLinks } from "@/components/admin/AdminNavLinks";
import { BRAND } from "@/lib/constants";

export function AdminMobileNav() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const titleId = useId();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const drawer =
    open && mounted
      ? createPortal(
          <div className="fixed inset-0 z-[100] md:hidden">
            <button
              type="button"
              className="absolute inset-0 bg-ink/45"
              aria-label="Fechar menu"
              onClick={() => setOpen(false)}
            />
            <div
              id={titleId}
              role="dialog"
              aria-modal="true"
              aria-labelledby={`${titleId}-label`}
              className="absolute inset-y-0 left-0 flex w-[min(100%,20rem)] flex-col bg-foam shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-ink/10 px-5 py-4">
                <div>
                  <p
                    id={`${titleId}-label`}
                    className="font-sans text-lg font-semibold lowercase tracking-[0.04em] text-ink"
                  >
                    {BRAND.shortName.toLowerCase()}
                    <span className="text-olive">.</span>
                  </p>
                  <p className="mt-1 text-xs uppercase tracking-[0.16em] text-ink/40">
                    Operação
                  </p>
                </div>
                <button
                  type="button"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-ink/15 text-lg leading-none text-ink hover:border-ink/40"
                  aria-label="Fechar menu"
                  onClick={() => setOpen(false)}
                >
                  ×
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-3 py-4">
                <AdminNavLinks onNavigate={() => setOpen(false)} />
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className="md:hidden">
      <button
        type="button"
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink/15 text-ink hover:border-ink/40"
        aria-expanded={open}
        aria-controls={open ? titleId : undefined}
        aria-label={open ? "Fechar menu" : "Abrir menu"}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? (
          <span aria-hidden className="text-lg leading-none">
            ×
          </span>
        ) : (
          <span aria-hidden className="flex flex-col gap-1.5">
            <span className="block h-0.5 w-4 rounded-full bg-ink" />
            <span className="block h-0.5 w-4 rounded-full bg-ink" />
            <span className="block h-0.5 w-4 rounded-full bg-ink" />
          </span>
        )}
      </button>
      {drawer}
    </div>
  );
}

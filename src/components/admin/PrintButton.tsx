"use client";

import { useEffect } from "react";

type PrintButtonProps = {
  label?: string;
  className?: string;
  /** Dispara a caixa de impressão uma vez ao abrir a página. */
  autoPrint?: boolean;
};

export function PrintButton({
  label = "Imprimir",
  className = "cta-green rounded-full px-5 py-2.5 text-sm font-semibold",
  autoPrint = false,
}: PrintButtonProps) {
  useEffect(() => {
    if (!autoPrint) return;
    const timer = window.setTimeout(() => window.print(), 450);
    return () => window.clearTimeout(timer);
  }, [autoPrint]);

  return (
    <button type="button" onClick={() => window.print()} className={className}>
      {label}
    </button>
  );
}

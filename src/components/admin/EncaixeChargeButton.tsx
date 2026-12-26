"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { EncaixeChargePanel } from "@/components/admin/EncaixeChargePanel";
import type { EncaixeChargeView } from "@/lib/encaixe-types";

export function EncaixeChargeButton({ reservationId }: { reservationId: string }) {
  const router = useRouter();
  const [view, setView] = useState<EncaixeChargeView | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    setError(null);
    try {
      const response = await fetch(
        `/api/admin/encaixe?reservationId=${encodeURIComponent(reservationId)}`,
        { cache: "no-store" },
      );
      const json = (await response.json().catch(() => null)) as
        | (EncaixeChargeView & { error?: string })
        | null;
      if (!response.ok || !json || json.error) {
        setError(json?.error || "Não foi possível abrir a cobrança.");
        return;
      }
      setView(json);
    } catch {
      setError("Falha de conexão. Tente de novo.");
    }
  }

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={() => void open()}
        className="w-full rounded-full bg-olive px-3 py-2 text-xs font-semibold text-foam"
      >
        Cobrar sinal
      </button>
      {error ? <p className="text-xs text-coral">{error}</p> : null}
      {view ? (
        <EncaixeChargePanel
          view={view}
          onClose={() => {
            setView(null);
            router.refresh();
          }}
          onPaid={(paid) => {
            setView(paid);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

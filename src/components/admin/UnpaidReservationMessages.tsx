"use client";

import { useState } from "react";

type UnpaidReservationMessagesProps = {
  text: string;
  count: number;
};

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  }
}

export function UnpaidReservationMessages({ text, count }: UnpaidReservationMessagesProps) {
  const [copied, setCopied] = useState(false);

  if (count === 0) return null;

  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-sans text-base font-semibold text-ink">Ainda não confirmaram o pagamento</h2>
          <p className="mt-1 text-sm text-ink/60">
            Uma linha por ficha, com data, horário, nome e profissional.
          </p>
        </div>
        <button
          type="button"
          className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-foam"
          onClick={() => {
            void copyText(text).then((ok) => {
              setCopied(ok);
              if (ok) window.setTimeout(() => setCopied(false), 2000);
            });
          }}
        >
          {copied ? "Copiado" : "Copiar mensagens"}
        </button>
      </div>
      <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-6 text-ink">{text}</pre>
    </section>
  );
}

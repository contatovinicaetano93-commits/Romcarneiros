"use client";

import { useFormStatus } from "react-dom";

export function ProLoginSubmit() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="cta-green w-full rounded-full px-5 py-3 text-sm font-semibold disabled:opacity-70"
    >
      {pending ? "Entrando…" : "Entrar na agenda"}
    </button>
  );
}

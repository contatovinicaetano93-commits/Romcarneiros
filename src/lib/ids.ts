import { randomBytes } from "node:crypto";

function suffix(): string {
  return randomBytes(3).toString("hex");
}

/** Id único. O txid PIX aceita no máximo 35 caracteres alfanuméricos. */
export function newReservationId(kind?: "balcao" | "usd" | "encaixe"): string {
  const base = `res_${Date.now()}${suffix()}`;
  return kind ? `${base}_${kind}` : base;
}

export function newLedgerId(kind?: "rest"): string {
  const base = `led_${Date.now()}${suffix()}`;
  return kind ? `${base}_${kind}` : base;
}

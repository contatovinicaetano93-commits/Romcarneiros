import type { Reservation } from "@/lib/types";

/** Pré-reserva do site: a cliente tem este prazo para pagar o PIX. */
export const SITE_PIX_EXPIRATION_SECONDS = 15 * 60;

/**
 * Folga depois da validade do PIX antes de liberar o horário.
 * O webhook do Itaú não chega e o cron roda a cada 2 minutos.
 */
export const PAYMENT_CONFIRMATION_GRACE_MS = 15 * 60 * 1000;

/** Cobranças emitidas antes da pré-reserva curta. */
export const LEGACY_PIX_EXPIRATION_SECONDS = 3600;

/** Hold antigo do sinal pendente (2h). Continua valendo para fichas sem prazo gravado. */
export const LEGACY_PENDING_DEPOSIT_HOLD_MS = 2 * 60 * 60 * 1000;

/** Encaixe com PIX no WhatsApp: a cliente não está na tela, então o prazo antigo permanece. */
export const STAFF_PIX_EXPIRATION_SECONDS = LEGACY_PIX_EXPIRATION_SECONDS;

export function pixExpirationSecondsForNewSiteCharge(): number {
  const fromEnv = Number(process.env.ITAU_PIX_EXPIRACAO_SEGUNDOS || "");
  if (Number.isFinite(fromEnv) && fromEnv > 0) return Math.round(fromEnv);
  return SITE_PIX_EXPIRATION_SECONDS;
}

export function reservationPixExpirationSeconds(reservation: Reservation): number {
  if (reservation.pixExpirationSeconds != null && reservation.pixExpirationSeconds > 0) {
    return reservation.pixExpirationSeconds;
  }
  return LEGACY_PIX_EXPIRATION_SECONDS;
}

export function reservationUsesShortHold(reservation: Reservation): boolean {
  // 3600s é o prazo antigo. Encaixe no WhatsApp grava esse valor e continua com hold de 2h.
  return (
    reservation.pixExpirationSeconds != null &&
    reservation.pixExpirationSeconds > 0 &&
    reservation.pixExpirationSeconds < LEGACY_PIX_EXPIRATION_SECONDS
  );
}

/** Quanto tempo o sinal pendente segura a cadeira. */
export function pendingDepositHoldMs(reservation: Reservation): number {
  if (!reservationUsesShortHold(reservation)) return LEGACY_PENDING_DEPOSIT_HOLD_MS;
  return reservationPixExpirationSeconds(reservation) * 1000 + PAYMENT_CONFIRMATION_GRACE_MS;
}

export function pixExpiresAtMs(reservation: Reservation): number | null {
  const created = Date.parse(reservation.createdAt);
  if (!Number.isFinite(created)) return null;
  return created + reservationPixExpirationSeconds(reservation) * 1000;
}

export function holdExpiresAtMs(reservation: Reservation): number | null {
  const created = Date.parse(reservation.createdAt);
  if (!Number.isFinite(created)) return null;
  return created + pendingDepositHoldMs(reservation);
}

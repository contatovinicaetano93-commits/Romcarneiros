import { phoneKey } from "@/lib/customer-identity";
import {
  isStaffHold,
  reservationMatchesBookingToken,
} from "@/lib/booking-token";
import {
  expandReservationServiceWindows,
  intervalsOverlap,
  parseTimeToMinutes,
  reservationHoldsSlot,
} from "@/lib/scheduling";
import { findLedgerByExternalReference } from "@/lib/store";
import type { Reservation } from "@/lib/types";

export const REPLACED_BY_CUSTOMER_NOTE = "Substituída pela cliente";

export function reservationWasReplacedByCustomer(reservation: Reservation): boolean {
  return Boolean(reservation.notes?.includes(REPLACED_BY_CUSTOMER_NOTE));
}

function depositLedger(reservation: Reservation) {
  return reservation.depositExternalReference
    ? findLedgerByExternalReference(reservation.depositExternalReference)
    : undefined;
}

/** Pré-reserva do site ainda sem pagamento, presa a este navegador. */
export function isOwnUnpaidSiteHold(
  reservation: Reservation,
  token: string | null,
  nowMs = Date.now(),
): boolean {
  if (!reservationMatchesBookingToken(reservation, token)) return false;
  if (isStaffHold(reservation)) return false;
  if (reservation.status !== "pending_deposit") return false;
  if (!reservationHoldsSlot(reservation, nowMs)) return false;
  const ledger = depositLedger(reservation);
  if (!ledger || ledger.channel !== "pix_conta") return false;
  if (ledger.status === "paid") return false;
  return true;
}

function samePhone(reservation: Reservation, phone: string | null | undefined): boolean {
  const key = phoneKey(phone ?? "");
  if (key.length < 10) return false;
  return phoneKey(reservation.customerPhone) === key;
}

/**
 * Holds deste navegador e deste WhatsApp.
 * Sem telefone, não libera nada: casal e grupo usam o mesmo aparelho.
 */
export function ownUnpaidSiteHoldIds(
  reservations: Reservation[],
  token: string | null,
  phone: string | null | undefined,
  nowMs = Date.now(),
): string[] {
  if (!token) return [];
  return reservations
    .filter((reservation) => isOwnUnpaidSiteHold(reservation, token, nowMs))
    .filter((reservation) => samePhone(reservation, phone))
    .map((reservation) => reservation.id);
}

function windowsOverlapReservation(
  reservation: Reservation,
  startTime: string,
  serviceIds: string[],
): boolean {
  const next = expandReservationServiceWindows(startTime, serviceIds);
  const current =
    reservation.assignments && reservation.assignments.length > 0
      ? reservation.assignments
      : expandReservationServiceWindows(reservation.startTime, reservation.serviceIds);
  return next.some((candidate) => {
    const start = parseTimeToMinutes(candidate.startTime);
    const end = parseTimeToMinutes(candidate.endTime);
    if (start == null || end == null) return false;
    return current.some((held) => {
      const heldStart = parseTimeToMinutes(held.startTime);
      const heldEnd = parseTimeToMinutes(held.endTime);
      if (heldStart == null || heldEnd == null) return false;
      return intervalsOverlap(start, end, heldStart, heldEnd);
    });
  });
}

/** Holds deste navegador que ocupam o mesmo intervalo da nova tentativa. */
export function ownOverlappingHoldIds(input: {
  reservations: Reservation[];
  token: string | null;
  phone: string | null | undefined;
  date: string;
  startTime: string;
  serviceIds: string[];
  nowMs?: number;
}): string[] {
  const allowed = new Set(
    ownUnpaidSiteHoldIds(input.reservations, input.token, input.phone, input.nowMs),
  );
  return input.reservations
    .filter((reservation) => allowed.has(reservation.id))
    .filter((reservation) => reservation.date === input.date)
    .filter((reservation) =>
      windowsOverlapReservation(reservation, input.startTime, input.serviceIds),
    )
    .map((reservation) => reservation.id);
}

export const REPLACE_HOLD_MESSAGE =
  "Neste aparelho já existe uma pré-reserva sem pagamento neste horário, com este WhatsApp. Se continuar, essa pré-reserva será cancelada e a nova entra no lugar.";

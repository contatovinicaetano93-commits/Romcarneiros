import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Reservation } from "@/lib/types";

export const BOOKING_TOKEN_HEADER = "x-rom-booking-token";
export const BOOKING_TOKEN_STORAGE_KEY = "rom_booking_token";

const TOKEN_PATTERN = /^[a-f0-9]{32,128}$/i;

export function newBookingToken(): string {
  return randomBytes(24).toString("hex");
}

export function normalizeBookingToken(raw: string | null | undefined): string | null {
  const token = raw?.trim() ?? "";
  if (!TOKEN_PATTERN.test(token)) return null;
  return token.toLowerCase();
}

export function hashBookingToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function bookingTokenFromRequest(request: Request): string | null {
  return normalizeBookingToken(request.headers.get(BOOKING_TOKEN_HEADER));
}

export function reservationMatchesBookingToken(
  reservation: Reservation,
  token: string | null,
): boolean {
  if (!token || !reservation.bookingTokenHash) return false;
  const expected = Buffer.from(reservation.bookingTokenHash, "hex");
  const actual = Buffer.from(hashBookingToken(token), "hex");
  if (expected.length === 0 || expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

export function isStaffHold(reservation: Reservation): boolean {
  return (
    reservation.id.endsWith("_encaixe") ||
    reservation.id.endsWith("_balcao") ||
    reservation.id.endsWith("_usd") ||
    Boolean(reservation.notes?.includes("Encaixe")) ||
    Boolean(reservation.notes?.includes("Balcão"))
  );
}

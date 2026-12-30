import { phoneKey } from "@/lib/customer-identity";
import { formatDate } from "@/lib/format";
import {
  expandReservationServiceWindows,
  intervalsOverlap,
  parseTimeToMinutes,
  reservationHoldsSlot,
} from "@/lib/scheduling";
import type { Reservation } from "@/lib/types";

export type DuplicateWarning = {
  needsConfirm: true;
  /** own = mesma cliente neste navegador; phone = só o WhatsApp bate, sem detalhes. */
  scope: "own" | "phone";
  message: string;
};

function windowsOf(reservation: Reservation) {
  const source =
    reservation.assignments && reservation.assignments.length > 0
      ? reservation.assignments
      : expandReservationServiceWindows(reservation.startTime, reservation.serviceIds);
  return source.flatMap((item) => {
    const start = parseTimeToMinutes(item.startTime);
    const end = parseTimeToMinutes(item.endTime);
    if (start == null || end == null) return [];
    return [{ serviceId: item.serviceId, start, end }];
  });
}

function looksLikeDuplicate(
  existing: Reservation,
  input: { date: string; startTime: string; serviceIds: string[] },
): boolean {
  if (existing.date !== input.date) return false;
  const next = expandReservationServiceWindows(input.startTime, input.serviceIds).flatMap((item) => {
    const start = parseTimeToMinutes(item.startTime);
    const end = parseTimeToMinutes(item.endTime);
    if (start == null || end == null) return [];
    return [{ serviceId: item.serviceId, start, end }];
  });
  const current = windowsOf(existing);
  const sameServiceOtherTime = next.some((candidate) =>
    current.some(
      (held) =>
        held.serviceId === candidate.serviceId &&
        !intervalsOverlap(candidate.start, candidate.end, held.start, held.end),
    ),
  );
  const otherServiceOverlap = next.some((candidate) =>
    current.some(
      (held) =>
        held.serviceId !== candidate.serviceId &&
        intervalsOverlap(candidate.start, candidate.end, held.start, held.end),
    ),
  );
  return sameServiceOtherTime || otherServiceOverlap;
}

/**
 * Aviso de provável duplicata. Não bloqueia.
 * No site, detalhes só saem quando o navegador é o mesmo que criou a ficha.
 * Telefone igual, sem o token, gera aviso genérico — família e equipe compartilham número.
 */
export function findDuplicateWarning(input: {
  name: string;
  phone: string;
  date: string;
  startTime: string;
  serviceIds: string[];
  reservations: Reservation[];
  ownReservationIds?: readonly string[];
  audience: "public" | "staff";
  nowMs?: number;
}): DuplicateWarning | null {
  const own = new Set(input.ownReservationIds ?? []);
  const phone = phoneKey(input.phone);
  if (phone.length < 10) return null;

  const holding = input.reservations.filter(
    (reservation) =>
      reservation.date === input.date && reservationHoldsSlot(reservation, input.nowMs),
  );

  const ownHits = holding.filter(
    (reservation) => own.has(reservation.id) && looksLikeDuplicate(reservation, input),
  );
  if (ownHits.length > 0) {
    const first = ownHits[0];
    return {
      needsConfirm: true,
      scope: "own",
      message: `Você já tem uma reserva em ${formatDate(first.date)} às ${first.startTime}. Quer mesmo fazer outra?`,
    };
  }

  if (input.audience === "staff") {
    const staffHits = holding.filter((reservation) => {
      if (own.has(reservation.id)) return false;
      const samePhone = phoneKey(reservation.customerPhone) === phone;
      const sameName =
        reservation.customerName.trim().toLowerCase() === input.name.trim().toLowerCase();
      return samePhone && sameName && looksLikeDuplicate(reservation, input);
    });
    if (staffHits.length === 0) return null;
    const first = staffHits[0];
    return {
      needsConfirm: true,
      scope: "own",
      message: `${first.customerName.trim()} já tem reserva em ${formatDate(first.date)} às ${first.startTime}. Confirme se esta nova ficha é intencional.`,
    };
  }

  const phoneHits = holding.filter((reservation) => {
    if (own.has(reservation.id)) return false;
    return phoneKey(reservation.customerPhone) === phone && looksLikeDuplicate(reservation, input);
  });
  if (phoneHits.length === 0) return null;
  return {
    needsConfirm: true,
    scope: "phone",
    message:
      "Este WhatsApp já tem outra reserva neste dia. Se for para outra pessoa, pode continuar. Se for a mesma pessoa, confira antes.",
  };
}

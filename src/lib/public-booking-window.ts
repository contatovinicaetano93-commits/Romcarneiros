import { todayIsoSaoPaulo } from "@/lib/format";
import { parseTimeToMinutes } from "@/lib/service-windows";

function saoPauloMinutesNow(now = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  return hour * 60 + minute;
}

/** Dia anterior a hoje em America/Sao_Paulo. */
export function isPublicBookingDatePast(date: string, now = new Date()): boolean {
  return date < todayIsoSaoPaulo(now);
}

/**
 * Horário do site que já começou ou já passou.
 * Não usar na confirmação de PIX nem no lançamento da equipe.
 */
export function isPublicBookingSlotPast(
  date: string,
  startTime: string,
  now = new Date(),
): boolean {
  if (isPublicBookingDatePast(date, now)) return true;
  if (date > todayIsoSaoPaulo(now)) return false;
  const start = parseTimeToMinutes(startTime);
  if (start == null) return true;
  return start <= saoPauloMinutesNow(now);
}

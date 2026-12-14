/** Helpers puros de janela de horário — seguros no client (sem store/DB). */

export function parseTimeToMinutes(time: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function formatMinutesToTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function intervalsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
): boolean {
  return startA < endB && startB < endA;
}

export type ServiceWindow = {
  serviceId: string;
  name: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  priceCents: number | null;
};

/**
 * Orquestra serviços em sequência a partir de um único horário de início.
 * O cliente não fica em duas cadeiras ao mesmo tempo; cada serviço começa
 * quando o anterior termina.
 */
export function expandServiceWindowsFromItems(
  startTime: string,
  items: Array<{
    id: string;
    name: string;
    durationMinutes: number;
    priceCents?: number | null;
  }>,
): ServiceWindow[] {
  const start = parseTimeToMinutes(startTime);
  if (start == null || items.length === 0) return [];

  let cursor = start;
  return items.map((item) => {
    const duration = Math.max(item.durationMinutes, 1);
    const window: ServiceWindow = {
      serviceId: item.id,
      name: item.name,
      startTime: formatMinutesToTime(cursor),
      endTime: formatMinutesToTime(cursor + duration),
      durationMinutes: duration,
      priceCents: item.priceCents ?? null,
    };
    cursor += duration;
    return window;
  });
}

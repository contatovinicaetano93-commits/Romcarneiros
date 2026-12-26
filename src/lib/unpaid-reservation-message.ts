import { formatDate } from "@/lib/format";

export type UnpaidReservationMessageInput = {
  date: string;
  startTime: string;
  customerName: string;
  professionalNames: string[];
};

/** 13:30 → 13h30. Hora cheia fica 18h, como a equipe escreve no WhatsApp. */
export function formatHourLabel(time: string): string {
  const [hourRaw, minuteRaw] = time.split(":");
  const hour = Number(hourRaw);
  if (!Number.isFinite(hour)) return time;
  const minute = minuteRaw ?? "00";
  if (minute === "00") return `${hour}h`;
  return `${hour}h${minute}`;
}

function professionalFirstNames(names: string[]): string[] {
  const seen = new Set<string>();
  const firstNames: string[] = [];
  for (const name of names) {
    const first = name.trim().split(/\s+/)[0] ?? "";
    if (!first || first === "Equipe" || seen.has(first)) continue;
    seen.add(first);
    firstNames.push(first);
  }
  return firstNames;
}

/**
 * Linha pronta para o WhatsApp da equipe:
 * 26/12 às 13h30 / Anna Haddad com Narcelho
 */
export function unpaidReservationMessage(input: UnpaidReservationMessageInput): string {
  const name = input.customerName.trim();
  const professionals = professionalFirstNames(input.professionalNames);
  const withWhom = professionals.length > 0 ? ` com ${professionals.join(" e ")}` : "";
  return `${formatDate(input.date)} às ${formatHourLabel(input.startTime)} / ${name}${withWhom}`;
}

export function unpaidReservationMessages(inputs: UnpaidReservationMessageInput[]): string {
  return inputs.map((input) => unpaidReservationMessage(input)).join("\n");
}

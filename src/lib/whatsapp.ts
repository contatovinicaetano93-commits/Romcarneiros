/** Link do WhatsApp da cliente, com DDI 55 se o número vier sem ele. */
export function clientWhatsappUrl(phone: string, text?: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10) return null;
  // 12–13 dígitos com 55 já trazem o DDI. 10–11 dígitos são DDD + número,
  // inclusive DDD 55, e ainda precisam do código do país.
  // Números escritos com + já trazem o DDI, inclusive os estrangeiros.
  const hasCountryCode =
    phone.trim().startsWith("+") || (digits.length >= 12 && digits.startsWith("55"));
  const e164 = hasCountryCode ? digits : `55${digits}`;
  return text ? `https://wa.me/${e164}?text=${encodeURIComponent(text)}` : `https://wa.me/${e164}`;
}

export function encaixePixWhatsappText(input: {
  customerName: string;
  dateLabel: string;
  time: string;
  serviceLabel: string;
  amountLabel: string;
  pixCopy: string;
}): string {
  return [
    `Oi, ${input.customerName}! Aqui é o Rom Carneiros.`,
    `Seu horário ficou separado: ${input.dateLabel} às ${input.time} — ${input.serviceLabel}.`,
    `Para confirmar, pague o sinal de ${input.amountLabel}.`,
    "",
    "PIX copia e cola:",
    input.pixCopy,
    "",
    "O horário só confirma depois do pagamento.",
  ].join("\n");
}

export function encaixeMachineWhatsappText(input: {
  customerName: string;
  dateLabel: string;
  time: string;
  serviceLabel: string;
  amountLabel: string;
}): string {
  return [
    `Oi, ${input.customerName}! Aqui é o Rom Carneiros.`,
    `Seu horário ficou separado: ${input.dateLabel} às ${input.time} — ${input.serviceLabel}.`,
    `O sinal de ${input.amountLabel} é pago na recepção, na maquininha Rede.`,
  ].join("\n");
}

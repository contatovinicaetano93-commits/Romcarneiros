import { BRAND as STATIC_BRAND } from "@/lib/constants";

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

function formatWhatsappDisplay(e164: string): string {
  const digits = digitsOnly(e164);
  if (digits.length === 13 && digits.startsWith("55")) {
    const ddd = digits.slice(2, 4);
    const part1 = digits.slice(4, 9);
    const part2 = digits.slice(9);
    return `(${ddd}) ${part1}-${part2}`;
  }
  return STATIC_BRAND.whatsappDisplay;
}

/** Brand runtime — WhatsApp pode vir de NEXT_PUBLIC_WHATSAPP. */
export function getBrand() {
  const fromEnv = process.env.NEXT_PUBLIC_WHATSAPP?.trim();
  const whatsappE164 = fromEnv ? digitsOnly(fromEnv) : STATIC_BRAND.whatsappE164;
  return {
    ...STATIC_BRAND,
    whatsappE164,
    whatsappDisplay: fromEnv ? formatWhatsappDisplay(whatsappE164) : STATIC_BRAND.whatsappDisplay,
  };
}

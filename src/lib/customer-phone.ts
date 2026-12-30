/** Dígitos do telefone, com DDI quando a cliente informar. Aceita número estrangeiro. */
export function customerPhoneDigits(phone: string): string {
  return phone.replace(/\D/g, "");
}

/**
 * 8 a 15 dígitos: cobre celular brasileiro com DDD e números de outros países.
 * Não exige formato +55.
 */
export function isValidCustomerPhone(phone: string): boolean {
  const digits = customerPhoneDigits(phone);
  return digits.length >= 8 && digits.length <= 15;
}

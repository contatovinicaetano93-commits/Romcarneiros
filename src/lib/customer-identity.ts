/** Telefone só com dígitos e sem o 55 do Brasil, para a mesma pessoa não virar dois cadastros. */
export function phoneKey(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    return digits.slice(2);
  }
  return digits || phone.trim();
}

export function nameKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Casais e famílias costumam usar o mesmo telefone; por isso o nome também precisa bater. */
export function isSameCustomer(
  a: { customerName: string; customerPhone: string },
  b: { customerName: string; customerPhone: string },
): boolean {
  const phone = phoneKey(a.customerPhone);
  if (phone.length < 10 || phone !== phoneKey(b.customerPhone)) return false;
  const name = nameKey(a.customerName);
  return name.length > 0 && name === nameKey(b.customerName);
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

/** Keep a country code when present. 10-digit Indian mobiles are stored as 91… for matching only. */
export function normalizePhone(value: string): string {
  let d = digitsOnly(value);
  if (!d) return "";
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) d = `91${d}`;
  return d;
}

export function isValidEmail(value: string): boolean {
  if (!value.trim()) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function isValidPhone(value: string): boolean {
  if (!value.trim()) return true;
  const d = digitsOnly(value);
  return d.length >= 8 && d.length <= 15;
}

export function whatsappHref(phone: string, text: string): string | null {
  const d = normalizePhone(phone);
  if (d.length < 8) return null;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}

export function applyTemplate(
  body: string,
  vars: Record<string, string>,
): string {
  return body.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, key: string) => {
    const v = vars[key.toLowerCase()];
    return v ?? "";
  });
}

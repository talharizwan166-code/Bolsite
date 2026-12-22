/**
 * Phone numbers for WhatsApp links. People type numbers in many shapes ("0300 1234567", "+92 300-1234567",
 * "0092 300 1234567"); wa.me wants international digits only ("923001234567").
 * Pakistan is the default country: a local number starting with 0 gets the 92 prefix.
 */
export const DEFAULT_COUNTRY_CODE = "92";

/** International digits (8-15 of them), or null when it cannot be a phone number. */
export function normalizePhone(input: string | null | undefined, countryCode = DEFAULT_COUNTRY_CODE): string | null {
  if (!input) return null;
  const raw = input.trim();
  if (!/^[+\d][\d\s().-]*$/.test(raw)) return null;
  let digits = raw.replace(/\D/g, "");
  if (raw.startsWith("+")) {
    // already international
  } else if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = countryCode + digits.slice(1);
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

/** https://wa.me/<digits>?text=<message>, or null for an unusable number. */
export function waLink(phone: string | null | undefined, text?: string): string | null {
  const digits = normalizePhone(phone);
  if (!digits) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

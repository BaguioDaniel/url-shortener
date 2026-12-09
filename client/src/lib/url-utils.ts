// Mirrors server-side rules (server/src/lib/validation.ts) for instant feedback.
// The server remains the source of truth.

export const SLUG_PATTERN = /^[A-Za-z0-9_-]{4,32}$/;

export function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    return url.hostname.includes(".") || url.hostname === "localhost";
  } catch {
    return false;
  }
}

/** If the user omitted the scheme ("example.com"), assume https. */
export function withDefaultScheme(value: string): string {
  const trimmed = value.trim();
  if (trimmed && !/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return `https://${trimmed}`;
  return trimmed;
}

export const UTM_KEYS = [
  ["utmSource", "utm_source", "Source", "newsletter"],
  ["utmMedium", "utm_medium", "Medium", "email"],
  ["utmCampaign", "utm_campaign", "Campaign", "winter_sale"],
  ["utmTerm", "utm_term", "Term", "running shoes"],
  ["utmContent", "utm_content", "Content", "header_link"],
] as const;

export type UtmField = (typeof UTM_KEYS)[number][0];

/** Preview of the final destination URL with UTM params applied. */
export function previewDestination(url: string, utm: Partial<Record<UtmField, string>>): string | null {
  if (!isValidHttpUrl(url)) return null;
  const parsed = new URL(url.trim());
  for (const [field, param] of UTM_KEYS) {
    const value = utm[field]?.trim();
    if (value) parsed.searchParams.set(param, value);
  }
  return parsed.toString();
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/** Value for <input type="datetime-local"> in the user's local time zone. */
export function toLocalInputValue(date: Date): string {
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

/** URL encoded in a link's QR code: the short link tagged with ?src=qr so scans are counted separately. */
export function qrTargetUrl(shortUrl: string): string {
  const url = new URL(shortUrl);
  url.searchParams.set("src", "qr");
  return url.toString();
}

/** True when the URL points at this machine only (a phone scanning the QR code could not open it). */
export function isLocalOnlyUrl(value: string): boolean {
  const { hostname } = new URL(value);
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

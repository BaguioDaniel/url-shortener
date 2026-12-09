import { HttpError } from "./http-error";
import { UTM_FIELDS, UtmParams } from "./utm";

export const SLUG_PATTERN = /^[A-Za-z0-9_-]{4,32}$/;
// Paths the API itself owns; a short link must never shadow them.
const RESERVED_SLUGS = new Set(["api", "health", "admin", "static", "assets"]);
const MAX_URL_LENGTH = 2048;
const MAX_UTM_LENGTH = 100;

export interface CreateShortUrlInput extends UtmParams {
  url: string;
  customSlug?: string;
  expiresAt?: Date;
}

/** Returns a normalised URL string, or null if it is not an absolute http(s) URL. */
export function normaliseUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    // Blocks javascript:, data:, file: etc. which would be dangerous redirect targets.
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname.includes(".") && parsed.hostname !== "localhost") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function optionalTrimmedString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

/**
 * Validates the POST /api/urls body. Collects every field error so the client
 * can show them all at once, then throws a single 400.
 */
export function validateCreateInput(
  body: unknown,
  options: { shortUrlBase: string; now?: Date },
): CreateShortUrlInput {
  const errors: Record<string, string> = {};
  const input = (body ?? {}) as Record<string, unknown>;
  const now = options.now ?? new Date();

  // url
  let url = "";
  if (typeof input.url !== "string" || input.url.trim() === "") {
    errors.url = "URL is required.";
  } else if (input.url.length > MAX_URL_LENGTH) {
    errors.url = `URL must be at most ${MAX_URL_LENGTH} characters.`;
  } else {
    const normalised = normaliseUrl(input.url);
    if (!normalised) {
      errors.url = "Enter a valid URL starting with http:// or https://.";
    } else if (normalised.startsWith(options.shortUrlBase + "/")) {
      // Prevents redirect loops (a short link pointing at another short link here).
      errors.url = "This URL is already a short link.";
    } else {
      url = normalised;
    }
  }

  // customSlug
  const customSlug = optionalTrimmedString(input.customSlug);
  if (customSlug !== undefined) {
    if (!SLUG_PATTERN.test(customSlug)) {
      errors.customSlug = "Slug must be 4-32 characters: letters, numbers, '-' or '_'.";
    } else if (RESERVED_SLUGS.has(customSlug.toLowerCase())) {
      errors.customSlug = "This slug is reserved.";
    }
  }

  // expiresAt
  let expiresAt: Date | undefined;
  const rawExpires = optionalTrimmedString(input.expiresAt);
  if (rawExpires !== undefined) {
    const parsed = new Date(rawExpires);
    if (Number.isNaN(parsed.getTime())) {
      errors.expiresAt = "Expiration must be a valid date/time.";
    } else if (parsed.getTime() <= now.getTime()) {
      errors.expiresAt = "Expiration must be in the future.";
    } else {
      expiresAt = parsed;
    }
  }

  // UTM parameters
  const utm: UtmParams = {};
  for (const [field] of UTM_FIELDS) {
    const value = optionalTrimmedString(input[field]);
    if (value === undefined) continue;
    if (value.length > MAX_UTM_LENGTH) {
      errors[field] = `Must be at most ${MAX_UTM_LENGTH} characters.`;
    } else {
      utm[field] = value;
    }
  }

  if (Object.keys(errors).length > 0) {
    throw new HttpError(400, "VALIDATION_ERROR", "Some fields are invalid.", errors);
  }

  return { url, customSlug, expiresAt, ...utm };
}

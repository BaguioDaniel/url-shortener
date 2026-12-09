export interface UtmParams {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
}

export const UTM_FIELDS: Array<[keyof UtmParams, string]> = [
  ["utmSource", "utm_source"],
  ["utmMedium", "utm_medium"],
  ["utmCampaign", "utm_campaign"],
  ["utmTerm", "utm_term"],
  ["utmContent", "utm_content"],
];

/**
 * Returns the URL with UTM query parameters applied. Existing query params and
 * the #fragment are preserved; a UTM param already present is overwritten.
 */
export function applyUtmParams(url: string, utm: UtmParams): string {
  const parsed = new URL(url);
  for (const [field, param] of UTM_FIELDS) {
    const value = utm[field];
    if (value) parsed.searchParams.set(param, value);
  }
  return parsed.toString();
}

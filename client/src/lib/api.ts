const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/+$/, "");

export interface ShortUrl {
  id: string;
  slug: string;
  shortUrl: string;
  originalUrl: string;
  destinationUrl: string;
  utm: {
    source: string | null;
    medium: string | null;
    campaign: string | null;
    term: string | null;
    content: string | null;
  };
  expiresAt: string | null;
  clickCount: number;
  lastAccessedAt: string | null;
  createdAt: string;
}

export interface ShortUrlDetails extends ShortUrl {
  stats: {
    pendingClicks: number;
    dailyClicks: { day: string; count: number }[];
    topReferrers: { referrer: string; count: number }[];
    recentClicks: {
      clickedAt: string;
      referrer: string | null;
      userAgent: string | null;
      source: "link" | "qr";
    }[];
    /** Persisted clicks split by how the visitor arrived. */
    bySource: { link: number; qr: number };
  };
}

/** One page of the newest-first link list. `nextCursor` is null on the last page. */
export interface ShortUrlPage {
  items: ShortUrl[];
  nextCursor: string | null;
}

export interface CreateShortUrlPayload {
  url: string;
  customSlug?: string;
  expiresAt?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
}

/** Error thrown for non-2xx responses; `fieldErrors` maps form fields to messages. */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
  }
}

/** Sends a request and returns the whole JSON body (for responses with more than `data`). */
async function requestBody<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ApiError("Cannot reach the server. Is the API running?", 0);
  }

  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(
      body?.error?.message ?? `Request failed (${res.status})`,
      res.status,
      body?.error?.details ?? {},
    );
  }
  return body as T;
}

/** Sends a request and unwraps the standard `{ "data": ... }` envelope. */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const body = await requestBody<{ data: T } | undefined>(path, init);
  return body?.data as T;
}

export const api = {
  createShortUrl: (payload: CreateShortUrlPayload) =>
    request<ShortUrl>("/api/urls", { method: "POST", body: JSON.stringify(payload) }),
  /** Newest-first page of links; pass the previous page's `nextCursor` as `before` to continue. */
  listShortUrls: async ({ limit, before }: { limit: number; before?: string | null }): Promise<ShortUrlPage> => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (before) params.set("before", before);
    const body = await requestBody<{ data: ShortUrl[]; nextCursor: string | null }>(`/api/urls?${params}`);
    return { items: body.data, nextCursor: body.nextCursor };
  },
  getShortUrl: (slug: string) => request<ShortUrlDetails>(`/api/urls/${encodeURIComponent(slug)}`),
  deleteShortUrl: (slug: string) =>
    request<void>(`/api/urls/${encodeURIComponent(slug)}`, { method: "DELETE" }),
};

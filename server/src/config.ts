import dotenv from "dotenv";
dotenv.config();

function intFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/** Centralised, typed access to environment configuration. */
export const config = {
  port: intFromEnv("PORT", 8000),
  // Public origin that short links are served from, e.g. http://localhost:8000
  shortUrlBase: (process.env.SHORT_URL_BASE || "http://localhost:8000").replace(/\/+$/, ""),
  slugLength: intFromEnv("DEFAULT_SLUG_LENGTH", 8),
  cache: {
    maxEntries: intFromEnv("CACHE_MAX_ENTRIES", 10_000),
    ttlMs: intFromEnv("CACHE_TTL_SECONDS", 300) * 1000,
    negativeTtlMs: intFromEnv("CACHE_NEGATIVE_TTL_SECONDS", 30) * 1000,
  },
  clickFlushIntervalMs: intFromEnv("CLICK_FLUSH_INTERVAL_MS", 2000),
};

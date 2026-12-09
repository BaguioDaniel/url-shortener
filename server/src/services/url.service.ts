import { Knex } from "knex";
import { LruCache } from "../cache/lru-cache";
import { HttpError } from "../lib/http-error";
import { generateSlug } from "../lib/slug";
import { applyUtmParams } from "../lib/utm";
import { SLUG_PATTERN, validateCreateInput } from "../lib/validation";
import { encodeCursor, ListCursor } from "../lib/cursor";
import { ClickTracker } from "./click-tracker";
import { getClickStats } from "./click-stats";

const TABLE = "short_urls";
const PG_UNIQUE_VIOLATION = "23505";
const MAX_SLUG_ATTEMPTS = 5;

interface ShortUrlRow {
  id: string;
  slug: string;
  originalUrl: string;
  destinationUrl: string;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmTerm: string | null;
  utmContent: string | null;
  expiresAt: Date | null;
  clickCount: string | number; // pg returns BIGINT as string
  lastAccessedAt: Date | null;
  createdAt: Date;
}

/** What the redirect path caches per slug. */
export type CachedResolution =
  | { kind: "link"; id: string; destinationUrl: string; expiresAt: number | null }
  | { kind: "missing" };

export type Resolution =
  | { status: "ok"; id: string; destinationUrl: string }
  | { status: "not_found" }
  | { status: "expired" };

export interface ServiceOptions {
  shortUrlBase: string;
  slugLength: number;
  negativeCacheTtlMs: number;
}

export class UrlService {
  constructor(
    private readonly db: Knex,
    private readonly cache: LruCache<CachedResolution>,
    private readonly clicks: ClickTracker,
    private readonly options: ServiceOptions,
  ) {}

  /** Validates a POST /api/urls body (throws a 400 listing every bad field) and stores the link. */
  async create(body: unknown) {
    const input = validateCreateInput(body, { shortUrlBase: this.options.shortUrlBase });
    const baseRow = {
      originalUrl: input.url,
      destinationUrl: applyUtmParams(input.url, input),
      utmSource: input.utmSource ?? null,
      utmMedium: input.utmMedium ?? null,
      utmCampaign: input.utmCampaign ?? null,
      utmTerm: input.utmTerm ?? null,
      utmContent: input.utmContent ?? null,
      expiresAt: input.expiresAt ?? null,
    };

    // Rely on the UNIQUE constraint instead of "SELECT then INSERT", which would
    // race under concurrency. Random slugs retry on the (very rare) collision.
    const attempts = input.customSlug ? 1 : MAX_SLUG_ATTEMPTS;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      const slug = input.customSlug ?? generateSlug(this.options.slugLength);
      try {
        const [row] = await this.db<ShortUrlRow>(TABLE)
          .insert({ ...baseRow, slug })
          .returning("*");
        // Write-through: new links are usually clicked right away, and this also
        // clears any cached "missing" entry for a custom slug.
        this.cacheRow(row);
        return this.toDto(row);
      } catch (err) {
        if ((err as { code?: string }).code !== PG_UNIQUE_VIOLATION) throw err;
        if (input.customSlug) {
          throw new HttpError(409, "SLUG_TAKEN", "That custom slug is already in use.", {
            customSlug: "That custom slug is already in use.",
          });
        }
      }
    }
    throw new HttpError(503, "SLUG_GENERATION_FAILED", "Could not generate a unique slug, please retry.");
  }

  /** Hot path for redirects: cache first, DB only on a miss. */
  async resolve(slug: string, now = Date.now()): Promise<Resolution> {
    // Cheap guard before touching cache/DB (e.g. /favicon.ico, scanners).
    if (!SLUG_PATTERN.test(slug)) return { status: "not_found" };

    let cached = this.cache.get(slug);
    if (!cached) {
      const row = await this.db<ShortUrlRow>(TABLE)
        .where({ slug })
        .first("id", "slug", "destinationUrl", "expiresAt");
      if (row) {
        cached = this.cacheRow(row);
      } else {
        // Negative cache: repeated hits on unknown slugs (typos, scanners) skip the DB.
        cached = { kind: "missing" };
        this.cache.set(slug, cached, this.options.negativeCacheTtlMs);
      }
    }

    if (cached.kind === "missing") return { status: "not_found" };
    if (cached.expiresAt !== null && cached.expiresAt <= now) return { status: "expired" };
    return { status: "ok", id: cached.id, destinationUrl: cached.destinationUrl };
  }

  /**
   * One page of links, newest first, using keyset ("cursor") pagination:
   * WHERE ("createdAt", id) < (cursor) instead of OFFSET, so new links created
   * between page loads never cause rows to be repeated or skipped.
   */
  async list(limit: number, before?: ListCursor) {
    const query = this.db(TABLE)
      .select(
        "*",
        // Microsecond-precision text copy of createdAt for the next cursor (see lib/cursor.ts).
        this.db.raw(`to_char("createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "cursorCreatedAt"`),
      )
      .orderBy([
        { column: "createdAt", order: "desc" },
        { column: "id", order: "desc" },
      ])
      // One extra row tells us whether another page exists, without a COUNT(*).
      .limit(limit + 1);
    if (before) {
      query.whereRaw(`("createdAt", "id") < (?::timestamptz, ?::uuid)`, [before.createdAt, before.id]);
    }

    const rows = (await query) as Array<ShortUrlRow & { cursorCreatedAt: string }>;
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map((row) => this.toDto(row)),
      nextCursor: rows.length > limit ? encodeCursor({ createdAt: last.cursorCreatedAt, id: last.id }) : null,
    };
  }

  async getDetails(slug: string) {
    const row = await this.db<ShortUrlRow>(TABLE).where({ slug }).first();
    if (!row) throw new HttpError(404, "NOT_FOUND", "Short link not found.");
    return {
      ...this.toDto(row),
      stats: { pendingClicks: this.clicks.pendingCount(), ...(await getClickStats(this.db, row.id)) },
    };
  }

  async remove(slug: string) {
    const deleted = await this.db(TABLE).where({ slug }).del();
    this.cache.delete(slug);
    if (deleted === 0) throw new HttpError(404, "NOT_FOUND", "Short link not found.");
  }

  private cacheRow(row: Pick<ShortUrlRow, "id" | "slug" | "destinationUrl" | "expiresAt">): CachedResolution {
    const expiresAt = row.expiresAt ? new Date(row.expiresAt).getTime() : null;
    const entry: CachedResolution = { kind: "link", id: row.id, destinationUrl: row.destinationUrl, expiresAt };
    // Links can't be edited, so an expired link stays expired and is cached like
    // any other; resolve() checks expiry on every hit. Deletes evict explicitly.
    this.cache.set(row.slug, entry);
    return entry;
  }

  private toDto(row: ShortUrlRow) {
    return {
      id: row.id,
      slug: row.slug,
      shortUrl: `${this.options.shortUrlBase}/${row.slug}`,
      originalUrl: row.originalUrl,
      destinationUrl: row.destinationUrl,
      utm: {
        source: row.utmSource,
        medium: row.utmMedium,
        campaign: row.utmCampaign,
        term: row.utmTerm,
        content: row.utmContent,
      },
      expiresAt: row.expiresAt ? new Date(row.expiresAt) : null,
      clickCount: Number(row.clickCount),
      lastAccessedAt: row.lastAccessedAt,
      createdAt: row.createdAt,
    };
  }
}

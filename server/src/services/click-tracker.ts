import { Knex } from "knex";
import { ClickSource } from "../lib/click-source";

export interface ClickEvent {
  shortUrlId: string;
  clickedAt: Date;
  referrer: string | null;
  userAgent: string | null;
  source: ClickSource;
}

/** What the redirect handler knows about a click (raw request headers). */
export interface ClickInput {
  shortUrlId: string;
  source: ClickSource;
  referrer?: string;
  userAgent?: string;
}

const MAX_BUFFER = 10_000;
const FLUSH_THRESHOLD = 500;
const MAX_HEADER_LENGTH = 1000;

/**
 * Write-behind click recorder.
 *
 * The redirect handler only pushes an event into memory (no DB round-trip on the
 * hot path). Events are flushed periodically in one transaction: a single
 * multi-row INSERT into url_clicks plus one UPDATE per distinct link to bump
 * the denormalised clickCount / lastAccessedAt.
 *
 * Trade-off: analytics lag by up to one flush interval, and buffered clicks are
 * lost if the process crashes (a graceful shutdown flushes first).
 */
export class ClickTracker {
  private buffer: ClickEvent[] = [];
  private timer: NodeJS.Timeout | null = null;
  private flushing: Promise<void> | null = null;

  constructor(
    private readonly db: Knex,
    private readonly intervalMs: number,
  ) {}

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.flush(), this.intervalMs);
    this.timer.unref();
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.flush();
  }

  record({ shortUrlId, source, referrer, userAgent }: ClickInput): void {
    // Back-pressure guard: if the DB is down for a long time, don't grow unbounded.
    if (this.buffer.length >= MAX_BUFFER) this.buffer.shift();
    this.buffer.push({
      shortUrlId,
      source,
      clickedAt: new Date(),
      referrer: referrer?.slice(0, MAX_HEADER_LENGTH) || null,
      userAgent: userAgent?.slice(0, MAX_HEADER_LENGTH) || null,
    });
    if (this.buffer.length >= FLUSH_THRESHOLD) void this.flush();
  }

  /** Clicks recorded but not yet persisted (exposed for the health endpoint). */
  pendingCount(): number {
    return this.buffer.length;
  }

  async flush(): Promise<void> {
    if (this.flushing) return this.flushing;
    if (this.buffer.length === 0) return;

    const batch = this.buffer;
    this.buffer = [];

    this.flushing = this.persist(batch)
      .catch((err) => {
        console.error(`[click-tracker] flush of ${batch.length} clicks failed, re-queueing`, err);
        // Put them back (oldest first) so the next tick retries.
        this.buffer = batch.concat(this.buffer).slice(-MAX_BUFFER);
      })
      .finally(() => {
        this.flushing = null;
      });
    return this.flushing;
  }

  private async persist(batch: ClickEvent[]): Promise<void> {
    await this.db.transaction(async (trx) => {
      // A link may have been deleted while its clicks sat in the buffer. Drop those
      // clicks instead of letting the FK violation fail (and endlessly retry) the batch.
      // FOR SHARE keeps the rows from being deleted until this transaction commits.
      const ids = [...new Set(batch.map((c) => c.shortUrlId))];
      const existing = new Set(
        (await trx("short_urls").whereIn("id", ids).forShare().select("id")).map(
          (row: { id: string }) => row.id,
        ),
      );
      const clicks = batch.filter((c) => existing.has(c.shortUrlId));
      if (clicks.length === 0) return;

      const perLink = new Map<string, { count: number; last: Date }>();
      for (const click of clicks) {
        const agg = perLink.get(click.shortUrlId) ?? { count: 0, last: click.clickedAt };
        agg.count++;
        if (click.clickedAt > agg.last) agg.last = click.clickedAt;
        perLink.set(click.shortUrlId, agg);
      }

      await trx("url_clicks").insert(clicks);
      for (const [id, { count, last }] of perLink) {
        await trx("short_urls")
          .where({ id })
          .update({
            clickCount: trx.raw('"clickCount" + ?', [count]),
            lastAccessedAt: trx.raw('GREATEST(COALESCE("lastAccessedAt", ?), ?)', [last, last]),
          });
      }
    });
  }
}

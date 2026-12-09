import express from "express";
import cors from "cors";
import { Knex } from "knex";
import { config } from "./config";
import { LruCache } from "./cache/lru-cache";
import { ClickTracker } from "./services/click-tracker";
import { CachedResolution, UrlService } from "./services/url.service";
import { urlsRouter } from "./routes/urls.routes";
import { redirectRouter } from "./routes/redirect.routes";
import { errorHandler, notFoundHandler } from "./middleware/error-handler";

/** Builds the Express app and its dependencies (kept separate from listen() for testability). */
export function createApp(db: Knex) {
  const cache = new LruCache<CachedResolution>(config.cache.maxEntries, config.cache.ttlMs);
  const clickTracker = new ClickTracker(db, config.clickFlushIntervalMs);
  const urlService = new UrlService(db, cache, clickTracker, {
    shortUrlBase: config.shortUrlBase,
    slugLength: config.slugLength,
    negativeCacheTtlMs: config.cache.negativeTtlMs,
  });

  const app = express();
  app.disable("x-powered-by");
  app.use(cors());
  app.use(express.json({ limit: "10kb" }));

  app.get("/", (_req, res) => {
    res.json({ name: "Snip URL Shortener API", docs: "See README.md for endpoints" });
  });

  app.get("/api/health", async (_req, res) => {
    let database = "up";
    try {
      await db.raw("SELECT 1");
    } catch {
      database = "down";
    }
    res.status(database === "up" ? 200 : 503).json({
      status: database === "up" ? "ok" : "degraded",
      database,
      cache: cache.stats(),
      pendingClicks: clickTracker.pendingCount(),
    });
  });

  app.use("/api/urls", urlsRouter(urlService));
  app.use("/api", notFoundHandler);
  // Registered last so it never shadows API routes; it also answers every other path.
  app.use("/", redirectRouter(urlService, clickTracker));

  app.use(errorHandler);

  return { app, clickTracker };
}

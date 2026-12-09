import { Response, Router } from "express";
import { asyncHandler } from "../middleware/async-handler";
import { parseClickSource } from "../lib/click-source";
import { ClickTracker } from "../services/click-tracker";
import { Resolution, UrlService } from "../services/url.service";

const FAILURE_PAGES: Record<Exclude<Resolution["status"], "ok">, { status: number; title: string; message: string }> = {
  not_found: { status: 404, title: "Link not found", message: "This short link does not exist." },
  expired: { status: 410, title: "Link expired", message: "This short link has expired." },
};

function sendFailurePage(res: Response, kind: keyof typeof FAILURE_PAGES): void {
  const { status, title, message } = FAILURE_PAGES[kind];
  res.status(status).type("html").send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;display:grid;place-items:center;height:100vh;margin:0}
main{text-align:center}h1{font-size:2rem;margin:0 0 .5rem}p{color:#94a3b8}</style></head>
<body><main><h1>${title}</h1><p>${message}</p></main></body></html>`);
}

/** Public short-link redirect: GET /:slug. Everything outside /api is for browsers, so misses get HTML. */
export function redirectRouter(service: UrlService, clicks: ClickTracker): Router {
  const router = Router();

  router.get(
    "/:slug",
    asyncHandler(async (req, res) => {
      const result = await service.resolve(req.params.slug);
      if (result.status !== "ok") {
        sendFailurePage(res, result.status);
        return;
      }

      // QR codes point at /<slug>?src=qr so scans can be told apart from link clicks.
      // The query string is only read here; the destination URL is unaffected.
      clicks.record({
        shortUrlId: result.id,
        source: parseClickSource(req.query.src),
        referrer: req.get("referer"),
        userAgent: req.get("user-agent"),
      });
      // 302 (not 301): browsers cache 301s permanently, which would bypass
      // expiration and click tracking on repeat visits.
      res.set("Cache-Control", "no-store");
      res.redirect(302, result.destinationUrl);
    }),
  );

  // Any other non-API path (e.g. /a/b) gets the same HTML page instead of JSON.
  router.use((_req, res) => sendFailurePage(res, "not_found"));

  return router;
}

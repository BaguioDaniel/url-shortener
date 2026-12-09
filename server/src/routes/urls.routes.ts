import { Router } from "express";
import { asyncHandler } from "../middleware/async-handler";
import { decodeCursor } from "../lib/cursor";
import { UrlService } from "../services/url.service";

/** JSON API for creating, listing, inspecting and deleting short links. */
export function urlsRouter(service: UrlService): Router {
  const router = Router();

  router.post(
    "/",
    asyncHandler(async (req, res) => {
      const shortUrl = await service.create(req.body);
      res.status(201).location(shortUrl.shortUrl).json({ data: shortUrl });
    }),
  );

  router.get(
    "/",
    asyncHandler(async (req, res) => {
      const requested = Number.parseInt(String(req.query.limit ?? "50"), 10);
      const limit = Number.isFinite(requested) ? Math.min(Math.max(requested, 1), 100) : 50;
      const before = req.query.before === undefined ? undefined : decodeCursor(String(req.query.before));
      const page = await service.list(limit, before);
      res.json({ data: page.items, nextCursor: page.nextCursor });
    }),
  );

  router.get(
    "/:slug",
    asyncHandler(async (req, res) => {
      res.json({ data: await service.getDetails(req.params.slug) });
    }),
  );

  router.delete(
    "/:slug",
    asyncHandler(async (req, res) => {
      await service.remove(req.params.slug);
      res.status(204).end();
    }),
  );

  return router;
}

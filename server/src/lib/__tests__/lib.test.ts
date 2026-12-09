import { describe, expect, it } from "vitest";
import { generateSlug } from "../slug";
import { applyUtmParams } from "../utm";
import { normaliseUrl, validateCreateInput } from "../validation";
import { HttpError } from "../http-error";
import { LruCache } from "../../cache/lru-cache";
import { parseClickSource } from "../click-source";
import { decodeCursor, encodeCursor } from "../cursor";

const BASE = "http://localhost:8000";

function validationErrors(body: unknown): Record<string, string> {
  try {
    validateCreateInput(body, { shortUrlBase: BASE });
  } catch (err) {
    if (err instanceof HttpError) return err.details ?? {};
    throw err;
  }
  return {};
}

describe("generateSlug", () => {
  it("produces slugs of the requested length from [a-z0-9]", () => {
    const slug = generateSlug(8);
    expect(slug).toMatch(/^[a-z0-9]{8}$/);
  });

  it("is effectively unique across many generations", () => {
    const slugs = new Set(Array.from({ length: 10_000 }, () => generateSlug(8)));
    expect(slugs.size).toBe(10_000);
  });
});

describe("applyUtmParams", () => {
  it("adds UTM params while keeping existing query and fragment", () => {
    const result = applyUtmParams("https://example.com/p?ref=1#top", {
      utmSource: "newsletter",
      utmCampaign: "winter sale",
    });
    const url = new URL(result);
    expect(url.searchParams.get("ref")).toBe("1");
    expect(url.searchParams.get("utm_source")).toBe("newsletter");
    expect(url.searchParams.get("utm_campaign")).toBe("winter sale");
    expect(url.hash).toBe("#top");
  });

  it("returns the URL unchanged when no UTM params are given", () => {
    expect(applyUtmParams("https://example.com/", {})).toBe("https://example.com/");
  });
});

describe("normaliseUrl", () => {
  it.each(["https://example.com", "http://sub.example.co.uk/path?q=1", "http://localhost:3000"])(
    "accepts %s",
    (url) => expect(normaliseUrl(url)).not.toBeNull(),
  );

  it.each(["javascript:alert(1)", "ftp://example.com", "not a url", "https://nodot", ""])(
    "rejects %s",
    (url) => expect(normaliseUrl(url)).toBeNull(),
  );
});

describe("validateCreateInput", () => {
  it("returns normalised input for a valid body", () => {
    const future = new Date(Date.now() + 60_000).toISOString();
    const input = validateCreateInput(
      { url: " https://example.com ", customSlug: "my-link", expiresAt: future, utmSource: " x " },
      { shortUrlBase: BASE },
    );
    expect(input.url).toBe("https://example.com/");
    expect(input.customSlug).toBe("my-link");
    expect(input.expiresAt?.toISOString()).toBe(future);
    expect(input.utmSource).toBe("x");
  });

  it("treats empty optional fields as absent", () => {
    const input = validateCreateInput(
      { url: "https://example.com", customSlug: "", expiresAt: "", utmMedium: "  " },
      { shortUrlBase: BASE },
    );
    expect(input.customSlug).toBeUndefined();
    expect(input.expiresAt).toBeUndefined();
    expect(input.utmMedium).toBeUndefined();
  });

  it("reports every invalid field at once", () => {
    const errors = validationErrors({
      url: "javascript:alert(1)",
      customSlug: "a b",
      expiresAt: "2000-01-01T00:00:00Z",
    });
    expect(Object.keys(errors).sort()).toEqual(["customSlug", "expiresAt", "url"]);
  });

  it("requires a URL", () => {
    expect(validationErrors({})).toHaveProperty("url");
  });

  it("rejects reserved slugs and links to itself", () => {
    expect(validationErrors({ url: "https://example.com", customSlug: "api" })).toHaveProperty("customSlug");
    expect(validationErrors({ url: `${BASE}/abcd1234` })).toHaveProperty("url");
  });
});

describe("LruCache", () => {
  it("evicts the least recently used entry when full", () => {
    const cache = new LruCache<number>(2, 1000);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.get("a"); // "a" is now most recently used
    cache.set("c", 3); // evicts "b"
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe(1);
    expect(cache.get("c")).toBe(3);
  });

  it("expires entries after their TTL", () => {
    let now = 0;
    const cache = new LruCache<number>(10, 100, () => now);
    cache.set("a", 1);
    now = 99;
    expect(cache.get("a")).toBe(1);
    now = 100;
    expect(cache.get("a")).toBeUndefined();
  });

  it("tracks hit/miss statistics", () => {
    const cache = new LruCache<number>(10, 1000);
    cache.set("a", 1);
    cache.get("a");
    cache.get("missing");
    expect(cache.stats()).toMatchObject({ hits: 1, misses: 1, hitRate: 0.5, size: 1 });
  });
});

describe("parseClickSource", () => {
  it("counts only the exact value 'qr' as a QR scan", () => {
    expect(parseClickSource("qr")).toBe("qr");
    expect(parseClickSource(undefined)).toBe("link");
    expect(parseClickSource("QR")).toBe("link");
    expect(parseClickSource("email")).toBe("link");
    expect(parseClickSource(["qr", "qr"])).toBe("link");
  });
});

describe("pagination cursor", () => {
  const cursor = { createdAt: "2026-12-09T08:28:23.683523Z", id: "f388b644-6848-4964-a752-05b3b1946a53" };

  it("round-trips through an opaque URL-safe token, keeping microseconds", () => {
    const token = encodeCursor(cursor);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeCursor(token)).toEqual(cursor);
  });

  it("rejects tampered or malformed tokens with a 400", () => {
    const bad = [
      "not-a-cursor",
      Buffer.from("2026-12-09T08:28:23Z|f388b644-6848-4964-a752-05b3b1946a53").toString("base64url"), // no microseconds
      Buffer.from(`${cursor.createdAt}|not-a-uuid`).toString("base64url"),
      Buffer.from(`${cursor.createdAt}|${cursor.id}|extra`).toString("base64url"),
    ];
    for (const token of bad) {
      expect(() => decodeCursor(token)).toThrow(HttpError);
    }
  });
});

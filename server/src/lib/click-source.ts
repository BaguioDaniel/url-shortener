/** How a visitor reached a short link. */
export type ClickSource = "link" | "qr";

/** Only the exact `?src=qr` counts as a QR scan, so the column never stores arbitrary input. */
export function parseClickSource(raw: unknown): ClickSource {
  return raw === "qr" ? "qr" : "link";
}

import { HttpError } from "./http-error";

/**
 * Position in the "newest first" link list: the last row the client has seen.
 *
 * `createdAt` is kept as Postgres's own text form with microseconds
 * (e.g. 2026-12-09T08:28:23.683523Z). Converting it to a JS Date would round it
 * to milliseconds, and the next page could then repeat a row. `id` breaks ties
 * when two links share the same timestamp.
 */
export interface ListCursor {
  createdAt: string;
  id: string;
}

const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Opaque, URL-safe token so clients never depend on the cursor's internal format. */
export function encodeCursor(cursor: ListCursor): string {
  return Buffer.from(`${cursor.createdAt}|${cursor.id}`, "utf8").toString("base64url");
}

/** Parses a `?before=` token, or throws a 400 the client can show. */
export function decodeCursor(token: string): ListCursor {
  const [createdAt, id, extra] = Buffer.from(token, "base64url").toString("utf8").split("|");
  if (extra !== undefined || !TIMESTAMP.test(createdAt) || !UUID.test(id)) {
    throw new HttpError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
      before: "Invalid pagination cursor.",
    });
  }
  return { createdAt, id };
}

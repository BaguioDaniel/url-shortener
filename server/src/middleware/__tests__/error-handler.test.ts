import { describe, expect, it, vi } from "vitest";
import type { NextFunction, Request, Response } from "express";
import { errorHandler } from "../error-handler";
import { HttpError } from "../../lib/http-error";

/** Minimal stand-in for Express's Response that records status and body. */
function fakeResponse() {
  const res = { statusCode: 0, body: undefined as unknown } as {
    statusCode: number;
    body: unknown;
    status: (code: number) => typeof res;
    json: (body: unknown) => typeof res;
  };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body) => {
    res.body = body;
    return res;
  };
  return res;
}

function handle(err: unknown) {
  const res = fakeResponse();
  errorHandler(err, {} as Request, res as unknown as Response, (() => {}) as NextFunction);
  return res;
}

describe("errorHandler", () => {
  it("uses the status and code of an HttpError", () => {
    const res = handle(new HttpError(409, "SLUG_TAKEN", "Taken", { customSlug: "Taken" }));
    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual({ error: { code: "SLUG_TAKEN", message: "Taken", details: { customSlug: "Taken" } } });
  });

  it("maps malformed JSON to 400 INVALID_JSON", () => {
    const res = handle(Object.assign(new SyntaxError("bad"), { type: "entity.parse.failed", status: 400 }));
    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ error: { code: "INVALID_JSON" } });
  });

  it("maps an oversized body to 413 PAYLOAD_TOO_LARGE", () => {
    const res = handle(Object.assign(new Error("too large"), { type: "entity.too.large", status: 413 }));
    expect(res.statusCode).toBe(413);
    expect(res.body).toMatchObject({ error: { code: "PAYLOAD_TOO_LARGE" } });
  });

  it("hides unexpected errors behind a generic 500", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = handle(new Error("database exploded"));
    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({ error: { code: "INTERNAL_ERROR", message: "Something went wrong." } });
    spy.mockRestore();
  });
});

import { describe, expect, it } from "vitest";
import type { Request, Response } from "express";
import superjson from "superjson";
import { allowedMutationOrigin, sendApiError } from "./_core/requestSecurity";

function fakeReq(origin: string | undefined, host = "service.onrender.com"): Request {
  return { protocol: "http", originalUrl: "/api/trpc/admin.login", get: (name: string) => ({ origin, host }[name]) } as Request;
}
describe("Render origin validation", () => {
  const env = { RENDER_EXTERNAL_URL: "https://service.onrender.com" };
  it("accepts the public HTTPS origin behind the HTTP proxy without APP_ORIGIN", () => {
    expect(allowedMutationOrigin(fakeReq("https://service.onrender.com"), env)).toBe(true);
  });
  it("rejects unrelated, null, and fake subdomain origins", () => {
    for (const origin of ["https://evil.example", "null", "https://service.onrender.com.evil.example", "http://service.onrender.com"]) {
      expect(allowedMutationOrigin(fakeReq(origin), env)).toBe(false);
    }
  });
  it("allows an explicitly configured custom domain and local development", () => {
    expect(allowedMutationOrigin(fakeReq("https://custom.example"), { ...env, APP_ORIGIN: "https://custom.example/" })).toBe(true);
    expect(allowedMutationOrigin(fakeReq("http://localhost:3000", "localhost:3000"), {})).toBe(true);
  });
  it("returns a tRPC error clients can deserialize", () => {
    let payload: any;
    let status: number | undefined;
    const res = { status(n: number) { status = n; return this; }, json(value: unknown) { payload = value; return this; } } as unknown as Response;
    sendApiError(fakeReq("https://evil.example"), res, 403, "Denied");
    expect(status).toBe(403);
    expect(superjson.deserialize(payload.error)).toMatchObject({ message: "Denied", data: { code: "FORBIDDEN", httpStatus: 403 } });
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAdminSession, verifyAdminSession, revokeAdminSession, isAdminPasswordValid } from "./_core/adminAuth";

const { records } = vi.hoisted(() => ({ records: new Map<string, Date>() }));
vi.mock("./db", () => ({ getDb: async () => ({
  collection: () => ({
    insertOne: async (row: { _id: string; expiresAt: Date }) => records.set(row._id, row.expiresAt),
    findOne: async (query: { _id: string; expiresAt: { $gt: Date } }) => {
      const expiresAt = records.get(query._id);
      return expiresAt && expiresAt > query.expiresAt.$gt ? { expiresAt } : null;
    },
    deleteOne: async (query: { _id: string }) => records.delete(query._id),
  }),
}) }));

beforeEach(() => {
  records.clear();
  vi.stubEnv("MANUS_JWT_SECRET", "fake-test-secret-32-characters-only");
  vi.stubEnv("ADMIN_PASSWORD", "test-only-password");
});
afterEach(() => vi.unstubAllEnvs());

describe("admin authentication", () => {
  it("stores only a digest, accepts a valid token, and revokes it on logout", async () => {
    const token = await createAdminSession();
    expect(records.has(token)).toBe(false);
    expect(await verifyAdminSession(token)).toBe(true);
    await revokeAdminSession(token);
    expect(await verifyAdminSession(token)).toBe(false);
  });
  it("rejects expired, tampered, and pre-password-rotation tokens", async () => {
    const token = await createAdminSession();
    expect(await verifyAdminSession(token + "x")).toBe(false);
    vi.stubEnv("ADMIN_PASSWORD", "rotated-fake-password");
    expect(await verifyAdminSession(token)).toBe(false);
    vi.stubEnv("ADMIN_PASSWORD", "test-only-password");
    for (const key of records.keys()) records.set(key, new Date(0));
    expect(await verifyAdminSession(token)).toBe(false);
  });
  it("checks password without accepting a prefix or missing configuration", () => {
    expect(isAdminPasswordValid("test-only-password")).toBe(true);
    expect(isAdminPasswordValid("test-only")).toBe(false);
    vi.stubEnv("ADMIN_PASSWORD", "");
    expect(isAdminPasswordValid("")).toBe(false);
  });
});

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getDb } from "../db";
import type { User } from "../../drizzle/schema";
import { ONE_YEAR_MS } from "@shared/const";
import { ENV } from "./env";

export const ADMIN_SESSION_COOKIE = "keyforge_admin_session";
export const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000;
type StoredSession = { _id: string; expiresAt: Date };
function sessionId(token: string) {
  return createHmac("sha256", ENV.cookieSecret).update(ENV.adminPassword).update("\0").update(token).digest("hex");
}
export function isAdminPasswordValid(password: string) {
  if (!ENV.adminPassword || !password) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(password), digest(ENV.adminPassword));
}
export async function createAdminSession() {
  if (!ENV.cookieSecret || !ENV.adminPassword) throw new Error("Admin authentication not configured");
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const token = randomBytes(32).toString("base64url");
  await db.collection<StoredSession>("adminSessions").insertOne({
    _id: sessionId(token), expiresAt: new Date(Date.now() + ADMIN_SESSION_TTL_MS),
  });
  return token;
}
export async function verifyAdminSession(token: string | undefined | null) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token) || !ENV.cookieSecret || !ENV.adminPassword) return false;
  try {
    const db = await getDb();
    return Boolean(await db?.collection<StoredSession>("adminSessions").findOne({ _id: sessionId(token), expiresAt: { $gt: new Date() } }));
  } catch { return false; }
}
export async function revokeAdminSession(token: string | undefined | null) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return;
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.collection<StoredSession>("adminSessions").deleteOne({ _id: sessionId(token) });
}

export function buildPasswordAdminUser(): User {
  const now = new Date();
  return {
    id: -1,
    openId: "password-admin",
    name: "quochoa",
    email: null,
    loginMethod: "password",
    role: "admin",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
  };
}

// Keep the TTL export explicit for any future cookie rotation code without exposing secrets.
export const ADMIN_SESSION_MAX_AGE = Math.min(ADMIN_SESSION_TTL_MS, ONE_YEAR_MS);

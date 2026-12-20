import { MongoClient, type ClientSession, type Db } from "mongodb";
import type {
  InsertUser,
  KeyActivation,
  KeyStatus,
  LicenseKey,
  User,
} from "../drizzle/schema";
import { ENV } from "./_core/env";

type Counter = { _id: string; value: number };

let client: MongoClient | null = null;
let databasePromise: Promise<Db> | null = null;
let indexesReady: Promise<void> | null = null;

async function ensureIndexes(db: Db) {
  await Promise.all([
    db.collection("adminSessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection<User>("users").createIndex({ openId: 1 }, { unique: true }),
    db.collection<LicenseKey>("licenseKeys").createIndex({ key: 1 }, { unique: true }),
    db.collection<LicenseKey>("licenseKeys").createIndex({ status: 1, createdAt: -1 }),
    db.collection<KeyActivation>("keyActivations").createIndex({ keyId: 1, createdAt: -1 }),
    db.collection<KeyActivation>("keyActivations").createIndex({ fingerprint: 1 }),
    db.collection<KeyActivation>("keyActivations").createIndex({ keyId: 1, fingerprint: 1 }, { unique: true }),
  ]);
}

export async function getDb(): Promise<Db | null> {
  if (!ENV.mongodbUri) return null;
  if (!databasePromise) {
    client = new MongoClient(ENV.mongodbUri, {
      appName: "keyforge",
      maxPoolSize: 20,
      serverSelectionTimeoutMS: 8_000,
      connectTimeoutMS: 8_000,
    });
    databasePromise = client.connect().then(async connected => {
      const db = connected.db(ENV.mongodbDbName || undefined);
      indexesReady = ensureIndexes(db);
      await indexesReady;
      return db;
    }).catch(error => {
      databasePromise = null;
      client = null;
      console.error("[Database] MongoDB connection failed:", error instanceof Error ? error.message : error);
      throw error;
    });
  }
  return databasePromise;
}

export async function closeDb() {
  await client?.close();
  client = null;
  databasePromise = null;
  indexesReady = null;
}

async function requireDb() {
  const db = await getDb();
  if (!db) throw new Error("MongoDB is not configured. Set MONGODB_URI.");
  if (indexesReady) await indexesReady;
  return db;
}

async function nextId(db: Db, sequence: string, session?: ClientSession) {
  const result = await db.collection<Counter>("counters").findOneAndUpdate(
    { _id: sequence },
    { $inc: { value: 1 } },
    { upsert: true, returnDocument: "after", session },
  );
  if (!result) throw new Error(`Could not allocate id for ${sequence}`);
  return result.value;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await requireDb();
  const now = new Date();
  const existing = await db.collection<User>("users").findOne({ openId: user.openId });
  const fields = Object.fromEntries(Object.entries(user).filter(([key, value]) =>
    !["id", "openId", "createdAt", "role"].includes(key) && value !== undefined));
  const role = user.role ?? (user.openId === ENV.ownerOpenId ? "admin" : "user");
  if (existing) {
    await db.collection<User>("users").updateOne({ openId: user.openId }, { $set: { ...fields, updatedAt: now, ...(user.role ? { role } : {}) } });
  } else {
    const id = user.id ?? await nextId(db, "users");
    await db.collection<User>("users").updateOne({ openId: user.openId }, {
      $set: { ...fields, updatedAt: now },
      $setOnInsert: { id, openId: user.openId, role, createdAt: user.createdAt ?? now },
    }, { upsert: true });
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await requireDb();
  return db.collection<User>("users").findOne({ openId });
}

export function getKeyStatus(key: Pick<LicenseKey, "status" | "usedCount" | "maxUses" | "expiresAt">, now = new Date()): KeyStatus {
  if (key.status === "revoked") return "revoked";
  if (key.expiresAt && key.expiresAt.getTime() <= now.getTime()) return "expired";
  if (key.usedCount >= key.maxUses) return "exhausted";
  if (key.usedCount > 0) return "active";
  return "unactivated";
}

export async function listLicenseKeys() {
  const db = await requireDb();
  return db.collection<LicenseKey>("licenseKeys").find({}).sort({ createdAt: -1 }).toArray();
}

export async function getLicenseKeyById(id: number): Promise<LicenseKey | null> {
  const db = await requireDb();
  return db.collection<LicenseKey>("licenseKeys").findOne({ id });
}

export async function getLicenseKeyByCode(keyCode: string): Promise<LicenseKey | null> {
  const db = await requireDb();
  return db.collection<LicenseKey>("licenseKeys").findOne({ key: { $in: [keyCode, keyCode.toLowerCase(), keyCode.toUpperCase()] } });
}

export async function createLicenseKey(input: { key: string; label?: string | null; maxUses: number; expiresAt?: Date | null }): Promise<LicenseKey> {
  const db = await requireDb();
  const now = new Date();
  const key: LicenseKey = {
    id: await nextId(db, "licenseKeys"),
    key: input.key,
    label: input.label ?? null,
    maxUses: input.maxUses,
    usedCount: 0,
    status: "unactivated",
    expiresAt: input.expiresAt ?? null,
    activatedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<LicenseKey>("licenseKeys").insertOne(key);
  return key;
}

export async function updateLicenseKey(id: number, input: { label?: string | null; maxUses?: number; expiresAt?: Date | null; status?: KeyStatus }): Promise<LicenseKey | null> {
  const db = await requireDb();
  const fields = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined));
  const result = await db.collection<LicenseKey>("licenseKeys").updateOne(
    { id, ...(input.maxUses === undefined ? {} : { usedCount: { $lte: input.maxUses } }) },
    { $set: { ...fields, updatedAt: new Date() } },
  );
  return result.matchedCount ? getLicenseKeyById(id) : null;
}

export async function unblacklistLicenseKey(id: number): Promise<LicenseKey | null> {
  const db = await requireDb();
  const current = await getLicenseKeyById(id);
  if (!current) return null;
  const status = getKeyStatus({ ...current, status: "unactivated" });
  await db.collection<LicenseKey>("licenseKeys").updateOne({ id }, { $set: { status, updatedAt: new Date() } });
  return getLicenseKeyById(id);
}

export async function resetKeyHwids(id: number): Promise<LicenseKey | null> {
  const db = await requireDb();
  return client!.withSession(session => session.withTransaction(async () => {
    const keys = db.collection<LicenseKey>("licenseKeys");
    const current = await keys.findOne({ id }, { session });
    if (!current) return null;
    await db.collection<KeyActivation>("keyActivations").deleteMany({ keyId: id }, { session });
    return keys.findOneAndUpdate({ id }, { $set: {
      usedCount: 0, status: getKeyStatus({ ...current, usedCount: 0 }), activatedAt: null, updatedAt: new Date(),
    } }, { session, returnDocument: "after" });
  }));
}

export async function deleteLicenseKey(id: number) {
  const db = await requireDb();
  await client!.withSession(session => session.withTransaction(async () => {
    await db.collection<LicenseKey>("licenseKeys").deleteOne({ id }, { session });
    await db.collection<KeyActivation>("keyActivations").deleteMany({ keyId: id }, { session });
  }));
}

export async function listKeyActivations(keyId?: number, limit = 100) {
  const db = await requireDb();
  const filter = keyId ? { keyId } : {};
  return db.collection<KeyActivation>("keyActivations").find(filter).sort({ createdAt: -1 }).limit(limit).toArray();
}

export async function getActivationByDevice(keyId: number, deviceId: string) {
  const db = await requireDb();
  return db.collection<KeyActivation>("keyActivations").findOne({ keyId, fingerprint: deviceId });
}

export async function touchActivation(id: number) {
  const db = await requireDb();
  await db.collection<KeyActivation>("keyActivations").updateOne({ id }, { $set: { lastSeenAt: new Date() } });
}

export async function activateLicenseKey(input: { key: string; fingerprint: string; ipAddress?: string | null; userAgent?: string | null }) {
  const db = await requireDb();
  return client!.withSession(session => session.withTransaction(async () => {
    const keys = db.collection<LicenseKey>("licenseKeys");
    const activations = db.collection<KeyActivation>("keyActivations");
    const key = await keys.findOne({ key: { $in: [input.key, input.key.toUpperCase()] } }, { session });
    if (!key) return { ok: false as const, reason: "invalid" as const };
    const currentStatus = getKeyStatus(key);
    if (currentStatus === "revoked" || currentStatus === "expired") return { ok: false as const, reason: currentStatus };
    const existing = await activations.findOne({ keyId: key.id, fingerprint: input.fingerprint }, { session });
    if (existing) return { ok: true as const, reason: "already_active" as const, key, activation: existing };
    if (currentStatus === "exhausted") return { ok: false as const, reason: "exhausted" as const };
    const now = new Date();
    const updated = await keys.findOneAndUpdate(
      { id: key.id, status: { $ne: "revoked" }, $expr: { $lt: ["$usedCount", "$maxUses"] }, $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
      { $inc: { usedCount: 1 }, $set: { status: key.usedCount + 1 >= key.maxUses ? "exhausted" : "active", activatedAt: key.activatedAt ?? now, updatedAt: now } },
      { session, returnDocument: "after" },
    );
    if (!updated) return { ok: false as const, reason: "expired" as const };
    const activation: KeyActivation = {
      id: await nextId(db, "keyActivations", session),
      keyId: key.id, fingerprint: input.fingerprint,
      ipAddress: input.ipAddress?.slice(0, 160) ?? null, userAgent: input.userAgent?.slice(0, 512) ?? null,
      createdAt: now,
    };
    await activations.insertOne(activation, { session });
    return { ok: true as const, reason: "activated" as const, key: updated, activationId: activation.id };
  }));
}

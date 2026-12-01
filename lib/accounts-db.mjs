import pg from "pg";
import { DELETE_ACCOUNT_SQL, EXPIRED_TOKEN_SQL, consentRecord, limitSignInRequest, limitSubjectHash, newsletterOptIn, normalizeEmail } from "./auth-account.mjs";
import { consumeBotLimit } from "./bot-limit.mjs";

let pool = null;

export function getPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;
  if (!pool) pool = new pg.Pool({ connectionString, max: 1 });
  return pool;
}

export async function readNewsletterOptIn(userId) {
  const db = getPool();
  if (!db || userId == null || userId === "") return false;
  try {
    const result = await db.query("select newsletter_opt_in from users where id = $1", [userId]);
    return newsletterOptIn(result.rows[0] && result.rows[0].newsletter_opt_in);
  } catch {
    return false;
  }
}

export async function writeNewsletterOptIn(userId, optIn, now = Date.now()) {
  const db = getPool();
  if (!db || userId == null || userId === "") return false;
  const record = consentRecord(optIn === true, now);
  await db.query(
    "update users set newsletter_opt_in = $2, newsletter_consent_at = $3, newsletter_consent_version = $4 where id = $1",
    [userId, record.newsletter_opt_in, record.newsletter_consent_at, record.newsletter_consent_version],
  );
  return true;
}

export function dbBotStore(db) {
  return {
    async prune(kind, cutoffMs) {
      await db.query("delete from sign_in_limits where kind = $1 and requested_at <= $2", [kind, new Date(cutoffMs)]);
    },
    async count(kind, hash, cutoffMs) {
      const result = await db.query(
        "select count(*)::int as n from sign_in_limits where kind = $1 and subject_hash = $2 and requested_at > $3",
        [kind, hash, new Date(cutoffMs)],
      );
      return result.rows[0].n;
    },
    async insert(kind, hash, at) {
      await db.query(
        "insert into sign_in_limits (kind, subject_hash, requested_at) values ($1, $2, $3)",
        [kind, hash, new Date(at)],
      );
    },
  };
}

export function dbLimitStore(db) {
  return {
    async prune(cutoffMs) {
      await db.query("delete from sign_in_limits where requested_at <= $1", [new Date(cutoffMs)]);
    },
    async count(kind, hash, cutoffMs) {
      const result = await db.query(
        "select count(*)::int as n from sign_in_limits where kind = $1 and subject_hash = $2 and requested_at > $3",
        [kind, hash, new Date(cutoffMs)],
      );
      return result.rows[0].n;
    },
    async insert(kind, hash, at) {
      await db.query(
        "insert into sign_in_limits (kind, subject_hash, requested_at) values ($1, $2, $3)",
        [kind, hash, new Date(at)],
      );
    },
  };
}

export async function withDbTransaction(db, run, { lock = false, lockName = "politidex-sign-in-limit" } = {}) {
  const client = await db.connect();
  try {
    await client.query("begin");
    if (lock) await client.query("select pg_advisory_xact_lock(hashtext($1))", [lockName]);
    const result = await run(client);
    await client.query("commit");
    return result;
  } catch (error) {
    try { await client.query("rollback"); } catch { /* the connection already failed */ }
    throw error;
  } finally {
    client.release();
  }
}

export async function consumeDbSignInLimit({ email, ip, now = Date.now(), request } = {}) {
  const db = getPool();
  const secret = process.env.AUTH_SECRET;
  if (!db || !secret) return { ok: false, reason: "ip" };
  const carried = request || { headers: { get(name) { return name === "x-real-ip" ? ip : null; } } };
  try {
    return await withDbTransaction(db, (client) => limitSignInRequest(carried, {
      store: dbLimitStore(client),
      secret,
      email,
      now,
    }), { lock: true });
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

export async function allowSignInEmail({ request, email, now } = {}) {
  return consumeDbSignInLimit({ request, email, now });
}

export async function consumeDbBotLimit({ ip, kind, limit, now = Date.now(), secret } = {}) {
  const db = getPool();
  const key = secret || process.env.AUTH_SECRET;
  if (!db || !key) return { ok: false, reason: "unavailable" };
  try {
    return await withDbTransaction(db, (client) => consumeBotLimit(dbBotStore(client), {
      ip,
      secret: key,
      kind,
      limit,
      now,
    }), { lock: true, lockName: "politidex-request-limit" });
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

export async function deleteAccount(userId, email) {
  const db = getPool();
  if (!db || userId == null || userId === "" || !email) return false;
  const secret = process.env.AUTH_SECRET || "";
  const emailHash = secret ? limitSubjectHash(secret, "email", normalizeEmail(email)) : "";
  const values = [normalizeEmail(email), emailHash, userId];
  await withDbTransaction(db, async (client) => {
    for (const statement of DELETE_ACCOUNT_SQL) await client.query(statement, values);
  });
  return true;
}

export async function clearNewsletterById(userId) {
  const db = getPool();
  if (!db || !userId) return false;
  const record = consentRecord(false);
  const result = await db.query(
    "update users set newsletter_opt_in = $2, newsletter_consent_at = $3, newsletter_consent_version = $4 where id = $1",
    [userId, record.newsletter_opt_in, record.newsletter_consent_at, record.newsletter_consent_version],
  );
  return result.rowCount > 0;
}

export async function readTasteEntries(ipHash) {
  const db = getPool();
  if (!db || !ipHash) return [];
  await db.query("delete from taste_views where seen_at <= now() - interval '30 days'");
  const result = await db.query("select entry_hash from taste_views where ip_hash = $1", [ipHash]);
  return result.rows.map((row) => row.entry_hash);
}

export const TASTE_INSERT_SQL = "insert into taste_views (ip_hash, entry_hash, seen_at) values ($1, $2, now()) on conflict (ip_hash, entry_hash) do nothing";

export function newTasteHashes(existing, next) {
  const seen = new Set(existing || []);
  const fresh = [];
  for (const hash of next || []) {
    if (typeof hash !== "string" || seen.has(hash) || fresh.includes(hash)) continue;
    fresh.push(hash);
  }
  return fresh;
}

export async function writeTasteRows(db, ipHash, hashes, existing) {
  const fresh = newTasteHashes(existing, hashes);
  if (!db || !ipHash || !fresh.length) return fresh;
  for (const entryHash of fresh) await db.query(TASTE_INSERT_SQL, [ipHash, entryHash]);
  return fresh;
}

export async function writeTasteEntries(ipHash, hashes, existing) {
  const wrote = await writeTasteRows(getPool(), ipHash, hashes, existing);
  return wrote.length > 0;
}

export async function deleteExpiredAuthRows() {
  const db = getPool();
  if (!db) return false;
  for (const statement of EXPIRED_TOKEN_SQL) await db.query(statement);
  return true;
}

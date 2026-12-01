import pg from "pg";
import { DELETE_ACCOUNT_SQL, EXPIRED_TOKEN_SQL, consentRecord, consumeSignInLimit, limitSubjectHash, newsletterOptIn, normalizeEmail } from "./auth-account.mjs";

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

export async function consumeDbSignInLimit({ email, ip, now = Date.now() }) {
  const db = getPool();
  const secret = process.env.AUTH_SECRET;
  if (!db || !secret) return { ok: false, reason: "ip" };
  return consumeSignInLimit(dbLimitStore(db), { email, ip, now, secret });
}

export async function deleteAccount(userId, email) {
  const db = getPool();
  if (!db || userId == null || userId === "" || !email) return false;
  const secret = process.env.AUTH_SECRET || "";
  const emailHash = secret ? limitSubjectHash(secret, "email", normalizeEmail(email)) : "";
  const values = [normalizeEmail(email), emailHash, userId];
  for (const statement of DELETE_ACCOUNT_SQL) await db.query(statement, values);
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

export async function writeTasteEntries(ipHash, hashes) {
  const db = getPool();
  if (!db || !ipHash || !hashes) return false;
  for (const entryHash of hashes) {
    await db.query(
      "insert into taste_views (ip_hash, entry_hash, seen_at) values ($1, $2, now()) on conflict (ip_hash, entry_hash) do update set seen_at = now()",
      [ipHash, entryHash],
    );
  }
  return true;
}

export async function deleteExpiredAuthRows() {
  const db = getPool();
  if (!db) return false;
  for (const statement of EXPIRED_TOKEN_SQL) await db.query(statement);
  return true;
}

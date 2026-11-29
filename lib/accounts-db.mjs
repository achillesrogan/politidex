import pg from "pg";
import { newsletterOptIn } from "./auth-account.mjs";

let pool = null;

export function getPool() {
  const connectionString = process.env.DATABASE_URL || process.env.DATABASE_URL_UNPOOLED;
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

export async function writeNewsletterOptIn(userId, optIn) {
  const db = getPool();
  if (!db || userId == null || userId === "") return false;
  await db.query("update users set newsletter_opt_in = $2 where id = $1", [userId, optIn === true]);
  return true;
}

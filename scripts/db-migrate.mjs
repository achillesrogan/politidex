import { readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";

// Applies db/accounts.sql to the accounts database.
// Prefers the direct Neon URL so a pooler does not split the script.
// This script connects only when invoked. The build does not run it.

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("db:migrate needs DATABASE_URL_UNPOOLED or DATABASE_URL");
  process.exit(1);
}

const sql = readFileSync(path.join(process.cwd(), "db", "accounts.sql"), "utf8");
const client = new pg.Client({ connectionString: url });

function safeMessage(error) {
  return String((error && error.message) || "migration failed").replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted]");
}

try {
  await client.connect();
  await client.query("begin");
  await client.query(sql);
  await client.query("commit");
  console.log("db:migrate applied db/accounts.sql");
} catch (error) {
  try {
    await client.query("rollback");
  } catch {
    // The connection may already be closed.
  }
  console.error("db:migrate failed:", safeMessage(error));
  process.exit(1);
} finally {
  await client.end().catch(() => {});
}

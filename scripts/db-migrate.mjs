import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";

// Applies db/accounts.sql to the accounts database named by DATABASE_URL.
// Statements run one at a time. The build does not invoke this script.

export function sqlStatements(sql) {
  return String(sql)
    .split(";")
    .map((part) => part.replace(/--[^\n]*/g, "").trim())
    .filter(Boolean);
}

function safeMessage(error) {
  return String((error && error.message) || "migration failed").replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted]");
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("db:migrate needs DATABASE_URL");
    process.exit(1);
  }
  const sql = readFileSync(path.join(process.cwd(), "db", "accounts.sql"), "utf8");
  const client = new pg.Client({ connectionString: url });
  try {
    await client.connect();
    await client.query("begin");
    for (const statement of sqlStatements(sql)) await client.query(statement);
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
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invoked) await main();

import { pathToFileURL } from "node:url";
import path from "node:path";
import { deleteExpiredAuthRows } from "../lib/accounts-db.mjs";

// Deletes expired verification tokens, sessions, and sign-in limit rows.
// Schedule this once a day in the host scheduler when accounts are enabled.
// This repository does not register that schedule, and this script is not run by the build.

function safeMessage(error) {
  return String((error && error.message) || "cleanup failed").replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted]");
}

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("db:cleanup-tokens needs DATABASE_URL");
    process.exit(1);
  }
  try {
    const done = await deleteExpiredAuthRows();
    if (!done) process.exit(1);
    console.log("db:cleanup-tokens removed expired auth rows");
  } catch (error) {
    console.error("db:cleanup-tokens failed:", safeMessage(error));
    process.exit(1);
  }
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invoked) await main();

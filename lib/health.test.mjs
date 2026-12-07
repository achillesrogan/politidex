import assert from "node:assert/strict";
import test from "node:test";
import { healthHeaders, healthStatus } from "./health.mjs";

test("health reports status only", () => {
  const body = healthStatus();
  assert.deepEqual(Object.keys(body), ["status"]);
  assert.equal(body.status, "ok");
  const headers = healthHeaders();
  assert.equal(headers["x-robots-tag"], "noindex, nofollow");
  assert.equal(headers["cache-control"], "no-store");
  const packed = JSON.stringify(body) + JSON.stringify(headers);
  assert.equal(/postgres|secret|api_key|password|token/i.test(packed), false);
});

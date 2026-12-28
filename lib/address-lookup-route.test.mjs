import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";

register(new URL("../scripts/route-test-hook.mjs", import.meta.url));

const route = await import("../app/api/geo/address-lookup/route.ts");

const SECRET_ADDRESS = "123 Main St, Houston, TX 77008";

function jsonRequest(body, method = "POST") {
  return new Request("https://www.politidex.icu/api/geo/address-lookup", {
    method,
    headers: { "content-type": "application/json", "x-real-ip": "203.0.113.10" },
    body: method === "GET" ? undefined : JSON.stringify(body),
  });
}

async function readBody(response) {
  const text = await response.text();
  return { text, json: text ? JSON.parse(text) : null };
}

test("GET /api/geo/address-lookup is rejected with 405 and no-store", async () => {
  const response = await route.GET();
  assert.equal(response.status, 405);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("allow"), "POST");
  const { text } = await readBody(response);
  assert.equal(text.includes(SECRET_ADDRESS), false);
});

test("POST /api/geo/address-lookup validates input without echoing the address", async () => {
  const empty = await route.POST(jsonRequest({ address: "   " }));
  assert.equal(empty.status, 400);
  assert.equal(empty.headers.get("cache-control"), "private, no-store");
  const emptyBody = await readBody(empty);
  assert.equal(emptyBody.json.error, "invalid address");

  const zipOnly = await route.POST(jsonRequest({ address: "77008" }));
  assert.equal(zipOnly.status, 400);
  const zipBody = await readBody(zipOnly);
  assert.equal(zipBody.text.includes("77008"), false);

  const tooLong = await route.POST(jsonRequest({ address: "A".repeat(201) }));
  assert.equal(tooLong.status, 400);

  const controlled = await route.POST(jsonRequest({ address: SECRET_ADDRESS + "\n" }));
  assert.equal(controlled.status, 400);
  const controlledBody = await readBody(controlled);
  assert.equal(controlledBody.text.includes(SECRET_ADDRESS), false);

  const badJson = await route.POST(new Request("https://www.politidex.icu/api/geo/address-lookup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{",
  }));
  assert.equal(badJson.status, 400);
});

test("POST /api/geo/address-lookup returns parsed geography and never echoes the street address", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.match(String(url), /^https:\/\/geocoding\.geo\.census\.gov\/geocoder\/geographies\/onelineaddress\?/);
    assert.match(String(url), /benchmark=Public_AR_Current/);
    return new Response(JSON.stringify({
      result: {
        addressMatches: [{
          matchedAddress: "123 MAIN ST, HOUSTON, TX, 77008",
          addressComponents: { zip: "77008", state: "TX" },
          geographies: {
            States: [{ STATE: "48", STUSAB: "TX" }],
            Counties: [{ GEOID: "48201", NAME: "Harris County", COUNTY: "201", STATE: "48" }],
            "Incorporated Places": [{ GEOID: "4835000", NAME: "Houston city", PLACE: "35000", STATE: "48" }],
            "119th Congressional Districts": [{ CD119: "18" }],
            "State Legislative Districts - Upper": [{ SLDU: "015" }],
            "State Legislative Districts - Lower": [{ SLDL: "145" }],
          },
        }],
      },
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const response = await route.POST(jsonRequest({ address: SECRET_ADDRESS }));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    const { text, json } = await readBody(response);
    assert.equal(json.matched, true);
    assert.equal(json.congressionalDistrict, "TX-18");
    assert.equal(json.stateSenateDistrict, "15");
    assert.equal(json.stateHouseDistrict, "145");
    assert.equal(json.countyFips, "48201");
    assert.equal(json.placeFips, "4835000");
    assert.equal(json.zip, "77008");
    assert.equal(json.source, "U.S. Census Bureau Geocoder");
    assert.equal(text.includes(SECRET_ADDRESS), false);
    assert.equal(text.includes("MAIN ST"), false);
    assert.equal(text.includes("123 MAIN"), false);
  } finally {
    globalThis.fetch = original;
  }
});

test("POST /api/geo/address-lookup hides upstream failures and still omits the address", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("network down for " + SECRET_ADDRESS);
  };
  try {
    const response = await route.POST(jsonRequest({ address: SECRET_ADDRESS }));
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    const { text, json } = await readBody(response);
    assert.equal(json.matched, false);
    assert.equal(json.zip, "77008");
    assert.equal(json.error, "unavailable");
    assert.equal(text.includes(SECRET_ADDRESS), false);
    assert.equal(text.includes("network down"), false);
  } finally {
    globalThis.fetch = original;
  }
});

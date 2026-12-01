import assert from "node:assert/strict";
import { test } from "node:test";
import { assertWithinCap, formatUsdg, parseUsdg } from "../src/amount.js";
import { pickService } from "../src/terms.js";
import type { ListedService } from "../src/types.js";

test("parseUsdg handles 6 decimal USDG amounts", () => {
  assert.equal(parseUsdg("0.01"), 10_000n);
  assert.equal(parseUsdg("1"), 1_000_000n);
  assert.equal(parseUsdg("1.000000"), 1_000_000n);
  assert.equal(parseUsdg("0.000001"), 1n);
  assert.equal(formatUsdg(10_000n), "0.01");
  assert.equal(formatUsdg(1_000_000n), "1");
});

test("parseUsdg rejects more than 6 decimals or junk", () => {
  assert.throws(() => parseUsdg("0.0000001"), /invalid USDG amount/);
  assert.throws(() => parseUsdg("-1"), /invalid USDG amount/);
  assert.throws(() => parseUsdg("1.0.0"), /invalid USDG amount/);
  assert.throws(() => parseUsdg("foo"), /invalid USDG amount/);
});

test("assertWithinCap allows a price at or under the cap", () => {
  assert.doesNotThrow(() => assertWithinCap("0.01", "1"));
  assert.doesNotThrow(() => assertWithinCap("1", "1"));
});

test("assertWithinCap rejects a price above the cap", () => {
  assert.throws(
    () => assertWithinCap("1.01", "1"),
    /above the spend cap of 1 USDG/,
  );
});

const services: ListedService[] = [
  {
    id: "expensive",
    name: "Expensive",
    endpoint: "https://example.test/expensive",
    price: "2",
    wallet: "0x198c5C93259BEacd55862B8bEA0474a78441f995",
    active: true,
  },
  {
    id: "ed1bd215",
    name: "Stoa trade brief (example)",
    endpoint: "https://stoadex.com/api/v1/services/example/brief",
    price: "0.01",
    wallet: "0x198c5C93259BEacd55862B8bEA0474a78441f995",
    active: true,
  },
  {
    id: "paused",
    name: "Paused",
    endpoint: "https://example.test/paused",
    price: "0.01",
    wallet: "0x198c5C93259BEacd55862B8bEA0474a78441f995",
    active: false,
  },
];

test("pickService returns the cheapest active service under the cap", () => {
  const picked = pickService(services, { capUsdg: "1" });
  assert.equal(picked.id, "ed1bd215");
});

test("pickService honors an explicit service id when it is active", () => {
  const picked = pickService(services, { serviceId: "ed1bd215", capUsdg: "1" });
  assert.equal(picked.id, "ed1bd215");
});

test("pickService refuses a missing or inactive explicit id", () => {
  assert.throws(
    () => pickService(services, { serviceId: "paused", capUsdg: "1" }),
    /not in the active list/,
  );
  assert.throws(
    () => pickService(services, { serviceId: "missing", capUsdg: "1" }),
    /not in the active list/,
  );
});

test("pickService refuses when nothing is under the cap", () => {
  assert.throws(
    () => pickService(services.filter((s) => s.id === "expensive"), { capUsdg: "1" }),
    /no active service is priced at or under/,
  );
});

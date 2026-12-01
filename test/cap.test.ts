import assert from "node:assert/strict";
import { test } from "node:test";
import { assertGasCost, assertLiveUsdgSpend, assertWithinCap, formatEth, formatUsdg, minCap, parseEth, parseUsdg } from "../src/amount.js";
import { LIVE_USDG_SPEND_CAP, RELAYER_GAS_CAP_ETH } from "../src/constants.js";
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

test("parseEth handles the relayer gas cap", () => {
  assert.equal(parseEth("0.00005"), 50_000_000_000_000n);
  assert.equal(formatEth(50_000_000_000_000n), "0.00005");
  assert.equal(parseEth("1"), 10n ** 18n);
});

test("the live USDG hard cap is 0.01 and cannot be raised by a higher config cap", () => {
  assert.doesNotThrow(() => assertLiveUsdgSpend("0.01", "1", LIVE_USDG_SPEND_CAP));
  assert.doesNotThrow(() => assertLiveUsdgSpend("0.01", "0.01", LIVE_USDG_SPEND_CAP));
  assert.throws(
    () => assertLiveUsdgSpend("0.010001", "1", LIVE_USDG_SPEND_CAP),
    /above the live spend cap of 0.01 USDG/,
  );
  assert.throws(
    () => assertLiveUsdgSpend("0.01", "0.009", LIVE_USDG_SPEND_CAP),
    /above the live spend cap of 0.009 USDG/,
  );
  assert.equal(minCap(parseUsdg("1"), parseUsdg(LIVE_USDG_SPEND_CAP)), parseUsdg("0.01"));
});

test("assertGasCost allows an estimate at or under the cap and the relayer balance", () => {
  const cap = parseEth(RELAYER_GAS_CAP_ETH);
  assert.doesNotThrow(() =>
    assertGasCost({ estimatedCostWei: cap, capWei: cap, balanceWei: cap }),
  );
  assert.doesNotThrow(() =>
    assertGasCost({
      estimatedCostWei: parseEth("0.00004"),
      capWei: cap,
      balanceWei: parseEth("0.00005"),
    }),
  );
});

test("assertGasCost aborts when the estimate exceeds the 0.00005 ETH cap", () => {
  assert.throws(
    () =>
      assertGasCost({
        estimatedCostWei: parseEth("0.000050001"),
        capWei: parseEth(RELAYER_GAS_CAP_ETH),
        balanceWei: parseEth("1"),
      }),
    /exceeds the cap of 0.00005 ETH/,
  );
});

test("assertGasCost aborts when the estimate exceeds the relayer ETH balance", () => {
  assert.throws(
    () =>
      assertGasCost({
        estimatedCostWei: parseEth("0.00004"),
        capWei: parseEth(RELAYER_GAS_CAP_ETH),
        balanceWei: parseEth("0.00003"),
      }),
    /exceeds the relayer balance of 0.00003 ETH/,
  );
});

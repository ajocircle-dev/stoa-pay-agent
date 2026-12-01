import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { fillPayHeader, parseX402Terms, termsFromCall, termsFromPaymentRequired } from "../src/terms.js";
import type { CallResponse, PaymentRequiredBody, X402Terms } from "../src/types.js";

const here = dirname(fileURLToPath(import.meta.url));
const call = JSON.parse(readFileSync(join(here, "fixtures/call-ed1bd215.json"), "utf8")) as CallResponse;
const paymentRequired = JSON.parse(
  readFileSync(join(here, "fixtures/payment-required.json"), "utf8"),
) as PaymentRequiredBody;

test("termsFromCall parses a live-shaped /call response", () => {
  const terms = termsFromCall(call);
  assert.equal(terms.serviceId, "ed1bd215");
  assert.equal(terms.priceUsdg, "0.01");
  assert.equal(terms.priceAtomic, 10_000n);
  assert.equal(terms.payId, "e691d94a92ccd4ff");
  assert.equal(terms.payTo, "0x198c5C93259BEacd55862B8bEA0474a78441f995");
  assert.equal(terms.asset, "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168");
  assert.equal(terms.network, "eip155:4663");
  assert.equal(terms.nonce, "0x9417bd7855de5efd595e7da6669cc559ef2fc58dc8f771b1eff5368ed62385f5");
  assert.match(terms.headerTemplate, /^stoa3009:ed1bd215:e691d94a92ccd4ff:127294033:/);
});

test("termsFromPaymentRequired parses a 402 accepts entry", () => {
  const terms = termsFromPaymentRequired(paymentRequired, {
    serviceId: "ed1bd215",
    name: "Stoa trade brief (example)",
    endpoint: "https://stoadex.com/api/v1/services/example/brief",
  });
  assert.equal(terms.serviceId, "ed1bd215");
  assert.equal(terms.priceUsdg, "0.01");
  assert.equal(terms.payId, "e691d94a92ccd4ff");
});

test("parseX402Terms rejects a wrong chain, asset, or domain", () => {
  const badChain = structuredClone(call.x402) as X402Terms;
  badChain.network = "eip155:1";
  assert.throws(() => parseX402Terms(badChain), /unexpected network/);

  const badAsset = structuredClone(call.x402) as X402Terms;
  badAsset.asset = "0x0000000000000000000000000000000000000001";
  assert.throws(() => parseX402Terms(badAsset), /unexpected asset/);

  const badDomain = structuredClone(call.x402) as X402Terms;
  badDomain.sign.domain.name = "USD Coin";
  assert.throws(() => parseX402Terms(badDomain), /unexpected EIP-712 domain/);
});

test("fillPayHeader substitutes the payer into the stoa3009 template", () => {
  const terms = termsFromCall(call);
  const payer = "0x1111111111111111111111111111111111111111" as const;
  assert.equal(
    fillPayHeader(terms.headerTemplate, payer),
    "stoa3009:ed1bd215:e691d94a92ccd4ff:127294033:0x1111111111111111111111111111111111111111",
  );
});

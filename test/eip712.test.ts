import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { hashTypedData } from "viem";
import { buildTypedData, typedDataForJson } from "../src/eip712.js";
import { termsFromCall } from "../src/terms.js";
import type { CallResponse } from "../src/types.js";

const here = dirname(fileURLToPath(import.meta.url));
const call = JSON.parse(readFileSync(join(here, "fixtures/call-ed1bd215.json"), "utf8")) as CallResponse;
const terms = termsFromCall(call);
const payer = "0x1111111111111111111111111111111111111111";
const now = 1_764_000_000;

test("buildTypedData fills from, validBefore, and the Stoa nonce without signing", () => {
  const typed = buildTypedData({ terms, payer, nowSeconds: now });
  assert.equal(typed.domain.name, "Global Dollar");
  assert.equal(typed.domain.version, "1");
  assert.equal(typed.domain.chainId, 4663);
  assert.equal(typed.domain.verifyingContract, "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168");
  assert.equal(typed.primaryType, "TransferWithAuthorization");
  assert.equal(typed.message.from, "0x1111111111111111111111111111111111111111");
  assert.equal(typed.message.to, "0x198c5C93259BEacd55862B8bEA0474a78441f995");
  assert.equal(typed.message.value, 10_000n);
  assert.equal(typed.message.validAfter, 0n);
  assert.equal(typed.message.validBefore, BigInt(now + 3600));
  assert.equal(typed.message.nonce, terms.nonce);
});

test("buildTypedData rejects a validBefore past the one-hour window", () => {
  assert.throws(
    () => buildTypedData({ terms, payer, nowSeconds: now, validBefore: now + 3601 }),
    /at most 3600 seconds ahead/,
  );
});

test("typed data hashes stably and is not a signature", () => {
  const typed = buildTypedData({ terms, payer, nowSeconds: now });
  const hash = hashTypedData(typed);
  assert.match(hash, /^0x[0-9a-f]{64}$/);
  assert.equal(hashTypedData(typed), hash);
  const json = typedDataForJson(typed);
  assert.equal(json.message.value, "10000");
  assert.equal(json.message.validBefore, String(now + 3600));
  assert.notEqual(hash.length, 132); // a secp256k1 signature is 65 bytes, this is only a digest
});

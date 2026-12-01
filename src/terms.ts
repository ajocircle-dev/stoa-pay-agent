import { getAddress, isAddress, isHex } from "viem";
import { formatUsdg, parseUsdg } from "./amount.js";
import {
  CHAIN_ID,
  NETWORK,
  USDG_ADDRESS,
  USDG_NAME,
  USDG_VERSION,
} from "./constants.js";
import type { CallResponse, ListedService, ParsedTerms, PaymentRequiredBody, X402Terms } from "./types.js";

function requireNonce(value: string): `0x${string}` {
  if (!isHex(value) || value.length !== 66) {
    throw new Error(`invalid EIP-3009 nonce: ${value}`);
  }
  return value.toLowerCase() as `0x${string}`;
}

function requireAddress(value: string, label: string): `0x${string}` {
  if (!isAddress(value)) {
    throw new Error(`invalid ${label}: ${value}`);
  }
  return getAddress(value);
}

export function parseX402Terms(x402: X402Terms): void {
  if (x402.scheme !== "exact") {
    throw new Error(`unsupported x402 scheme: ${x402.scheme}`);
  }
  if (x402.network !== NETWORK) {
    throw new Error(`unexpected network ${x402.network}, expected ${NETWORK}`);
  }
  const asset = requireAddress(x402.asset, "asset");
  if (asset.toLowerCase() !== USDG_ADDRESS.toLowerCase()) {
    throw new Error(`unexpected asset ${asset}, expected USDG ${USDG_ADDRESS}`);
  }
  requireAddress(x402.payTo, "payTo");
  requireNonce(x402.nonce);
  if (x402.sign.primaryType !== "TransferWithAuthorization") {
    throw new Error(`unexpected primary type: ${x402.sign.primaryType}`);
  }
  const domain = x402.sign.domain;
  if (domain.name !== USDG_NAME || domain.version !== USDG_VERSION) {
    throw new Error(
      `unexpected EIP-712 domain ${domain.name} v${domain.version}, expected ${USDG_NAME} v${USDG_VERSION}`,
    );
  }
  if (domain.chainId !== CHAIN_ID) {
    throw new Error(`unexpected chainId ${domain.chainId}, expected ${CHAIN_ID}`);
  }
  const verifying = requireAddress(domain.verifyingContract, "verifyingContract");
  if (verifying.toLowerCase() !== USDG_ADDRESS.toLowerCase()) {
    throw new Error(`verifyingContract is not USDG: ${verifying}`);
  }
  const message = x402.sign.message;
  if (requireAddress(message.to, "message.to").toLowerCase() !== requireAddress(x402.payTo, "payTo").toLowerCase()) {
    throw new Error("x402 message.to does not match payTo");
  }
  if (message.nonce.toLowerCase() !== x402.nonce.toLowerCase()) {
    throw new Error("x402 message.nonce does not match the top-level nonce");
  }
  if (message.value !== x402.maxAmountRequired) {
    throw new Error("x402 message.value does not match maxAmountRequired");
  }
  if (BigInt(x402.maxAmountRequired) <= 0n) {
    throw new Error("maxAmountRequired must be greater than 0");
  }
}

export function termsFromCall(call: CallResponse): ParsedTerms {
  if (!call.x402) {
    throw new Error("call response is missing the x402 block");
  }
  parseX402Terms(call.x402);
  const priceAtomic = BigInt(call.x402.maxAmountRequired);
  const listedPrice = parseUsdg(call.service.price);
  if (listedPrice !== priceAtomic) {
    throw new Error(
      `listed price ${call.service.price} USDG does not match maxAmountRequired ${call.x402.maxAmountRequired}`,
    );
  }
  const headerTemplate = call.x402.header?.["X-Stoa-Pay"];
  if (!headerTemplate || !headerTemplate.startsWith("stoa3009:")) {
    throw new Error("call response is missing the stoa3009 header template");
  }
  return {
    serviceId: call.service.id,
    serviceName: call.service.name,
    endpoint: call.service.endpoint,
    priceUsdg: formatUsdg(priceAtomic),
    priceAtomic,
    payId: call.pay.id,
    payBlock: call.pay.block,
    payTo: getAddress(call.x402.payTo),
    asset: getAddress(call.x402.asset),
    network: call.x402.network,
    nonce: requireNonce(call.x402.nonce),
    maxTimeoutSeconds: call.x402.maxTimeoutSeconds,
    headerTemplate,
    x402: call.x402,
    relayerNote:
      call.x402.submit ??
      "A relayer or the agent's runner submits USDG.transferWithAuthorization and pays ETH gas. Stoa never submits or holds funds.",
  };
}

export function termsFromPaymentRequired(body: PaymentRequiredBody, fallback?: { serviceId?: string; endpoint?: string; name?: string }): ParsedTerms {
  const x402 = body.accepts?.[0];
  if (!x402) {
    throw new Error("402 body has no x402 accepts entry");
  }
  parseX402Terms(x402);
  const priceAtomic = BigInt(x402.maxAmountRequired);
  const headerTemplate = x402.header?.["X-Stoa-Pay"];
  if (!headerTemplate || !headerTemplate.startsWith("stoa3009:")) {
    throw new Error("402 body is missing the stoa3009 header template");
  }
  const parts = headerTemplate.split(":");
  const serviceId = fallback?.serviceId ?? parts[1];
  const payId = parts[2] ?? "";
  const payBlock = Number(parts[3] ?? 0);
  if (!serviceId) {
    throw new Error("could not read a service id from the 402 header");
  }
  const priceLabel = body.price?.replace(/\s*USDG$/i, "").trim();
  if (priceLabel && parseUsdg(priceLabel) !== priceAtomic) {
    throw new Error(`402 price ${body.price} does not match maxAmountRequired ${x402.maxAmountRequired}`);
  }
  return {
    serviceId,
    serviceName: fallback?.name ?? serviceId,
    endpoint: fallback?.endpoint ?? x402.resource,
    priceUsdg: formatUsdg(priceAtomic),
    priceAtomic,
    payId,
    payBlock: Number.isFinite(payBlock) ? payBlock : 0,
    payTo: getAddress(x402.payTo),
    asset: getAddress(x402.asset),
    network: x402.network,
    nonce: requireNonce(x402.nonce),
    maxTimeoutSeconds: x402.maxTimeoutSeconds,
    headerTemplate,
    x402,
    relayerNote:
      x402.submit ??
      "A relayer or the agent's runner submits USDG.transferWithAuthorization and pays ETH gas. Stoa never submits or holds funds.",
  };
}

export function pickService(
  services: ListedService[],
  opts: { serviceId?: string; capUsdg: string },
): ListedService {
  const active = services.filter((s) => s.active !== false);
  if (opts.serviceId) {
    const found = active.find((s) => s.id === opts.serviceId);
    if (!found) {
      throw new Error(`service ${opts.serviceId} is not in the active list`);
    }
    return found;
  }
  const underCap = active
    .filter((s) => {
      try {
        return parseUsdg(s.price) <= parseUsdg(opts.capUsdg);
      } catch {
        return false;
      }
    })
    .sort((a, b) => {
      const cmp = parseUsdg(a.price) - parseUsdg(b.price);
      if (cmp < 0n) return -1;
      if (cmp > 0n) return 1;
      return a.id.localeCompare(b.id);
    });
  if (underCap.length === 0) {
    throw new Error(`no active service is priced at or under the ${opts.capUsdg} USDG cap`);
  }
  return underCap[0];
}

export function fillPayHeader(template: string, payer: `0x${string}`): string {
  return template
    .replace("<payer address>", payer)
    .replace("<payer>", payer)
    .replace(/:\s*$/, `:${payer}`);
}

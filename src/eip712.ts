import { getAddress, isAddress } from "viem";
import { DEFAULT_VALIDITY_SECONDS, TRANSFER_WITH_AUTHORIZATION_TYPES, USDG_ADDRESS } from "./constants.js";
import type { ParsedTerms, TypedAuthorization } from "./types.js";

export type BuildTypedDataInput = {
  terms: ParsedTerms;
  payer: string;
  nowSeconds?: number;
  validBefore?: number;
};

export function buildTypedData(input: BuildTypedDataInput): TypedAuthorization {
  if (!isAddress(input.payer)) {
    throw new Error(`invalid payer address: ${input.payer}`);
  }
  const payer = getAddress(input.payer);
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const maxWindow = input.terms.maxTimeoutSeconds || DEFAULT_VALIDITY_SECONDS;
  const validBefore = input.validBefore ?? now + maxWindow;
  if (validBefore <= now) {
    throw new Error("validBefore must be in the future");
  }
  if (validBefore > now + maxWindow) {
    throw new Error(`validBefore must be at most ${maxWindow} seconds ahead`);
  }
  const domain = input.terms.x402.sign.domain;
  return {
    domain: {
      name: domain.name,
      version: domain.version,
      chainId: domain.chainId,
      verifyingContract: getAddress(domain.verifyingContract ?? USDG_ADDRESS),
    },
    types: TRANSFER_WITH_AUTHORIZATION_TYPES,
    primaryType: "TransferWithAuthorization",
    message: {
      from: payer,
      to: getAddress(input.terms.payTo),
      value: input.terms.priceAtomic,
      validAfter: 0n,
      validBefore: BigInt(validBefore),
      nonce: input.terms.nonce,
    },
  };
}

export function typedDataForJson(data: TypedAuthorization) {
  return {
    domain: data.domain,
    types: data.types,
    primaryType: data.primaryType,
    message: {
      from: data.message.from,
      to: data.message.to,
      value: data.message.value.toString(),
      validAfter: data.message.validAfter.toString(),
      validBefore: data.message.validBefore.toString(),
      nonce: data.message.nonce,
    },
  };
}

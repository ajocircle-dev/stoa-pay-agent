import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getAddress, isAddress, isHex } from "viem";
import {
  DEFAULT_API_BASE,
  DEFAULT_RPC,
  DEFAULT_SPEND_CAP_USDG,
  LIVE_USDG_SPEND_CAP,
  RELAYER_GAS_CAP_ETH,
} from "./constants.js";
import { minCap, parseEth, parseUsdg, formatEth, formatUsdg } from "./amount.js";

export type AppConfig = {
  apiBase: string;
  rpcUrl: string;
  spendCapUsdg: string;
  liveUsdgCap: string;
  relayerGasCapEth: string;
  serviceId?: string;
  serviceToken?: string;
  payerAddress?: `0x${string}`;
  walletFile?: string;
  relayerAddress?: `0x${string}`;
  relayerKeyFile?: string;
  send: boolean;
  allowMainnetPay: boolean;
};

function envFlag(name: string): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

function optionalAddress(raw: string | undefined): `0x${string}` | undefined {
  if (!raw) return undefined;
  if (!isAddress(raw)) {
    throw new Error(`invalid address in ${raw}`);
  }
  return getAddress(raw);
}

function loweredEthCap(raw: string | undefined): string {
  const requested = raw?.trim() ? parseEth(raw.trim()) : parseEth(RELAYER_GAS_CAP_ETH);
  const hard = parseEth(RELAYER_GAS_CAP_ETH);
  return formatEth(minCap(requested, hard));
}

function loweredUsdgCap(raw: string | undefined): string {
  const requested = raw?.trim() ? parseUsdg(raw.trim()) : parseUsdg(LIVE_USDG_SPEND_CAP);
  const hard = parseUsdg(LIVE_USDG_SPEND_CAP);
  return formatUsdg(minCap(requested, hard));
}

export function loadConfig(): AppConfig {
  return {
    apiBase: (process.env.STOA_API_BASE ?? DEFAULT_API_BASE).replace(/\/$/, ""),
    rpcUrl: process.env.ROBINHOOD_RPC ?? DEFAULT_RPC,
    spendCapUsdg: process.env.SPEND_CAP_USDG ?? DEFAULT_SPEND_CAP_USDG,
    liveUsdgCap: loweredUsdgCap(process.env.SPEND_CAP_USDG ?? LIVE_USDG_SPEND_CAP),
    relayerGasCapEth: loweredEthCap(process.env.RELAYER_GAS_CAP_ETH),
    serviceId: process.env.SERVICE_ID?.trim() || undefined,
    serviceToken: process.env.SERVICE_TOKEN?.trim() || undefined,
    payerAddress: optionalAddress(process.env.PAYER_ADDRESS),
    walletFile: process.env.WALLET_FILE?.trim() || undefined,
    relayerAddress: optionalAddress(process.env.RELAYER_ADDRESS),
    relayerKeyFile: process.env.RELAYER_KEY_FILE?.trim() || undefined,
    send: envFlag("SEND"),
    allowMainnetPay: envFlag("ALLOW_MAINNET_PAY"),
  };
}

export function readPrivateKeyFile(path: string): `0x${string}` {
  const resolved = resolve(path);
  if (!existsSync(resolved)) {
    throw new Error(`key file not found: ${resolved}`);
  }
  const raw = readFileSync(resolved, "utf8").trim();
  const key = raw.startsWith("0x") ? raw : `0x${raw}`;
  if (!isHex(key) || key.length !== 66) {
    throw new Error(`key file ${resolved} is not a 32-byte hex key`);
  }
  return key as `0x${string}`;
}

export function livePayAllowed(config: AppConfig): boolean {
  return config.send && config.allowMainnetPay;
}

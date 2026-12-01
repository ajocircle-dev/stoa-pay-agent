import { getAddress, isAddress } from "viem";
import { assertWithinCap } from "./amount.js";
import { StoaClient } from "./client.js";
import type { AppConfig } from "./config.js";
import { livePayAllowed } from "./config.js";
import { buildTypedData, typedDataForJson } from "./eip712.js";
import { fillPayHeader, pickService, termsFromCall } from "./terms.js";
import type { Receipt } from "./types.js";

export type RunOptions = {
  config: AppConfig;
  payer?: string;
  serviceId?: string;
  dryRun?: boolean;
  nowSeconds?: number;
};

function payerFrom(opts: RunOptions): `0x${string}` | null {
  const raw = opts.payer ?? opts.config.payerAddress;
  if (!raw) return null;
  if (!isAddress(raw)) {
    throw new Error(`invalid payer address: ${raw}`);
  }
  return getAddress(raw);
}

export async function previewGaslessPayment(opts: RunOptions): Promise<Receipt> {
  const config = opts.config;
  const client = new StoaClient(config.apiBase);
  const listed = await client.listServices();
  const service = pickService(listed.services ?? [], {
    serviceId: opts.serviceId ?? config.serviceId,
    capUsdg: config.spendCapUsdg,
  });
  assertWithinCap(service.price, config.spendCapUsdg);
  const call = await client.getCall(service.id);
  const terms = termsFromCall(call);
  assertWithinCap(terms.priceUsdg, config.spendCapUsdg);

  const payer = payerFrom(opts);
  const typed = payer
    ? buildTypedData({ terms, payer, nowSeconds: opts.nowSeconds })
    : null;
  const header = payer ? fillPayHeader(terms.headerTemplate, payer) : null;

  const wantLive = opts.dryRun === false || livePayAllowed(config);
  const mode = wantLive ? "live" : "dry-run";
  if (mode === "live") {
    throw new Error(
      "live payment is not enabled in this run. This tool stops after a dry run unless SEND=1 and ALLOW_MAINNET_PAY=1 are set, and a later approved step signs and submits.",
    );
  }

  return {
    mode: "dry-run",
    at: new Date().toISOString(),
    serviceId: terms.serviceId,
    serviceName: terms.serviceName,
    endpoint: terms.endpoint,
    priceUsdg: terms.priceUsdg,
    priceAtomic: terms.priceAtomic.toString(),
    spendCapUsdg: config.spendCapUsdg,
    payer,
    payTo: terms.payTo as `0x${string}`,
    asset: terms.asset as `0x${string}`,
    network: terms.network,
    nonce: terms.nonce,
    payId: terms.payId,
    header,
    txHash: null,
    verified: null,
    serviceResult: null,
    relayer: {
      address: config.relayerAddress ?? null,
      whoPaysGas:
        "A separate relayer or the agent's runner submits USDG.transferWithAuthorization and pays ETH gas on Robinhood Chain (4663). Stoa never submits the authorization or holds the funds.",
      stoaFee:
        "Stoa takes no fee on these agent-service payments in this first version. A swap into USDG through Stoa's router would pay the router's usual 2 bps, which is not part of this gasless flow.",
      payerNeedsEth: false,
      payerNeedsUsdg: terms.priceUsdg,
      gasCapEth: config.relayerGasCapEth,
    },
    typedData: typed ? typedDataForJson(typed) : null,
    stoppedBefore: "signing TransferWithAuthorization. No authorization was signed and nothing was submitted.",
  };
}

import {
  createPublicClient,
  createWalletClient,
  getAddress,
  http,
  parseSignature,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { assertGasCost, assertLiveUsdgSpend, formatEth, formatUsdg, minCap, parseEth, parseUsdg } from "./amount.js";
import { robinhoodChain } from "./chain.js";
import { StoaClient } from "./client.js";
import type { AppConfig } from "./config.js";
import { livePayAllowed, readPrivateKeyFile } from "./config.js";
import {
  CHAIN_ID,
  ERC20_BALANCE_ABI,
  LIVE_USDG_SPEND_CAP,
  STOA_TOKEN,
  USDG_ADDRESS,
  USDG_TRANSFER_WITH_AUTHORIZATION_ABI,
} from "./constants.js";
import { buildTypedData, typedDataForJson } from "./eip712.js";
import { fillPayHeader, pickService, termsFromCall } from "./terms.js";
import type { Receipt } from "./types.js";

export type LivePayOptions = {
  config: AppConfig;
  serviceId?: string;
  serviceToken?: string;
  nowSeconds?: number;
};

function vrs(signature: Hex): { v: number; r: Hex; s: Hex } {
  const parsed = parseSignature(signature);
  const v = parsed.v !== undefined ? Number(parsed.v) : Number(parsed.yParity) + 27;
  if (v !== 27 && v !== 28) {
    throw new Error(`unexpected signature v=${v}`);
  }
  return { v, r: parsed.r, s: parsed.s };
}

function endpointQuery(endpoint: string, token?: string): Record<string, string> | undefined {
  if (token) return { token };
  if (endpoint.includes("/services/example/brief")) {
    return { token: STOA_TOKEN };
  }
  return undefined;
}

export async function runLivePayment(opts: LivePayOptions): Promise<Receipt> {
  const config = opts.config;
  if (!livePayAllowed(config)) {
    throw new Error(
      "refusing to pay: set SEND=1 and ALLOW_MAINNET_PAY=1 only after the wallets are funded and the owner has approved the exact amount.",
    );
  }
  if (!config.walletFile || !config.relayerKeyFile) {
    throw new Error("live payment needs WALLET_FILE and RELAYER_KEY_FILE (chmod 600, not committed).");
  }

  const payerAccount = privateKeyToAccount(readPrivateKeyFile(config.walletFile));
  const relayerAccount = privateKeyToAccount(readPrivateKeyFile(config.relayerKeyFile));
  if (config.payerAddress && getAddress(config.payerAddress) !== payerAccount.address) {
    throw new Error("PAYER_ADDRESS does not match WALLET_FILE");
  }
  if (config.relayerAddress && getAddress(config.relayerAddress) !== relayerAccount.address) {
    throw new Error("RELAYER_ADDRESS does not match RELAYER_KEY_FILE");
  }
  if (payerAccount.address.toLowerCase() === relayerAccount.address.toLowerCase()) {
    throw new Error("payer and relayer must be different wallets");
  }

  const client = new StoaClient(config.apiBase);
  const listed = await client.listServices();
  const liveCap = formatUsdg(minCap(parseUsdg(config.spendCapUsdg), parseUsdg(LIVE_USDG_SPEND_CAP)));
  const service = pickService(listed.services ?? [], {
    serviceId: opts.serviceId ?? config.serviceId,
    capUsdg: liveCap,
  });
  assertLiveUsdgSpend(service.price, config.spendCapUsdg, LIVE_USDG_SPEND_CAP);
  const call = await client.getCall(service.id);
  const terms = termsFromCall(call);
  assertLiveUsdgSpend(terms.priceUsdg, config.spendCapUsdg, LIVE_USDG_SPEND_CAP);

  const chain = robinhoodChain(config.rpcUrl);
  const publicClient = createPublicClient({ chain, transport: http(config.rpcUrl) });
  const chainId = await publicClient.getChainId();
  if (chainId !== CHAIN_ID) {
    throw new Error(`RPC chain id ${chainId} is not Robinhood Chain ${CHAIN_ID}`);
  }

  const payerUsdg = await publicClient.readContract({
    address: USDG_ADDRESS,
    abi: ERC20_BALANCE_ABI,
    functionName: "balanceOf",
    args: [payerAccount.address],
  });
  if (payerUsdg < terms.priceAtomic) {
    throw new Error(
      `payer USDG balance ${formatUsdg(payerUsdg)} is below the service price of ${terms.priceUsdg} USDG`,
    );
  }

  const typed = buildTypedData({
    terms,
    payer: payerAccount.address,
    nowSeconds: opts.nowSeconds,
  });
  const signature = await payerAccount.signTypedData(typed);
  const { v, r, s } = vrs(signature);
  const header = fillPayHeader(terms.headerTemplate, payerAccount.address);
  const args = [
    typed.message.from,
    typed.message.to,
    typed.message.value,
    typed.message.validAfter,
    typed.message.validBefore,
    typed.message.nonce,
    v,
    r,
    s,
  ] as const;

  const estimatedGas = await publicClient.estimateContractGas({
    address: USDG_ADDRESS,
    abi: USDG_TRANSFER_WITH_AUTHORIZATION_ABI,
    functionName: "transferWithAuthorization",
    args,
    account: relayerAccount.address,
  });
  const fees = await publicClient.estimateFeesPerGas().catch(() => undefined);
  const gasPrice = await publicClient.getGasPrice();
  const maxFeePerGas = fees?.maxFeePerGas ?? gasPrice;
  const maxPriorityFeePerGas = fees?.maxPriorityFeePerGas;
  let gasLimit = estimatedGas + estimatedGas / 10n; // 10% buffer, still checked against the cap
  let estimatedCost = gasLimit * maxFeePerGas;
  const capWei = parseEth(config.relayerGasCapEth);
  if (estimatedCost > capWei && estimatedGas * maxFeePerGas <= capWei) {
    gasLimit = estimatedGas;
    estimatedCost = gasLimit * maxFeePerGas;
  }
  const relayerBalance = await publicClient.getBalance({ address: relayerAccount.address });
  assertGasCost({ estimatedCostWei: estimatedCost, capWei, balanceWei: relayerBalance });

  const walletClient = createWalletClient({
    account: relayerAccount,
    chain,
    transport: http(config.rpcUrl),
  });
  const feeFields =
    maxPriorityFeePerGas !== undefined
      ? { maxFeePerGas, maxPriorityFeePerGas }
      : { gasPrice: maxFeePerGas };
  const txHash = await walletClient.writeContract({
    address: USDG_ADDRESS,
    abi: USDG_TRANSFER_WITH_AUTHORIZATION_ABI,
    functionName: "transferWithAuthorization",
    args,
    gas: gasLimit,
    ...feeFields,
  });
  const txReceipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
  if (txReceipt.status !== "success") {
    throw new Error(`relayer transaction failed: ${txHash}`);
  }
  const actualCost = txReceipt.gasUsed * (txReceipt.effectiveGasPrice ?? maxFeePerGas);

  const called = await client.callEndpoint(
    terms.endpoint,
    header,
    endpointQuery(terms.endpoint, opts.serviceToken ?? config.serviceToken),
  );
  const verified = await client.verify({ service: terms.serviceId, pay: header, consume: true });

  return {
    mode: "live",
    at: new Date().toISOString(),
    serviceId: terms.serviceId,
    serviceName: terms.serviceName,
    endpoint: terms.endpoint,
    priceUsdg: terms.priceUsdg,
    priceAtomic: terms.priceAtomic.toString(),
    spendCapUsdg: liveCap,
    payer: payerAccount.address,
    payTo: terms.payTo as `0x${string}`,
    asset: terms.asset as `0x${string}`,
    network: terms.network,
    nonce: terms.nonce,
    payId: terms.payId,
    header,
    txHash,
    verified: verified as Receipt["verified"],
    serviceResult: { status: called.status, body: called.body },
    relayer: {
      address: relayerAccount.address,
      whoPaysGas:
        "A separate relayer or the agent's runner submits USDG.transferWithAuthorization and pays ETH gas on Robinhood Chain (4663). Stoa never submits the authorization or holds the funds.",
      stoaFee:
        "Stoa takes no fee on these agent-service payments in this first version. A swap into USDG through Stoa's router would pay the router's usual 2 bps, which is not part of this gasless flow.",
      payerNeedsEth: false,
      payerNeedsUsdg: terms.priceUsdg,
      gasCapEth: config.relayerGasCapEth,
      estimatedGas: gasLimit.toString(),
      estimatedCostEth: formatEth(estimatedCost),
      gasUsed: txReceipt.gasUsed.toString(),
      actualCostEth: formatEth(actualCost),
    },
    typedData: typedDataForJson(typed),
    stoppedBefore: "completed. The authorization was signed, the relayer submitted it, and the service was called.",
  };
}


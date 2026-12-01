import { createPublicClient, getAddress, http, isAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { formatEth, formatUsdg } from "./amount.js";
import { robinhoodChain } from "./chain.js";
import type { AppConfig } from "./config.js";
import { readPrivateKeyFile } from "./config.js";
import { CHAIN_ID, ERC20_BALANCE_ABI, LIVE_USDG_SPEND_CAP, USDG_ADDRESS } from "./constants.js";
import type { WalletBalances } from "./types.js";

function addressFrom(opts: { address?: `0x${string}`; keyFile?: string }): `0x${string}` | null {
  if (opts.address) return getAddress(opts.address);
  if (opts.keyFile) {
    const account = privateKeyToAccount(readPrivateKeyFile(opts.keyFile));
    return account.address;
  }
  return null;
}

export async function readBalances(config: AppConfig): Promise<WalletBalances> {
  const payer = addressFrom({ address: config.payerAddress, keyFile: config.walletFile });
  const relayer = addressFrom({ address: config.relayerAddress, keyFile: config.relayerKeyFile });
  const client = createPublicClient({
    chain: robinhoodChain(config.rpcUrl),
    transport: http(config.rpcUrl),
  });
  const chainId = await client.getChainId();
  if (chainId !== CHAIN_ID) {
    throw new Error(`RPC chain id ${chainId} is not Robinhood Chain ${CHAIN_ID}`);
  }

  async function snapshot(address: `0x${string}` | null) {
    if (!address || !isAddress(address)) {
      return { address: null, eth: "0", usdg: "0" };
    }
    const checksum = getAddress(address);
    const [eth, usdg] = await Promise.all([
      client.getBalance({ address: checksum }),
      client.readContract({
        address: USDG_ADDRESS,
        abi: ERC20_BALANCE_ABI,
        functionName: "balanceOf",
        args: [checksum],
      }),
    ]);
    return { address: checksum, eth: formatEth(eth), usdg: formatUsdg(usdg) };
  }

  const [payerSnap, relayerSnap] = await Promise.all([snapshot(payer), snapshot(relayer)]);
  return {
    chainId,
    rpcUrl: config.rpcUrl,
    liveUsdgCap: config.liveUsdgCap || LIVE_USDG_SPEND_CAP,
    relayerGasCapEth: config.relayerGasCapEth,
    payer: payerSnap,
    relayer: relayerSnap,
  };
}

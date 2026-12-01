import { defineChain, type Chain } from "viem";
import { CHAIN_ID, DEFAULT_RPC } from "./constants.js";

export function robinhoodChain(rpcUrl = DEFAULT_RPC): Chain {
  return defineChain({
    id: CHAIN_ID,
    name: "Robinhood Chain",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: {
      default: { http: [rpcUrl] },
    },
    blockExplorers: {
      default: { name: "Blockscout", url: "https://robinhoodchain.blockscout.com" },
    },
  });
}

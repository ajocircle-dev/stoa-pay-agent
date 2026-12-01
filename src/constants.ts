export const CHAIN_ID = 4663;
export const NETWORK = "eip155:4663";
export const USDG_ADDRESS = "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168" as const;
export const USDG_DECIMALS = 6;
export const USDG_NAME = "Global Dollar";
export const USDG_VERSION = "1";
export const DEFAULT_API_BASE = "https://stoadex.com";
export const DEFAULT_RPC = "https://rpc.mainnet.chain.robinhood.com";
export const DEFAULT_SPEND_CAP_USDG = "1";
export const DEFAULT_VALIDITY_SECONDS = 3600;
// Hard caps for a live payment. Env can only lower these, not raise them.
export const LIVE_USDG_SPEND_CAP = "0.01";
export const RELAYER_GAS_CAP_ETH = "0.00005";
export const STOA_TOKEN = "0x13E6993417616De724F2b337D65063f229e96718" as const; // gitleaks:allow public $STOA contract on chain 4663

export const ERC20_BALANCE_ABI = [
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "balance", type: "uint256" }],
  },
] as const;


export const TRANSFER_WITH_AUTHORIZATION_TYPES = {
  TransferWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;

export const USDG_TRANSFER_WITH_AUTHORIZATION_ABI = [
  {
    type: "function",
    name: "transferWithAuthorization",
    stateMutability: "nonpayable",
    inputs: [
      { name: "from", type: "address" },
      { name: "to", type: "address" },
      { name: "value", type: "uint256" },
      { name: "validAfter", type: "uint256" },
      { name: "validBefore", type: "uint256" },
      { name: "nonce", type: "bytes32" },
      { name: "v", type: "uint8" },
      { name: "r", type: "bytes32" },
      { name: "s", type: "bytes32" },
    ],
    outputs: [],
  },
] as const;

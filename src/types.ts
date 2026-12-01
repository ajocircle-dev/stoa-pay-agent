export type ListedService = {
  id: string;
  name: string;
  summary?: string;
  category?: string;
  endpoint: string;
  docs?: string;
  price: string;
  wallet: string;
  active?: boolean;
  calls?: number;
  buy?: string;
};

export type ServicesListResponse = {
  services: ListedService[];
  how?: string;
  note?: string;
};

export type CallResponse = {
  service: {
    id: string;
    name: string;
    endpoint: string;
    price: string;
    wallet: string;
  };
  pay: {
    link: string;
    amount: string;
    token: string;
    to: string;
    id: string;
    block: number;
  };
  then?: {
    method?: string;
    header?: Record<string, string>;
    note?: string;
  };
  x402: X402Terms;
  note?: string;
};

export type X402SignMessage = {
  from: string;
  to: string;
  value: string;
  validAfter: string;
  validBefore: string;
  nonce: `0x${string}`;
};

export type X402Terms = {
  x402Version: number;
  scheme: string;
  network: string;
  asset: string;
  payTo: string;
  maxAmountRequired: string;
  resource: string;
  maxTimeoutSeconds: number;
  extra?: { name: string; version: string };
  nonce: `0x${string}`;
  sign: {
    domain: {
      name: string;
      version: string;
      chainId: number;
      verifyingContract: string;
    };
    primaryType: string;
    message: X402SignMessage;
  };
  submit?: string;
  header?: Record<string, string>;
};

export type PaymentRequiredBody = {
  x402Version?: number;
  error?: string;
  accepts?: X402Terms[];
  price?: string;
  buy?: string;
  header?: string;
};

export type ParsedTerms = {
  serviceId: string;
  serviceName: string;
  endpoint: string;
  priceUsdg: string;
  priceAtomic: bigint;
  payId: string;
  payBlock: number;
  payTo: string;
  asset: string;
  network: string;
  nonce: `0x${string}`;
  maxTimeoutSeconds: number;
  headerTemplate: string;
  x402: X402Terms;
  relayerNote: string;
};

export type TypedAuthorization = {
  domain: {
    name: string;
    version: string;
    chainId: number;
    verifyingContract: `0x${string}`;
  };
  types: {
    TransferWithAuthorization: readonly [
      { name: "from"; type: "address" },
      { name: "to"; type: "address" },
      { name: "value"; type: "uint256" },
      { name: "validAfter"; type: "uint256" },
      { name: "validBefore"; type: "uint256" },
      { name: "nonce"; type: "bytes32" },
    ];
  };
  primaryType: "TransferWithAuthorization";
  message: {
    from: `0x${string}`;
    to: `0x${string}`;
    value: bigint;
    validAfter: bigint;
    validBefore: bigint;
    nonce: `0x${string}`;
  };
};

export type Receipt = {
  mode: "dry-run" | "live";
  at: string;
  serviceId: string;
  serviceName: string;
  endpoint: string;
  priceUsdg: string;
  priceAtomic: string;
  spendCapUsdg: string;
  payer: `0x${string}` | null;
  payTo: `0x${string}`;
  asset: `0x${string}`;
  network: string;
  nonce: `0x${string}`;
  payId: string;
  header: string | null;
  txHash: `0x${string}` | null;
  verified: null | {
    paid?: boolean;
    accept?: boolean;
    used?: boolean;
    why?: string;
  };
  serviceResult: unknown;
  relayer: {
    address: `0x${string}` | null;
    whoPaysGas: string;
    stoaFee: string;
    payerNeedsEth: boolean;
    payerNeedsUsdg: string;
    gasCapEth: string;
    estimatedGas?: string;
    estimatedCostEth?: string;
    gasUsed?: string;
    actualCostEth?: string;
  };
  typedData: unknown;
  stoppedBefore: string;
};

export type WalletBalances = {
  chainId: number;
  rpcUrl: string;
  liveUsdgCap: string;
  relayerGasCapEth: string;
  payer: {
    address: `0x${string}` | null;
    eth: string;
    usdg: string;
  };
  relayer: {
    address: `0x${string}` | null;
    eth: string;
    usdg: string;
  };
};

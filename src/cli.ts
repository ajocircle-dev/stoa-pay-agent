import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { readBalances } from "./balances.js";
import { loadConfig } from "./config.js";
import { livePayAllowed } from "./config.js";
import { loadDotEnv } from "./env.js";
import { previewGaslessPayment } from "./flow.js";
import { runLivePayment } from "./live-pay.js";

function printHelp(): void {
  console.log(`stoa-pay-agent

Usage:
  npm run dry-run -- [--service <id>] [--cap <usdg>] [--payer <address>] [--out <file>]
  npm run balances
  npm run pay -- [--service <id>] [--out <file>]
  npx tsx src/cli.ts dry-run [options]
  npx tsx src/cli.ts balances
  npx tsx src/cli.ts pay [options]

Commands:
  dry-run    Fetch live services and 402/x402 terms, build the EIP-712 typed data, then stop before signing (default).
  balances   Read on-chain ETH and USDG balances for the payer and relayer on Robinhood Chain.
  pay        Live path: sign, relayer-submit, call, and verify. Requires SEND=1 and ALLOW_MAINNET_PAY=1.
             Hard caps: at most 0.01 USDG and 0.00005 ETH of relayer gas. Aborts if the gas estimate is above the cap or the relayer balance.

Options:
  --service <id>     Use this service id instead of picking the cheapest under the cap
  --cap <usdg>       Spend cap in USDG (live payments also cannot exceed 0.01)
  --payer <address>  Public payer address used to fill the typed data and header (dry-run)
  --token <address>  Token address passed to the example trade-brief service
  --out <file>       Write the JSON receipt (or balances) to this path
  -h, --help         Show this help
`);
}

function argValue(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  if (index < 0) return undefined;
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`missing value for ${name}`);
  }
  return value;
}

async function main(): Promise<void> {
  loadDotEnv();
  const argv = process.argv.slice(2);
  const command = argv[0] && !argv[0].startsWith("--") ? argv[0] : "dry-run";
  const args = argv[0] && !argv[0].startsWith("--") ? argv.slice(1) : argv;
  if (command === "-h" || command === "--help" || args.includes("-h") || args.includes("--help")) {
    printHelp();
    return;
  }
  if (command !== "dry-run" && command !== "pay" && command !== "balances") {
    printHelp();
    throw new Error(`unknown command: ${command}`);
  }

  const config = loadConfig();
  const cap = argValue(args, "--cap");
  if (cap) config.spendCapUsdg = cap;
  const serviceId = argValue(args, "--service");
  const payer = argValue(args, "--payer") ?? config.payerAddress;
  const token = argValue(args, "--token") ?? config.serviceToken;
  const out = argValue(args, "--out");

  let payload: unknown;
  if (command === "balances") {
    payload = await readBalances(config);
  } else if (command === "pay") {
    if (!livePayAllowed(config)) {
      throw new Error(
        "refusing to pay: set SEND=1 and ALLOW_MAINNET_PAY=1 only after the wallets are funded and the owner has approved the exact amount.",
      );
    }
    payload = await runLivePayment({ config, serviceId, serviceToken: token });
  } else {
    payload = await previewGaslessPayment({
      config,
      payer,
      serviceId,
      dryRun: true,
    });
  }

  const json = `${JSON.stringify(payload, null, 2)}\n`;
  process.stdout.write(json);
  if (out) {
    const path = resolve(out);
    writeFileSync(path, json);
    console.error(`wrote output to ${path}`);
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(message);
  process.exit(1);
});

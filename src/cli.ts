import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadConfig } from "./config.js";
import { loadDotEnv } from "./env.js";
import { previewGaslessPayment } from "./flow.js";

function printHelp(): void {
  console.log(`stoa-pay-agent

Usage:
  npm run dry-run -- [--service <id>] [--cap <usdg>] [--payer <address>] [--out <file>]
  npx tsx src/cli.ts dry-run [options]
  npx tsx src/cli.ts pay     [options]

Commands:
  dry-run   Fetch live services and 402/x402 terms, build the EIP-712 typed data, then stop before signing (default).
  pay       Same as dry-run unless SEND=1 and ALLOW_MAINNET_PAY=1 are set. Those flags are a hard gate; this command still refuses to sign unless both are present.

Options:
  --service <id>     Use this service id instead of picking the cheapest under the cap
  --cap <usdg>       Spend cap in USDG (default 1, or SPEND_CAP_USDG)
  --payer <address>  Public payer address used to fill the typed data and header
  --out <file>       Write the JSON receipt to this path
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
  if (command !== "dry-run" && command !== "pay") {
    printHelp();
    throw new Error(`unknown command: ${command}`);
  }

  const config = loadConfig();
  const cap = argValue(args, "--cap");
  if (cap) config.spendCapUsdg = cap;
  const serviceId = argValue(args, "--service");
  const payer = argValue(args, "--payer") ?? config.payerAddress;
  const out = argValue(args, "--out");

  if (command === "pay") {
    console.error("pay is gated: fetching live terms, then stopping before signing unless SEND=1 and ALLOW_MAINNET_PAY=1.");
  }

  const receipt = await previewGaslessPayment({
    config,
    payer,
    serviceId,
    dryRun: command === "dry-run" ? true : undefined,
  });
  const json = `${JSON.stringify(receipt, null, 2)}\n`;
  process.stdout.write(json);
  if (out) {
    const path = resolve(out);
    writeFileSync(path, json);
    console.error(`wrote receipt to ${path}`);
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(message);
  process.exit(1);
});

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { StoaClient } from "./client.js";
import { livePayAllowed, loadConfig } from "./config.js";
import { previewGaslessPayment } from "./flow.js";
import { runLivePayment } from "./live-pay.js";
import { loadDotEnv } from "./env.js";

loadDotEnv();

const server = new McpServer({
  name: "stoa-pay-agent",
  version: "0.1.0",
});

function text(body: unknown) {
  return {
    content: [{ type: "text" as const, text: typeof body === "string" ? body : JSON.stringify(body, null, 2) }],
  };
}

function errorText(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  return {
    content: [{ type: "text" as const, text: message }],
    isError: true as const,
  };
}

server.tool(
  "list_agent_services",
  "List paid Stoa agent services on Robinhood Chain, including each id, price in USDG, and endpoint.",
  {},
  async () => {
    try {
      const config = loadConfig();
      const listed = await new StoaClient(config.apiBase).listServices();
      return text({
        spendCapUsdg: config.spendCapUsdg,
        services: listed.services,
        note: listed.note,
      });
    } catch (err) {
      return errorText(err);
    }
  },
);

server.tool(
  "preview_gasless_payment",
  "Discover a Stoa service (or use the given id), fetch live 402/x402 terms, check the price against the spend cap, build the EIP-712 TransferWithAuthorization typed data, and stop before signing. This is the default dry run. It does not sign, submit, or spend.",
  {
    serviceId: z.string().min(1).optional().describe("Service id. If omitted, the cheapest active service under the cap is used."),
    capUsdg: z.string().optional().describe("Spend cap in USDG. Defaults to SPEND_CAP_USDG or 1."),
    payer: z.string().optional().describe("Payer public address used to fill the typed data and X-Stoa-Pay header. Optional for a preview."),
  },
  async ({ serviceId, capUsdg, payer }) => {
    try {
      const config = loadConfig();
      if (capUsdg) config.spendCapUsdg = capUsdg;
      const receipt = await previewGaslessPayment({
        config,
        serviceId,
        payer: payer ?? config.payerAddress,
        dryRun: true,
      });
      return text(receipt);
    } catch (err) {
      return errorText(err);
    }
  },
);

server.tool(
  "pay_gasless",
  "Live path: sign a USDG EIP-3009 authorization, have the relayer submit it, call the service with X-Stoa-Pay, and verify with consume=1. Requires SEND=1 and ALLOW_MAINNET_PAY=1. Hard caps: 0.01 USDG and 0.00005 ETH of relayer gas.",
  {
    serviceId: z.string().min(1).optional(),
    capUsdg: z.string().optional(),
    token: z.string().optional(),
  },
  async ({ serviceId, capUsdg, token }) => {
    try {
      const config = loadConfig();
      if (capUsdg) config.spendCapUsdg = capUsdg;
      if (!livePayAllowed(config)) {
        throw new Error(
          "refusing to pay: set SEND=1 and ALLOW_MAINNET_PAY=1 only after the wallets are funded and the owner has approved the exact amount. Use preview_gasless_payment for a dry run.",
        );
      }
      const receipt = await runLivePayment({
        config,
        serviceId,
        serviceToken: token,
      });
      return text(receipt);
    } catch (err) {
      return errorText(err);
    }
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
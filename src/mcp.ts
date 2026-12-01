import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { StoaClient } from "./client.js";
import { loadConfig } from "./config.js";
import { loadDotEnv } from "./env.js";
import { previewGaslessPayment } from "./flow.js";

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
  "Intended live path: discover, cap-check, sign a USDG EIP-3009 authorization, have a relayer submit it, call the service with X-Stoa-Pay, and verify. In this repository the command is hard-gated and only runs the dry-run preview unless SEND=1 and ALLOW_MAINNET_PAY=1 are set. Those flags still refuse unless a later approved step is added.",
  {
    serviceId: z.string().min(1).optional(),
    capUsdg: z.string().optional(),
    payer: z.string().optional(),
  },
  async ({ serviceId, capUsdg, payer }) => {
    try {
      const config = loadConfig();
      if (capUsdg) config.spendCapUsdg = capUsdg;
      const receipt = await previewGaslessPayment({
        config,
        serviceId,
        payer: payer ?? config.payerAddress,
        dryRun: false,
      });
      return text(receipt);
    } catch (err) {
      return errorText(err);
    }
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);

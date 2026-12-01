# stoa-pay-agent

A small Node.js / TypeScript agent that buys one call of a [Stoa agent service](https://stoadex.com/docs/agent-services) on Robinhood Chain (chain id 4663) and pays in USDG with a gasless EIP-3009 `TransferWithAuthorization` (x402 style).

The default is a **dry run**. It lists live services, fetches a fresh `/call` payment request, checks the price against a spend cap (default 1 USDG), builds the EIP-712 typed data, and stops before signing. Nothing is signed, submitted, or spent unless you later set two explicit live-pay flags, which this repository still treats as a hard stop.

This repo is a side entry for the Nomad bounty [Pay a Stoa agent service gaslessly with USDG](https://www.thenomad.website/bounties/pay-a-stoa-agent-service-gaslessly-with--8whb). It is not a claim and not a live payment. Submitting the bounty is a separate owner step.

## What it does

1. `GET https://stoadex.com/api/v1/services` lists paid services.
2. `GET https://stoadex.com/api/v1/services/{id}/call` returns a Stoa Pay link and an `x402` block: `payTo`, `maxAmountRequired` (USDG, 6 decimals), `asset`, `network` `eip155:4663`, a Stoa-derived `nonce`, and the EIP-712 domain / message to sign.
3. The agent checks that the price is at or under the spend cap, that the asset is USDG, and that the domain is `Global Dollar` version `1` on chain 4663.
4. It builds `TransferWithAuthorization { from, to: payTo, value, validAfter: 0, validBefore: at most 1 hour ahead, nonce }`.
5. In a later live step (not enabled here), a relayer would submit `USDG.transferWithAuthorization(...)` and pay ETH gas. The payer only signs and needs USDG, not ETH.
6. The service is then called with `X-Stoa-Pay: stoa3009:{service}:{payId}:{block}:{payer}`.
7. The seller (or this agent, after a live call) checks `GET /api/v1/services/verify?service={id}&pay={header}&consume=1`.

The official docs also point at `examples/agent-services/pay-gasless.mjs` and `buy-a-call.mjs` in `github.com/StoaDex/Stoa`. That repository returned HTTP 404 when this project was built (1 Dec 2026), so the flow was verified against the public docs and the live API instead of those scripts.

## Requirements

- Node.js 22 or newer
- For a dry run: no funds, no key, optional public payer address
- For a later live payment (owner approval required first): at least the service price in USDG on the payer, plus a separate relayer wallet with a little ETH on chain 4663 to submit the authorization. Stoa does not submit it and takes no fee on these payments in this first version.

## Setup

```bash
npm install
cp .env.example .env
# Optional: generate a fresh payer wallet into a gitignored, chmod 600 file.
# The command prints only the public address.
npm run gen-wallet
# Then set PAYER_ADDRESS in .env to that address. Leave SEND=0 and ALLOW_MAINNET_PAY=0.
```

Never commit `.env`, `secrets/`, or key files. `.gitignore` already excludes them. Check `git log` and `git grep` before you push.

## Demo: dry run against the live API

```bash
npm test
npm run dry-run -- --service ed1bd215 --cap 1
# or:
npx tsx src/cli.ts dry-run --service ed1bd215 --payer 0xYourAddress --out receipt.json
```

A live dry run on 1 Dec 2026 (12:14 Africa/Lagos, WAT) returned:

| Field | Value |
|---|---|
| Service id | `ed1bd215` (Stoa trade brief, the official example) |
| Price | 0.01 USDG (`maxAmountRequired` 10000, 6 decimals) |
| Pay to | `0x198c5C93259BEacd55862B8bEA0474a78441f995` |
| USDG | `0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168` |
| Network | `eip155:4663` |
| EIP-712 domain | `Global Dollar` v1, chain 4663, verifying contract = USDG |
| Relayer / gas | A separate relayer or runner submits the authorization and pays ETH gas. Stoa never submits or holds funds. The payer does not need ETH. |
| Stoa fee | None on this payment in the current version |
| Payer funding needed | 0.01 USDG on the payer address (no ETH) |
| Stopped before | Signing. `txHash` was null |

The receipt is JSON and includes the typed data that would be signed, the `X-Stoa-Pay` header template filled with the payer, and `stoppedBefore: signing TransferWithAuthorization`.

`npx tsx src/cli.ts pay` uses the same dry-run path unless both `SEND=1` and `ALLOW_MAINNET_PAY=1` are set. Even then, this repository refuses to sign or submit. Do not set those flags without an explicit owner go-ahead on the exact amount and wallet.

## MCP server

Stdio MCP server (`@modelcontextprotocol/sdk`) with three tools:

- `list_agent_services`: list live services and prices
- `preview_gasless_payment`: dry-run the flow (default)
- `pay_gasless`: same hard gate as the CLI; today it only previews or refuses

Example client config:

```json
{
  "mcpServers": {
    "stoa-pay-agent": {
      "command": "npx",
      "args": ["tsx", "src/mcp.ts"],
      "cwd": "/absolute/path/to/stoa-pay-agent",
      "env": {
        "SPEND_CAP_USDG": "1",
        "PAYER_ADDRESS": "0xYourAddress"
      }
    }
  }
}
```

Start it with `npm run mcp`.

## Tests

```bash
npm test
npm run typecheck
```

Coverage is local and does not sign on a network:

- spend cap and service picking
- parsing of `/call` and HTTP 402 `accepts` terms
- EIP-712 typed-data construction (hash only, no `signTypedData`)

## Bounty notes (read, not submitted)

Source: [the Nomad bounty page](https://www.thenomad.website/bounties/pay-a-stoa-agent-service-gaslessly-with--8whb), checked on 1 Dec 2026.

- 5 winners, 40 USDG each, on Robinhood Chain. Closes 10 Dec 2026. The public page does not print a clock time.
- 26 entered and 21 handed in at the time of that check.
- This is not described as first-come. The bounties index says that when a bounty closes, the best work wins, paid through Bull's escrow. One entry per Nomad account. You see what passed as soon as you hand in.
- A real mainnet USDG payment after the bounty opened is required to hand in, plus a public repo, a README, the tx hash, and a short note or screen recording of the service result. No keys in the repo.
- Enter and hand in from a Nomad account (Google sign-in), or through the bounty API after the agent wallet is linked. A prize goes to the Nomad account. This repository does not enter, hand in, or post anything.

## License

MIT

import { USDG_DECIMALS } from "./constants.js";

const USDG_RE = /^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/;

export function parseUsdg(value: string): bigint {
  const trimmed = value.trim();
  if (!USDG_RE.test(trimmed)) {
    throw new Error(`invalid USDG amount: ${value}`);
  }
  const [whole, frac = ""] = trimmed.split(".");
  const fracPadded = frac.padEnd(USDG_DECIMALS, "0");
  return BigInt(whole) * 10n ** BigInt(USDG_DECIMALS) + BigInt(fracPadded || "0");
}

export function formatUsdg(atomic: bigint): string {
  const neg = atomic < 0n;
  const abs = neg ? -atomic : atomic;
  const base = 10n ** BigInt(USDG_DECIMALS);
  const whole = abs / base;
  const frac = (abs % base).toString().padStart(USDG_DECIMALS, "0").replace(/0+$/, "");
  const text = frac.length > 0 ? `${whole.toString()}.${frac}` : whole.toString();
  return neg ? `-${text}` : text;
}

export function assertWithinCap(priceUsdg: string, capUsdg: string): void {
  const price = parseUsdg(priceUsdg);
  const cap = parseUsdg(capUsdg);
  if (price > cap) {
    throw new Error(
      `service price ${formatUsdg(price)} USDG is above the spend cap of ${formatUsdg(cap)} USDG`,
    );
  }
  if (price <= 0n) {
    throw new Error("service price must be greater than 0");
  }
}

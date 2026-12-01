import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const allowed = new Set(["payer", "relayer"]);
const name = (process.argv[2] ?? "payer").trim();
if (!allowed.has(name)) {
  console.error(`usage: tsx src/generate-wallet.ts [payer|relayer]`);
  process.exit(1);
}

const secretsDir = resolve("secrets");
const keyPath = resolve(secretsDir, `${name}.key`);
const addressPath = resolve(secretsDir, `${name}.address`);

mkdirSync(secretsDir, { recursive: true, mode: 0o700 });
chmodSync(secretsDir, 0o700);

if (existsSync(keyPath)) {
  const existing = readFileSync(keyPath, "utf8").trim() as `0x${string}`;
  const account = privateKeyToAccount(existing);
  writeFileSync(addressPath, `${account.address}\n`, { mode: 0o644 });
  console.log(account.address);
  console.error(`wallet already exists at ${keyPath}; not overwritten`);
  process.exit(0);
}

const key = generatePrivateKey();
writeFileSync(keyPath, `${key}\n`, { mode: 0o600 });
chmodSync(keyPath, 0o600);
const account = privateKeyToAccount(key);
writeFileSync(addressPath, `${account.address}\n`, { mode: 0o644 });
console.log(account.address);
console.error(`wrote chmod 600 key file at ${keyPath}`);

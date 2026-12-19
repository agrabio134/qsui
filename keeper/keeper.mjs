// QSUI Burn Vault keeper. Runs every hour (GitHub Actions). Stateless: it rebuilds every order and
// every past burn from the Sui blockchain, burns whatever is due, and never double-burns
// (due = scheduled - already burned on-chain).
//
// env:
//   VAULT_SECRET_KEY   suiprivkey1… of the vault wallet. Without it the bot runs read-only.
//   DRY_RUN=1          show what would burn, send nothing
//   GRAPHQL_URL        optional, default Sui mainnet GraphQL

import { SuiGraphQLClient } from "@mysten/sui/graphql";
import { Transaction, coinWithBalance } from "@mysten/sui/transactions";
import { decodeSuiPrivateKey } from "@mysten/sui/cryptography";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Secp256k1Keypair } from "@mysten/sui/keypairs/secp256k1";
import { Secp256r1Keypair } from "@mysten/sui/keypairs/secp256r1";
import { CONFIG } from "../src/config.js";
import { loadLedger, dueNow, coinMeta, normAddr, normType } from "../src/ledger.js";

const { VAULT_SECRET_KEY, DRY_RUN, GRAPHQL_URL } = process.env;
const client = new SuiGraphQLClient({ url: GRAPHQL_URL || CONFIG.GRAPHQL_URL, network: CONFIG.NETWORK });
const SUI = normType("0x2::sui::SUI");
const GAS_RESERVE = 100_000_000n; // keep 0.1 SUI for gas if SUI itself is being burned

const fmt = (raw, d) => {
  const s = raw.toString().padStart(d + 1, "0");
  return `${BigInt(s.slice(0, -d || undefined)).toLocaleString("en-US")}${d ? "." + s.slice(-d).replace(/0+$/, "") : ""}`.replace(/\.$/, "");
};

function keypair() {
  const { scheme, schema, secretKey } = decodeSuiPrivateKey(VAULT_SECRET_KEY.trim());
  const k = { ED25519: Ed25519Keypair, Secp256k1: Secp256k1Keypair, Secp256r1: Secp256r1Keypair }[scheme || schema];
  if (!k) throw new Error(`Unsupported key scheme ${scheme || schema}`);
  return k.fromSecretKey(secretKey);
}

async function main() {
  console.log(`QSUI keeper · ${new Date().toISOString()}`);
  console.log(`vault ${CONFIG.VAULT_ADDRESS}`);
  let kp = null;
  if (VAULT_SECRET_KEY) {
    kp = keypair();
    if (normAddr(kp.toSuiAddress()) !== normAddr(CONFIG.VAULT_ADDRESS)) throw new Error(`VAULT_SECRET_KEY belongs to ${kp.toSuiAddress()}, not the configured vault`);
  } else console.log("No VAULT_SECRET_KEY set: read-only run.");

  const ledger = await loadLedger(client);
  console.log(`orders: ${ledger.orders.length} · burn txs: ${ledger.burnTxs.length} · unmatched deposits: ${ledger.unmatched.length}`);
  for (const o of ledger.orders) {
    const m = await coinMeta(client, o.coinType);
    console.log(`  ${o.digest.slice(0, 10)} ${m.symbol} ${fmt(o.amount, m.decimals)} over ${o.days}d · burned ${fmt(o.burned, m.decimals)}`);
  }
  for (const u of ledger.unmatched) console.log(`  ! unmatched deposit ${u.digest} from ${u.sender} (wrong fee or several tokens) — refund by hand`);

  const due = dueNow(ledger);
  const burns = [];
  for (const [type, amount] of Object.entries(due)) {
    const bal = BigInt((await client.getBalance({ owner: CONFIG.VAULT_ADDRESS, coinType: type })).balance.balance);
    let amt = amount < bal ? amount : bal;
    if (type === SUI) amt = amt + GAS_RESERVE > bal ? (bal > GAS_RESERVE ? bal - GAS_RESERVE : 0n) : amt;
    const m = await coinMeta(client, type);
    console.log(`due: ${m.symbol} ${fmt(amount, m.decimals)} (vault holds ${fmt(bal, m.decimals)}) → burning ${fmt(amt, m.decimals)}`);
    if (amt > 0n) burns.push({ type, amt });
  }
  if (!burns.length) return console.log("Nothing due. Done.");
  if (!kp || DRY_RUN) return console.log(kp ? "DRY_RUN: nothing sent." : "Read-only: nothing sent.");

  const tx = new Transaction();
  tx.setSender(kp.toSuiAddress());
  for (const b of burns) tx.transferObjects([coinWithBalance({ type: b.type, balance: b.amt })], CONFIG.BURN_ADDRESS);
  const res = await client.signAndExecuteTransaction({ transaction: tx, signer: kp, include: { effects: true } });
  const t = res.Transaction ?? res.FailedTransaction;
  if (res.$kind !== "Transaction") throw new Error(`Burn tx failed: ${t?.digest} ${JSON.stringify(t?.status)}`);
  await client.waitForTransaction({ digest: t.digest });
  console.log(`🔥 burned in ${t.digest}  ${CONFIG.EXPLORER_TX}${t.digest}`);
}

main().catch((e) => { console.error(e); process.exit(1); });

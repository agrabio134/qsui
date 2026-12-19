// The vault's ledger, rebuilt from the blockchain. No database: every order and every burn
// is a public Sui transaction, so the website and the keeper bot both read the same truth.
//
// Order  = a tx (not sent by the vault) that moves ONE token into the vault, burns 60% of the
//          QSUI fee straight to 0x0, and pays the other 40% + days base units to the marketing
//          wallet. days = the extra base units.
// Burn   = a tx sent by the vault that moves tokens to 0x0.
// Schedule: an order of A tokens over D days burns floor(A*k/D) by the end of day k.
import { CONFIG } from "./config.js";

export const DAY = 86_400_000;

export const normAddr = (a) => "0x" + String(a).replace(/^0x/i, "").toLowerCase().padStart(64, "0");
export const normType = (t) => {
  const [addr, ...rest] = String(t).split("::");
  return [normAddr(addr), ...rest].join("::");
};

/** Cumulative amount that should be burned by `now` (whole days elapsed). */
export function scheduledBy(order, now = Date.now()) {
  const k = Math.min(order.days, Math.max(0, Math.floor((now - order.start) / DAY)));
  return (order.amount * BigInt(k)) / BigInt(order.days);
}

/** Day-by-day breakdown: [{ day, at, amount, cumulative }]. Slices differ by at most 1 base unit. */
export function dailySlices(amount, days, start) {
  const out = [];
  let prev = 0n;
  for (let k = 1; k <= days; k++) {
    const cum = (amount * BigInt(k)) / BigInt(days);
    out.push({ day: k, at: start + k * DAY, amount: cum - prev, cumulative: cum });
    prev = cum;
  }
  return out;
}

/** Turn raw transactions into orders + burn totals. Pure: no network. */
export function feeSplit(feeRaw, cfg = CONFIG) {
  const burn = (feeRaw * BigInt(cfg.FEE_BURN_PCT ?? 60)) / 100n;
  return { burn, mkt: feeRaw - burn };
}

export function parseLedger(txs, { feeRaw, cfg = CONFIG }) {
  const split = feeSplit(feeRaw, cfg);
  const vault = normAddr(cfg.VAULT_ADDRESS);
  const feeAddr = normAddr(cfg.FEE_ADDRESS);
  const qsui = normType(cfg.QSUI_TYPE);
  const burnAddr = normAddr(cfg.BURN_ADDRESS);
  const orders = [], burned = {}, burnTxs = [], unmatched = [];
  let feeBurned = 0n;

  for (const tx of txs) {
    if (!tx.success) continue;
    const sender = normAddr(tx.sender);
    const ch = (tx.balanceChanges || []).map((c) => ({ addr: normAddr(c.address), type: normType(c.coinType), amount: BigInt(c.amount) }));

    if (sender === vault) {
      for (const c of ch) if (c.addr === burnAddr && c.amount > 0n) {
        burned[c.type] = (burned[c.type] || 0n) + c.amount;
        burnTxs.push({ digest: tx.digest, coinType: c.type, amount: c.amount, at: tx.timestampMs });
      }
      continue;
    }
    if ((tx.timestampMs ?? Date.now()) < (cfg.START_MS || 0)) continue;
    const toVault = ch.filter((c) => c.addr === vault && c.amount > 0n);
    if (!toVault.length) continue;
    const fee = ch.find((c) => c.addr === feeAddr && c.type === qsui && c.amount > 0n);
    const feeBurn = ch.find((c) => c.addr === burnAddr && c.type === qsui && c.amount > 0n);
    let days = NaN;
    if (fee && feeBurn && feeBurn.amount >= split.burn) days = Number(fee.amount - split.mkt);
    else if (fee) days = Number(fee.amount - feeRaw); // full fee to marketing (older format)
    if (toVault.length !== 1 || !fee || !(days >= cfg.MIN_DAYS && days <= cfg.MAX_DAYS)) {
      unmatched.push({ digest: tx.digest, sender, deposits: toVault });
      continue;
    }
    if (feeBurn) feeBurned += feeBurn.amount;
    orders.push({ digest: tx.digest, owner: sender, coinType: toVault[0].type, amount: toVault[0].amount, days, start: tx.timestampMs ?? Date.now() });
  }

  orders.sort((a, b) => a.start - b.start);
  // credit burns to orders oldest-first, up to what each order was scheduled to burn
  const left = { ...burned };
  for (const o of orders) {
    const due = scheduledBy(o);
    const take = (left[o.coinType] || 0n) < due ? (left[o.coinType] || 0n) : due;
    o.burned = take;
    left[o.coinType] = (left[o.coinType] || 0n) - take;
  }
  return { orders, burned, burnTxs, unmatched, feeBurned };
}

/** What the keeper must burn right now, per coin type. */
export function dueNow(ledger, now = Date.now()) {
  const want = {};
  for (const o of ledger.orders) want[o.coinType] = (want[o.coinType] || 0n) + scheduledBy(o, now);
  const due = {};
  for (const [t, w] of Object.entries(want)) {
    const d = w - (ledger.burned[t] || 0n);
    if (d > 0n) due[t] = d;
  }
  return due;
}

/** Fetch every transaction that touched the vault (GraphQL), oldest first. */
export async function fetchVaultTxs(client, cfg = CONFIG, maxPages = 200) {
  const txs = [];
  let after = null;
  for (let i = 0; i < maxPages; i++) {
    const page = await client.listTransactions({
      filter: { affectedAddress: cfg.VAULT_ADDRESS }, order: "ascending", after, limit: 50,
      include: { balanceChanges: true },
    });
    for (const r of page.transactions) {
      const t = r.Transaction ?? r.FailedTransaction;
      txs.push({ digest: t.digest, sender: t.sender, timestampMs: t.timestampMs, success: !!r.Transaction && t.status?.success !== false, balanceChanges: t.balanceChanges || [] });
    }
    if (!page.hasNextPage || !page.endCursor) break;
    after = page.endCursor;
  }
  return txs;
}

const metaCache = new Map();
export async function coinMeta(client, type) {
  type = normType(type);
  if (metaCache.has(type)) return metaCache.get(type);
  const p = client.getCoinMetadata({ coinType: type }).then((r) => {
    const m = r?.coinMetadata;
    return { decimals: m?.decimals ?? 9, symbol: m?.symbol || type.split("::").pop(), name: m?.name || "", iconUrl: m?.iconUrl || null };
  }).catch(() => ({ decimals: 9, symbol: type.split("::").pop(), name: "", iconUrl: null }));
  metaCache.set(type, p);
  return p;
}

export async function feeRawOf(client, cfg = CONFIG) {
  const m = await coinMeta(client, cfg.QSUI_TYPE);
  return BigInt(cfg.FEE_QSUI) * 10n ** BigInt(m.decimals);
}

export async function loadLedger(client, cfg = CONFIG) {
  const [txs, feeRaw] = await Promise.all([fetchVaultTxs(client, cfg), feeRawOf(client, cfg)]);
  return parseLedger(txs, { feeRaw, cfg });
}

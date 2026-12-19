import assert from "node:assert/strict";
import { CONFIG } from "../src/config.js";
import { parseLedger, dueNow, dailySlices, scheduledBy, DAY, normAddr } from "../src/ledger.js";
const V = CONFIG.VAULT_ADDRESS, F = CONFIG.FEE_ADDRESS, Q = CONFIG.QSUI_TYPE, LOFI = "0xabc::lofi::LOFI";
const feeRaw = 100000n * 10n ** 6n;
const now = Date.now(), A = "0x" + "aa".repeat(32);
const dep = (digest, start, type, amt, days, feeExtra = days) => ({ digest, sender: A, timestampMs: start, success: true, balanceChanges: [
  { address: A, coinType: type, amount: String(-amt) }, { address: V, coinType: type, amount: String(amt) },
  { address: "0x0", coinType: Q, amount: String(feeRaw * 60n / 100n) },
  { address: F, coinType: Q, amount: String(feeRaw * 40n / 100n + BigInt(feeExtra)) } ] });
const burn = (digest, type, amt) => ({ digest, sender: V, timestampMs: now, success: true, balanceChanges: [ { address: V, coinType: type, amount: String(-amt) }, { address: "0x0", coinType: type, amount: String(amt) } ] });

// slices sum exactly
const s = dailySlices(1_000_000n, 7, 0);
assert.equal(s.reduce((a, x) => a + x.amount, 0n), 1_000_000n); assert.equal(s.length, 7);
// order + schedule
const txs = [dep("d1", now - 3 * DAY - 1000, LOFI, 700n, 7), dep("d2", now - 1 * DAY - 10, LOFI, 100n, 10),
  dep("bad", now, LOFI, 5n, 0), burn("b1", LOFI, 250n)];
const cfg0 = { ...CONFIG, START_MS: 0 };
const L = parseLedger(txs, { feeRaw, cfg: cfg0 });
assert.equal(L.orders.length, 2); assert.equal(L.unmatched.length, 1);
assert.equal(L.orders[0].days, 7); assert.equal(scheduledBy(L.orders[0], now), 300n);
assert.equal(L.orders[0].burned, 250n); assert.equal(L.orders[1].burned, 0n);
const due = dueNow(L, now);
assert.equal(due[L.orders[0].coinType], 300n + 10n - 250n);
assert.equal(normAddr(L.orders[0].owner), normAddr(A));
// fee too small → unmatched; old tx before START_MS ignored
assert.equal(parseLedger([dep("x", now, LOFI, 1n, 0)], { feeRaw, cfg: cfg0 }).orders.length, 0);
assert.equal(parseLedger([dep("y", Date.UTC(2026, 0, 1), LOFI, 1n, 5)], { feeRaw }).orders.length, 0);
// after all days, everything due
assert.equal(scheduledBy(L.orders[0], now + 30 * DAY), 700n);
assert.equal(L.feeBurned, 3n * feeRaw * 60n / 100n - feeRaw*60n/100n);
console.log("ledger tests passed");

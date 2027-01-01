// Entangled Pairs admin: publish the contract and set it up, signed by the visitor's own wallet.
import { SuiGraphQLClient } from "@mysten/sui/graphql";
import { Transaction } from "@mysten/sui/transactions";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { CONFIG } from "./config.js";
import { wallet, chooseWallet, disconnect, autoReconnect, onWallet, signAndExecute } from "./wallet.js";
import { $, $$, esc, short, toast } from "./util.js";

const client = new SuiGraphQLClient({ url: CONFIG.GRAPHQL_URL, network: CONFIG.NETWORK });
const ART = "https://entangled-art-8795f8fa.pages.dev/v2";
const LS = "qsui-pairs-deploy-v2";
let D = {};          // { pkg, collection, cap, publisher }
let col = null;      // collection json

const save = () => { try { localStorage.setItem(LS, JSON.stringify(D)); } catch {} };
const isAddr = (a) => /^0x[0-9a-f]{64}$/.test(a);

async function loadIds() {
  try { D = { ...JSON.parse(localStorage.getItem(LS) || "{}") }; } catch {}
  try {
    const c = await (await fetch("/pairs/config.json", { cache: "no-store" })).json();
    if (c.pkg && c.collection) D = { ...D, pkg: c.pkg, collection: c.collection };
  } catch {}
}

async function gql(query, variables) {
  const r = await fetch(CONFIG.GRAPHQL_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query, variables }) });
  const j = await r.json(); if (j.errors) throw new Error(j.errors[0].message); return j.data;
}
async function readCollection() {
  if (!D.collection) return (col = null);
  const d = await gql("query($id:SuiAddress!){ object(address:$id){ asMoveObject{ contents{ json } } } }", { id: D.collection });
  col = d.object?.asMoveObject?.contents?.json || null;
}
async function findOwned(type) {
  const r = await client.listOwnedObjects({ owner: wallet.account.address, type, limit: 5 });
  return r.objects[0]?.objectId || null;
}
async function findAdminIds() {
  if (!wallet.account || !D.pkg) return;
  D.cap = D.cap || (await findOwned(`${D.pkg}::pairs::AdminCap`));
  if (!D.publisher) {
    const r = await client.listOwnedObjects({ owner: wallet.account.address, type: "0x2::package::Publisher", limit: 50, include: { json: true } });
    const mine = r.objects.find((o) => String(o.json?.package || "").replace(/^0x/, "") === D.pkg.replace(/^0x/, ""));
    D.publisher = mine?.objectId || null;
  }
  save();
}

async function exec(tx, label) {
  if (!wallet.account) await chooseWallet();
  tx.setSender(wallet.account.address);
  say(`${label}: check your wallet…`);
  const r = await signAndExecute(tx, client);
  say(`${label}: confirming on Sui…`);
  const res = await client.waitForTransaction({ digest: r.digest, timeout: 90_000, include: { effects: true, objectTypes: true } });
  if (res.$kind !== "Transaction") throw new Error(`${label} failed on-chain`);
  return res.Transaction;
}
const say = (t, kind = "") => { const m = $("#msg"); m.textContent = t; m.className = kind; };

// ---- step 1: publish ----
async function publish() {
  try {
    if (!wallet.account) await chooseWallet();
    const b = await (await fetch("/pairs/build.json", { cache: "no-store" })).json();
    const tx = new Transaction();
    const up = tx.publish({ modules: b.modules, dependencies: b.dependencies });
    tx.transferObjects([up], wallet.account.address);
    const t = await exec(tx, "Publish");
    const types = t.objectTypes || {};
    const made = (t.effects?.changedObjects || []).filter((o) => o.idOperation === "Created");
    const byType = (part) => made.find((o) => (types[o.objectId] || "").includes(part))?.objectId;
    D.collection = byType("::pairs::Collection");
    D.cap = byType("::pairs::AdminCap");
    D.publisher = byType("::package::Publisher");
    D.pkg = (types[D.collection] || "").split("::")[0] || made.find((o) => o.outputState === "PackageWrite")?.objectId;
    D.digest = t.digest;
    save();
    toast("Contract published 🎉", "ok", 7000);
    say("Published. Next: set up.", "good");
  } catch (e) { say(`Publish: ${e?.message || e}`, "bad"); }
  render();
}

// ---- step 2: setup in one transaction ----
async function setup() {
  try {
    await findAdminIds();
    if (!D.cap || !D.publisher) throw new Error("This wallet does not hold the AdminCap and Publisher. Connect the wallet that published.");
    const team = $("#w-team").value.trim().toLowerCase();
    if (!isAddr(team)) throw new Error("The team wallet must be a full 0x… address (66 characters).");
    const buy = team; // both payout slots go to the team: 100% of mint SUI
    const traits = new Uint8Array(await (await fetch("/pairs/traits.bin", { cache: "no-store" })).arrayBuffer());
    if (traits.length !== 4444) throw new Error("traits.bin should be 4,444 bytes");
    const tx = new Transaction();
    const call = (fn, args) => tx.moveCall({ target: `${D.pkg}::pairs::${fn}`, arguments: args });
    const cap = tx.object(D.cap), c = tx.object(D.collection);
    if (!col?.traits_locked) {
      call("create_display", [cap, tx.object("0xd"), tx.object(D.publisher)]);
      call("add_traits", [cap, c, tx.pure.vector("u8", [...traits])]);
      call("lock_traits", [cap, c]);
    }
    call("set_base_url", [cap, c, tx.pure.string(ART)]);
    call("set_wallets", [cap, c, tx.pure.address(buy), tx.pure.address(team)]);
    await exec(tx, "Setup");
    toast("Setup done ✔", "ok", 6000); say("Set up. The sale stays closed until you open it.", "good");
  } catch (e) { say(`Setup: ${e?.message || e}`, "bad"); }
  await refresh();
}

// ---- step 3: price + sale ----
async function sale(open) {
  try {
    await findAdminIds();
    if (!D.cap) throw new Error("This wallet does not hold the AdminCap.");
    const tx = new Transaction();
    const cap = tx.object(D.cap), c = tx.object(D.collection);
    if (open) {
      const p = Number($("#price").value);
      if (!(p > 0)) throw new Error("Type the price in SUI for one pair first.");
      tx.moveCall({ target: `${D.pkg}::pairs::set_price`, arguments: [cap, c, tx.pure.u64(BigInt(Math.round(p * 1e9)))] });
    }
    tx.moveCall({ target: `${D.pkg}::pairs::set_sale`, arguments: [cap, c, tx.pure.bool(open)] });
    await exec(tx, open ? "Open sale" : "Close sale");
    say(open ? "Sale is OPEN. qsui.space/pairs can mint now." : "Sale closed.", "good");
  } catch (e) { say(`${e?.message || e}`, "bad"); }
  await refresh();
}

const toHex = (u) => [...u].map((b) => b.toString(16).padStart(2, "0")).join("");
function genKey() {
  const seed = crypto.getRandomValues(new Uint8Array(32));
  const pub = Ed25519Keypair.fromSecretKey(seed).getPublicKey().toRawBytes();
  $("#seed").textContent = toHex(seed); $("#ck").value = toHex(pub);
  try { localStorage.setItem("qsui-pairs-checker-pub", toHex(pub)); } catch {}
  $("#gen-out").hidden = false;
  say("New checker key made. Put the seed in Vercel as CHECKER_SEED, then switch the checker on with this public key.", "good");
}

async function setChecker() {
  try {
    await findAdminIds();
    if (!D.cap) throw new Error("This wallet does not hold the AdminCap.");
    const k = $("#ck").value.trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(k)) throw new Error("The key must be 64 hex characters.");
    const ready = await (await fetch("/api/pass", { cache: "no-store" })).json().catch(() => ({}));
    if (!ready.ready) throw new Error("CHECKER_SEED is not set in Vercel yet (or the site wasn't redeployed after setting it).");
    const tx = new Transaction();
    tx.moveCall({ target: `${D.pkg}::pairs::set_checker`, arguments: [tx.object(D.cap), tx.object(D.collection), tx.pure.vector("u8", k.match(/.{2}/g).map((b) => parseInt(b, 16)))] });
    await exec(tx, "Checker");
    say("Quantum-safe checker is ON.", "good");
  } catch (e) { say(`${e?.message || e}`, "bad"); }
  await refresh();
}

async function setPool() {
  try {
    await findAdminIds();
    if (!D.cap) throw new Error("This wallet does not hold the AdminCap.");
    const n = Number($("#pool-n").value);
    if (!(Number.isInteger(n) && n >= 1 && n <= 100)) throw new Error("Pool size must be a whole number from 1 to 100.");
    const tx = new Transaction();
    tx.moveCall({ target: `${D.pkg}::pairs::set_pool_target`, arguments: [tx.object(D.cap), tx.object(D.collection), tx.pure.u64(BigInt(n))] });
    await exec(tx, "Pool size");
    say(`Pool size is now ${n}.` + (n !== 20 ? " Remember: set it back to 20 before launch." : ""), "good");
  } catch (e) { say(`${e?.message || e}`, "bad"); }
  await refresh();
}

async function payout() {
  try {
    const tx = new Transaction();
    tx.moveCall({ target: `${D.pkg}::pairs::payout`, arguments: [tx.object(D.collection)] });
    await exec(tx, "Payout"); say("Paid out to both wallets.", "good");
  } catch (e) { say(`${e?.message || e}`, "bad"); }
  await refresh();
}

// ---- render ----
const sui = (m) => (Number(m?.value ?? m ?? 0) / 1e9).toLocaleString("en-US", { maximumFractionDigits: 3 });
function render() {
  const pub = !!(D.pkg && D.collection), set = !!col?.traits_locked, open = !!col?.sale_open;
  $("#s1").dataset.done = pub; $("#s2").dataset.done = set; $("#s3").dataset.done = open;
  $("#pub-btn").disabled = pub; $("#pub-btn").textContent = pub ? "Published ✔" : "Publish contract";
  $("#setup-btn").disabled = !pub; $("#setup-btn").textContent = set ? "Update wallets & art URL" : "Set up (display, art, traits, wallets)";
  $("#open-btn").disabled = !set; $("#close-btn").disabled = !open;
  $("#payout-btn").disabled = !pub;
  $("#pool-btn").disabled = !set;
  if (col?.pool_target && document.activeElement !== $("#pool-n")) $("#pool-n").value = col.pool_target;
  const ckOn = Array.isArray(col?.checker) ? col.checker.length > 0 : !!(col?.checker && String(col.checker).length);
  $("#s4").dataset.done = ckOn; $("#ck-btn").disabled = !set; $("#ck-btn").textContent = ckOn ? "Checker is ON ✔ (update key)" : "Switch on the checker";
  $("#ids").textContent = pub ? JSON.stringify({ pkg: D.pkg, collection: D.collection, cap: D.cap, publisher: D.publisher, digest: D.digest }, null, 1) : "—";
  $("#status").innerHTML = col
    ? `Minted <b>${col.minted} / 2,222</b> · Pool size <b>${col.pool_target}</b> · Pairs <b>${col.paired}</b> · Waiting for partner <b>${(col.pool || []).length}</b> · Observed <b>${col.opened}</b> · Quantum safe <b>${col.secured}</b><br>Price <b>${sui(col.price)} SUI per piece</b> · Sale <b>${col.sale_open ? "OPEN" : "closed"}</b> · Traits ${col.traits_locked ? "locked ✔" : "not loaded"}<br>Collected, not yet sent: <b>${sui(Number(col.for_qsui?.value ?? col.for_qsui ?? 0) + Number(col.for_team?.value ?? col.for_team ?? 0))} SUI</b><br>Payout wallets: ${esc(short(col.qsui_wallet || ""))} + ${esc(short(col.team_wallet || ""))}${col.qsui_wallet === col.team_wallet ? " (100% team)" : ""}<br>Art: ${esc(col.base_url || "not set")}`
    : pub ? "Reading…" : "Not published yet.";
}
async function refresh() { try { await readCollection(); } catch (e) { console.warn(e); } render(); }

document.addEventListener("DOMContentLoaded", async () => {
  await loadIds();
  $("#w-team").value = "0x0d1c12d495d07a65961ad59cc87b43dd0cfcc5175d8e0039bf16ef38def18c65"; // Entangled Pairs team wallet
  $$(".js-connect").forEach((b) => (b.onclick = () => (wallet.account ? disconnect() : chooseWallet().catch(() => {}))));
  onWallet((acc) => {
    $$(".js-connect").forEach((b) => (b.textContent = acc ? short(acc.address) : "Connect wallet"));
    $("#who").textContent = acc ? acc.address : "not connected";
    D.cap = null; D.publisher = null; findAdminIds().catch(() => {});
  });
  $("#pub-btn").onclick = publish; $("#setup-btn").onclick = setup;
  $("#open-btn").onclick = () => sale(true); $("#close-btn").onclick = () => sale(false);
  $("#payout-btn").onclick = payout;
  $("#ck-btn").onclick = setChecker;
  $("#pool-btn").onclick = setPool;
  $("#gen-btn").onclick = genKey;
  $("#seed-copy").onclick = () => navigator.clipboard?.writeText($("#seed").textContent).then(() => toast("Seed copied", "ok"));
  try { const k = localStorage.getItem("qsui-pairs-checker-pub"); if (k) $("#ck").value = k; } catch {}
  $("#copy").onclick = () => navigator.clipboard?.writeText($("#ids").textContent).then(() => toast("Copied", "ok"));
  await refresh();
  autoReconnect();
});

// Burn page: connect wallet, set up a burn, and watch every order burn day by day.
import { SuiGraphQLClient } from "@mysten/sui/graphql";
import { Transaction, coinWithBalance } from "@mysten/sui/transactions";
import { getWallets } from "@mysten/wallet-standard";
import { CONFIG, VAULT_READY } from "./config.js";
import { loadLedger, coinMeta, feeRawOf, feeSplit, dailySlices, scheduledBy, normAddr, normType, DAY } from "./ledger.js";
import { voxelDroplet } from "./voxels.js";
import * as fx from "./effects.js";
import { dancer } from "./dancer.js";
import { $, $$, short, esc, toRaw, fromRaw, toast, fmtDate, wireCommon } from "./util.js";

const client = new SuiGraphQLClient({ url: CONFIG.GRAPHQL_URL, network: CONFIG.NETWORK });
const QSUI = normType(CONFIG.QSUI_TYPE);
const SUI = normType("0x2::sui::SUI");
const state = { wallet: null, account: null, balances: [], token: null, days: 30, ledger: null, metas: {}, tab: "all" };
let droplet = null;

// ---------------- wallet ----------------
const walletList = () => getWallets().get().filter((w) =>
  w.chains?.some((c) => c.startsWith("sui:")) && w.features["standard:connect"] &&
  (w.features["sui:signAndExecuteTransaction"] || w.features["sui:signAndExecuteTransactionBlock"]));

function openWalletModal() {
  const list = walletList(), box = $("#wallet-list");
  box.innerHTML = list.length ? "" : `<p class="muted">No Sui wallet found. Install <a href="https://slush.app" target="_blank" rel="noopener">Slush</a>, Suiet, Phantom or another Sui wallet, then reload this page.</p>`;
  for (const w of list) {
    const b = document.createElement("button");
    b.className = "wallet-opt";
    b.innerHTML = `<img src="${esc(w.icon)}" alt=""><span>${esc(w.name)}</span><i>→</i>`;
    b.onclick = () => connect(w);
    box.appendChild(b);
  }
  $("#wallet-modal").showModal();
}

async function connect(w, silent = false) {
  try {
    const res = await w.features["standard:connect"].connect(silent ? { silent: true } : undefined);
    const acc = (res?.accounts || w.accounts)[0];
    if (!acc) throw new Error("No account");
    state.wallet = w; state.account = acc;
    $("#wallet-modal").open && $("#wallet-modal").close();
    try { localStorage.setItem("qsui-wallet", w.name); } catch {}
    w.features["standard:events"]?.on("change", ({ accounts }) => { if (accounts?.length) { state.account = accounts[0]; onConnected(); } });
    onConnected(silent);
  } catch (e) {
    if (!silent) toast(`Wallet not connected: ${esc(e.message || e)}`, "err");
  }
}

async function disconnect() {
  try { await state.wallet?.features["standard:disconnect"]?.disconnect(); } catch {}
  Object.assign(state, { wallet: null, account: null, balances: [], token: null });
  try { localStorage.removeItem("qsui-wallet"); } catch {}
  renderWallet(); renderTokens(); renderPreview(); renderOrders();
}

function renderWallet() {
  $$(".js-connect").forEach((b) => { b.textContent = state.account ? short(state.account.address) : "Connect wallet"; b.classList.toggle("connected", !!state.account); });
  $("#vault-form").classList.toggle("locked", !state.account);
}

async function onConnected(silent) {
  renderWallet();
  if (!silent) toast(`Connected <b>${short(state.account.address)}</b>`, "ok");
  await loadBalances();
  renderOrders();
}

async function loadBalances() {
  const sel = $("#token-select");
  sel.innerHTML = `<option>Loading your tokens…</option>`;
  try {
    let cursor = null, all = [];
    do {
      const r = await client.listBalances({ owner: state.account.address, cursor, limit: 50 });
      all.push(...r.balances); cursor = r.hasNextPage ? r.cursor : null;
    } while (cursor);
    const rows = await Promise.all(all.filter((b) => BigInt(b.balance) > 0n).map(async (b) => ({ type: normType(b.coinType), raw: BigInt(b.balance), ...(await coinMeta(client, b.coinType)) })));
    rows.sort((a, b) => (a.type === QSUI ? -1 : b.type === QSUI ? 1 : a.symbol.localeCompare(b.symbol)));
    state.balances = rows;
  } catch (e) {
    console.error(e);
    state.balances = [];
    toast("Couldn't load your balances from Sui. Try again in a moment.", "err");
  }
  renderTokens();
}

// ---------------- form ----------------
function renderTokens() {
  const sel = $("#token-select");
  if (!state.account) { sel.innerHTML = `<option>Connect a wallet first</option>`; sel.disabled = true; $("#token-bal").textContent = ""; return; }
  sel.disabled = false;
  sel.innerHTML = state.balances.map((b, i) => `<option value="${i}">${esc(b.symbol)} — ${fromRaw(b.raw, b.decimals)}</option>`).join("") + `<option value="custom">Other token (paste coin type)…</option>`;
  const keep = state.token ? state.balances.findIndex((b) => b.type === state.token.type) : -1;
  sel.value = keep >= 0 ? keep : state.balances.length ? 0 : "custom";
  onTokenChange();
}

async function onTokenChange() {
  const v = $("#token-select").value;
  $("#custom-type-wrap").hidden = v !== "custom";
  if (v === "custom") {
    const t = $("#custom-type").value.trim();
    state.token = null;
    if (/^0x[0-9a-fA-F]+::\w+::\w+$/.test(t)) {
      const m = await coinMeta(client, t);
      let raw = 0n;
      try { raw = BigInt((await client.getBalance({ owner: state.account.address, coinType: t })).balance.balance); } catch {}
      state.token = { type: normType(t), raw, ...m };
    }
  } else state.token = state.balances[+v] || null;
  $("#token-bal").textContent = state.token ? `Balance ${fromRaw(state.token.raw, state.token.decimals)} ${state.token.symbol}` : "";
  $("#amount-unit").textContent = state.token?.symbol || "";
  renderPreview();
}

function setDays(d) {
  state.days = Math.max(CONFIG.MIN_DAYS, Math.min(CONFIG.MAX_DAYS, d | 0 || 1));
  $$(".chip[data-days]").forEach((c) => c.classList.toggle("on", +c.dataset.days === state.days));
  renderPreview();
}

function scheduleTable(slices, decimals, sym, statusFn) {
  return `<table class="sched"><thead><tr><th>Day</th><th>Date</th><th>Burn</th><th>Left after</th>${statusFn ? "<th>Status</th>" : ""}</tr></thead><tbody>` +
    slices.map((s, i) => {
      const left = slices[slices.length - 1].cumulative - s.cumulative;
      return `<tr${statusFn ? ` class="${statusFn(s, i)}"` : ""}><td>${s.day}</td><td>${fmtDate(s.at, true)}</td><td>${fromRaw(s.amount, decimals)} ${esc(sym)}</td><td>${fromRaw(left, decimals)}</td>${statusFn ? `<td>${({ done: "Burned ✓", due: "Due now", wait: "Waiting" })[statusFn(s, i)]}</td>` : ""}</tr>`;
    }).join("") + "</tbody></table>";
}

async function renderPreview() {
  const tok = state.token;
  const raw = tok ? toRaw($("#amount").value, tok.decimals) : null;
  const days = state.days, ok = raw && raw > 0n;
  $("#pv-amount").textContent = ok ? `${fromRaw(raw, tok.decimals)} ${tok.symbol}` : "—";
  $("#pv-days").textContent = `${days} day${days > 1 ? "s" : ""}`;
  $("#pv-end").textContent = `until ${fmtDate(Date.now() + days * DAY)}`;
  $("#pv-daily").textContent = ok ? `${fromRaw(raw / BigInt(days), tok.decimals)} ${tok.symbol}` : "—";
  $("#pv-table").innerHTML = ok ? scheduleTable(dailySlices(raw, days, Date.now()), tok.decimals, tok.symbol) : `<p class="muted">Enter an amount to see the day-by-day schedule.</p>`;

  const btn = $("#ignite");
  let reason = "";
  if (!VAULT_READY) reason = "Vault not configured";
  else if (!state.account) reason = "Connect wallet";
  else if (!tok) reason = "Choose a token";
  else if (!ok) reason = "Enter an amount";
  else if (raw > tok.raw) reason = `Not enough ${tok.symbol}`;
  else {
    const feeRaw = await feeRawOf(client);
    const qm = await coinMeta(client, QSUI);
    const have = state.balances.find((b) => b.type === QSUI)?.raw ?? 0n;
    const need = feeRaw + BigInt(days) + (tok.type === QSUI ? raw : 0n);
    if (have < need) reason = `Need ${fromRaw(need, qm.decimals, 0)} QSUI incl. fee`;
  }
  btn.disabled = !!reason;
  btn.querySelector("span").textContent = reason || `Burn ${ok ? fromRaw(raw, tok.decimals) + " " + tok.symbol : ""} over ${days} days`;
}

async function ignite() {
  const tok = state.token, days = state.days;
  const raw = toRaw($("#amount").value, tok.decimals);
  const feeRaw = await feeRawOf(client);
  const btn = $("#ignite");
  btn.disabled = true; btn.classList.add("busy"); btn.querySelector("span").textContent = "Check your wallet…";
  try {
    const tx = new Transaction();
    tx.setSender(state.account.address);
    tx.transferObjects([coinWithBalance({ type: tok.type, balance: raw })], CONFIG.VAULT_ADDRESS);
    // fee: 60% burned right now, 40% (+ days base units, which record the duration) to marketing
    const split = feeSplit(feeRaw);
    tx.transferObjects([coinWithBalance({ type: QSUI, balance: split.burn })], CONFIG.BURN_ADDRESS);
    tx.transferObjects([coinWithBalance({ type: QSUI, balance: split.mkt + BigInt(days) })], CONFIG.FEE_ADDRESS);

    const w = state.wallet;
    let r;
    if (w.features["sui:signAndExecuteTransaction"]) {
      r = await w.features["sui:signAndExecuteTransaction"].signAndExecuteTransaction({
        transaction: { toJSON: () => tx.toJSON({ client, supportedIntents: [] }) }, account: state.account, chain: CONFIG.CHAIN,
      });
    } else {
      r = await w.features["sui:signAndExecuteTransactionBlock"].signAndExecuteTransactionBlock({ transactionBlock: tx, account: state.account, chain: CONFIG.CHAIN });
    }
    btn.querySelector("span").textContent = "Confirming on Sui…";
    const res = await client.waitForTransaction({ digest: r.digest, timeout: 60_000 });
    if (res.$kind !== "Transaction") throw new Error(res.FailedTransaction?.status?.error?.message || "Transaction failed on-chain");
    droplet?.burst();
    toast(`🔥 Burn started: ${fromRaw(raw, tok.decimals)} ${esc(tok.symbol)} over ${days} days. <a href="${CONFIG.EXPLORER_TX}${r.digest}" target="_blank" rel="noopener">View transaction</a>`, "ok", 10000);
    $("#amount").value = "";
    await loadBalances();
    // the indexer can trail by a few seconds
    for (let i = 0; i < 6; i++) { await refreshLedger(); if (state.ledger?.orders.some((o) => o.digest === r.digest)) break; await new Promise((s) => setTimeout(s, 3000)); }
    state.tab = "mine"; $$(".tab").forEach((t) => t.classList.toggle("on", t.dataset.tab === "mine")); renderOrders();
    $("#furnace").scrollIntoView({ behavior: "smooth" });
  } catch (e) {
    toast(`Burn not sent: ${esc(e.message || e)}`, "err", 8000);
  } finally {
    btn.classList.remove("busy");
    renderPreview();
  }
}

// ---------------- furnace ----------------
async function refreshLedger() {
  try {
    const l = await loadLedger(client);
    const types = [...new Set(l.orders.map((o) => o.coinType))];
    await Promise.all(types.map(async (t) => (state.metas[t] = await coinMeta(client, t))));
    state.ledger = l;
    $("#furnace-status").textContent = `Read from Sui · ${new Date().toLocaleTimeString()}`;
  } catch (e) {
    console.error(e);
    $("#furnace-status").textContent = "Couldn't reach Sui right now. Retrying…";
  }
  renderOrders(); renderStats();
}

function renderOrders() {
  const box = $("#orders");
  if (!state.ledger) { box.innerHTML = `<div class="empty">Reading the vault from Sui…</div>`; return; }
  let list = [...state.ledger.orders].reverse();
  if (state.tab === "mine") list = state.account ? list.filter((o) => o.owner === normAddr(state.account.address)) : [];
  if (!list.length) {
    box.innerHTML = `<div class="empty">${state.tab === "mine" && !state.account ? "Connect a wallet to see your burns." : "No burns yet. The furnace is waiting for the first one."}</div>`;
    return;
  }
  const now = Date.now();
  box.innerHTML = list.map((o) => {
    const m = state.metas[o.coinType] || { decimals: 9, symbol: o.coinType.split("::").pop() };
    const pct = Number((o.burned * 10000n) / o.amount) / 100;
    const done = o.burned >= o.amount;
    const daysIn = Math.min(o.days, Math.floor((now - o.start) / DAY));
    const nextAt = o.start + (daysIn + 1) * DAY;
    const slices = dailySlices(o.amount, o.days, o.start);
    const status = (s) => (o.burned >= s.cumulative ? "done" : s.at <= now ? "due" : "wait");
    return `<article class="order ${done ? "done" : ""}">
      <header><b>${esc(m.symbol)}</b><span class="tag">${done ? "Fully burned" : "Burning"}</span></header>
      <dl class="o-main">
        <div><dt>Amount</dt><dd>${fromRaw(o.amount, m.decimals)}</dd></div>
        <div><dt>Duration</dt><dd>${o.days} days</dd></div>
        <div><dt>Daily burn</dt><dd>${fromRaw(o.amount / BigInt(o.days), m.decimals)}</dd></div>
      </dl>
      <div class="prog"><i style="width:${pct}%"></i></div>
      <p class="o-line"><span>${fromRaw(o.burned, m.decimals, 2)} burned · ${pct.toFixed(1)}%</span><span>${done ? "Complete" : `Next burn in <b data-next="${nextAt}">…</b>`}</span></p>
      <dl class="o-meta">
        <div><dt>Started</dt><dd>${fmtDate(o.start)}</dd></div>
        <div><dt>Ends</dt><dd>${fmtDate(o.start + o.days * DAY)}</dd></div>
        <div><dt>Owner</dt><dd><a href="${CONFIG.EXPLORER_ACCOUNT}${o.owner}" target="_blank" rel="noopener">${short(o.owner)}</a></dd></div>
        <div><dt>Order tx</dt><dd><a href="${CONFIG.EXPLORER_TX}${o.digest}" target="_blank" rel="noopener">${short(o.digest, 5)}</a></dd></div>
      </dl>
      <details><summary>Day-by-day schedule (${o.days} slices)</summary><div class="tablebox">${scheduleTable(slices, m.decimals, m.symbol, status)}</div></details>
    </article>`;
  }).join("");
  tick();
}

function renderStats() {
  const l = state.ledger; if (!l) return;
  const active = l.orders.filter((o) => o.burned < o.amount).length;
  const qd = state.metas[QSUI]?.decimals ?? 9;
  fx.countUp($("#st-orders"), l.orders.length, (v) => Math.round(v).toLocaleString());
  fx.countUp($("#st-active"), active, (v) => Math.round(v).toLocaleString());
  fx.countUp($("#st-tokens"), new Set(l.orders.map((o) => o.coinType)).size, (v) => Math.round(v).toLocaleString());
  $("#st-qsui").textContent = fromRaw((l.burned[QSUI] || 0n) + (l.feeBurned || 0n), qd, 0);
}

function tick() {
  $$("[data-next]").forEach((el) => {
    let s = Math.max(0, Math.floor((+el.dataset.next - Date.now()) / 1000));
    el.textContent = s === 0 ? "a few minutes" : `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  });
}

// ---------------- boot ----------------
document.addEventListener("DOMContentLoaded", async () => {
  wireCommon();
  droplet = voxelDroplet($("#vox"));
  $$(".js-connect").forEach((b) => b.addEventListener("click", () => (state.account ? disconnect() : openWalletModal())));
  $("#wallet-close").onclick = () => $("#wallet-modal").close();
  $("#token-select").onchange = onTokenChange;
  $("#custom-type").oninput = () => { clearTimeout(window._ct); window._ct = setTimeout(onTokenChange, 400); };
  $("#amount").oninput = renderPreview;
  $("#max").onclick = () => {
    if (!state.token) return;
    let raw = state.token.raw;
    if (state.token.type === SUI) raw = raw > 50_000_000n ? raw - 50_000_000n : 0n; // keep gas
    $("#amount").value = fromRaw(raw, state.token.decimals, state.token.decimals).replace(/,/g, "");
    renderPreview();
  };
  $$(".chip[data-days]").forEach((c) => (c.onclick = () => { $("#custom-days").value = ""; setDays(+c.dataset.days); }));
  $("#custom-days").oninput = (e) => { if (e.target.value) setDays(+e.target.value); };
  $("#ignite").onclick = ignite;
  $$(".tab[data-tab]").forEach((t) => (t.onclick = () => { state.tab = t.dataset.tab; $$(".tab[data-tab]").forEach((x) => x.classList.toggle("on", x === t)); renderOrders(); }));
  $("#vault-addr").textContent = CONFIG.VAULT_ADDRESS;
  $("#vault-addr").href = CONFIG.EXPLORER_ACCOUNT + CONFIG.VAULT_ADDRESS;
  $("#fee-addr").href = CONFIG.EXPLORER_ACCOUNT + CONFIG.FEE_ADDRESS;
  renderWallet(); renderTokens(); setDays(30);
  setInterval(tick, 1000);
  setInterval(refreshLedger, 60_000);
  refreshLedger();
  dancer({ href: "#ignite-sec", say: "Pick a token!" });
  let name; try { name = localStorage.getItem("qsui-wallet"); } catch {}
  if (name) {
    const tryIt = () => { const w = walletList().find((x) => x.name === name); if (w && !state.account) connect(w, true); return !!w; };
    if (!tryIt()) getWallets().on("register", tryIt);
  }
});

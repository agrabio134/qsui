// Small Sui wallet helper (Wallet Standard): pick a wallet, connect, sign and execute.
import { getWallets } from "@mysten/wallet-standard";
import { CONFIG } from "./config.js";

const listeners = new Set();
export const wallet = { w: null, account: null };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const available = () => getWallets().get().filter((w) =>
  w.chains?.some((c) => c.startsWith("sui:")) && w.features["standard:connect"] &&
  (w.features["sui:signAndExecuteTransaction"] || w.features["sui:signAndExecuteTransactionBlock"]));

export const onWallet = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const emit = () => listeners.forEach((f) => f(wallet.account));

async function connectTo(w, silent = false) {
  const r = await w.features["standard:connect"].connect(silent ? { silent: true } : undefined);
  const acc = (r?.accounts || w.accounts)[0];
  if (!acc) throw new Error("No account");
  wallet.w = w; wallet.account = acc;
  try { localStorage.setItem("qsui-wallet", w.name); } catch {}
  w.features["standard:events"]?.on("change", ({ accounts }) => { if (accounts?.length) { wallet.account = accounts[0]; emit(); } });
  emit();
}

export function chooseWallet() {
  return new Promise((resolve, reject) => {
    let dlg = document.getElementById("wallet-modal-x");
    if (!dlg) {
      dlg = document.createElement("dialog"); dlg.id = "wallet-modal-x"; dlg.className = "wmodal";
      document.body.appendChild(dlg);
    }
    const list = available();
    dlg.innerHTML = `<div class="wm-head"><b>Connect a Sui wallet</b><button class="wm-x" aria-label="Close">×</button></div>` +
      (list.length ? list.map((w, i) => `<button class="wm-opt" data-i="${i}"><img src="${esc(w.icon)}" alt=""><span>${esc(w.name)}</span><i>→</i></button>`).join("")
        : `<p class="wm-none">No Sui wallet found. Install <a href="https://slush.app" target="_blank" rel="noopener">Slush</a> or another Sui wallet, then reload.</p>`);
    dlg.querySelector(".wm-x").onclick = () => { dlg.close(); reject(new Error("closed")); };
    dlg.querySelectorAll(".wm-opt").forEach((b) => (b.onclick = async () => {
      try { await connectTo(list[+b.dataset.i]); dlg.close(); resolve(wallet.account); } catch (e) { reject(e); }
    }));
    dlg.showModal();
  });
}

export async function disconnect() {
  try { await wallet.w?.features["standard:disconnect"]?.disconnect(); } catch {}
  wallet.w = null; wallet.account = null;
  try { localStorage.removeItem("qsui-wallet"); } catch {}
  emit();
}

export function autoReconnect() {
  let name; try { name = localStorage.getItem("qsui-wallet"); } catch {}
  if (!name) return;
  const tryIt = () => { const w = available().find((x) => x.name === name); if (w && !wallet.account) connectTo(w, true).catch(() => {}); return !!w; };
  if (!tryIt()) getWallets().on("register", tryIt);
}

export async function signAndExecute(tx, client) {
  const w = wallet.w;
  if (w.features["sui:signAndExecuteTransaction"]) {
    return w.features["sui:signAndExecuteTransaction"].signAndExecuteTransaction({
      transaction: { toJSON: () => tx.toJSON({ client, supportedIntents: [] }) }, account: wallet.account, chain: CONFIG.CHAIN,
    });
  }
  return w.features["sui:signAndExecuteTransactionBlock"].signAndExecuteTransactionBlock({ transactionBlock: tx, account: wallet.account, chain: CONFIG.CHAIN });
}

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const short = (a, n = 6) => (a ? `${a.slice(0, n)}…${a.slice(-4)}` : "");
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function toRaw(str, decimals) {
  str = String(str).trim().replace(/,/g, "");
  if (!/^\d*\.?\d*$/.test(str) || str === "" || str === ".") return null;
  const [i, f = ""] = str.split(".");
  if (f.length > decimals) return null;
  return BigInt(i || "0") * 10n ** BigInt(decimals) + BigInt((f + "0".repeat(decimals)).slice(0, decimals) || "0");
}
export function fromRaw(raw, decimals, maxFrac = 4) {
  raw = BigInt(raw);
  const base = 10n ** BigInt(decimals);
  const i = raw / base, f = raw % base;
  const fs = f.toString().padStart(decimals, "0").slice(0, maxFrac).replace(/0+$/, "");
  return i.toLocaleString("en-US") + (fs ? "." + fs : "");
}
export function toast(msg, kind = "info", ms = 4500) {
  const t = document.createElement("div");
  t.className = `toast ${kind}`;
  t.innerHTML = msg;
  $("#toasts").appendChild(t);
  setTimeout(() => t.classList.add("out"), ms);
  setTimeout(() => t.remove(), ms + 400);
}
export const fmtDate = (ms, withTime = false) =>
  new Date(ms).toLocaleString(undefined, withTime ? { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" } : { month: "short", day: "numeric", year: "numeric" });

export function wireCommon() {
  $$("[data-copy]").forEach((b) => (b.onclick = async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); } catch {}
    const old = b.dataset.label || b.textContent;
    b.dataset.label = old;
    b.classList.add("copied"); b.textContent = "Copied ✓";
    setTimeout(() => { b.classList.remove("copied"); b.textContent = old; }, 1600);
  }));
  const nav = $(".nav");
  if (nav) addEventListener("scroll", () => nav.classList.toggle("scrolled", scrollY > 30), { passive: true });
  const burger = $(".burger");
  if (burger) burger.onclick = () => document.body.classList.toggle("menu-open");
  $$(".nav-links a").forEach((a) => a.addEventListener("click", () => document.body.classList.remove("menu-open")));
}

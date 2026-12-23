// QSUI Forge — PFP & meme maker.
import { Canvas, FabricImage, Textbox } from "fabric";
import { SuiGraphQLClient } from "@mysten/sui/graphql";
import { Transaction, coinWithBalance } from "@mysten/sui/transactions";
import { CONFIG } from "./config.js";
import { coinMeta, normAddr, normType } from "./ledger.js";
import { CHARACTERS, LIMITED, limitedLive, ACCESSORIES, BACKGROUNDS, STYLES, TEMPLATES } from "./forge-assets.js";
import { wallet, chooseWallet, disconnect, autoReconnect, onWallet, signAndExecute } from "./wallet.js";
import { $, $$, esc, short, toast, fromRaw, wireCommon } from "./util.js";

const S = 1080;                                  // working size in pixels
const client = new SuiGraphQLClient({ url: CONFIG.GRAPHQL_URL, network: CONFIG.NETWORK });
const QSUI = normType(CONFIG.QSUI_TYPE);
const st = { bg: "grid", bgColor: "#1f5bff", style: "normal", unlocked: false, interacting: false, tab: "templates" };

// ---------------- canvas ----------------
const cv = new Canvas($("#stage"), { width: S, height: S, preserveObjectStacking: true, enableRetinaScaling: false, backgroundColor: "#020b1e", selectionColor: "rgba(92,200,255,.12)", selectionBorderColor: "#5cc8ff" });
let cornerScale = 3;
function fit() {
  const box = $("#stage-wrap").getBoundingClientRect();
  const d = Math.floor(Math.min(box.width, 720));
  cv.setDimensions({ width: d, height: d }, { cssOnly: true });
  cornerScale = S / d;
  cv.getObjects().forEach(styleControls);
  cv.calcOffset(); cv.requestRenderAll();
}
function styleControls(o) {
  o.set({ cornerColor: "#ffffff", cornerStrokeColor: "#1f5bff", borderColor: "#5cc8ff", cornerStyle: "circle", transparentCorners: false,
    cornerSize: 13 * cornerScale, touchCornerSize: 34 * cornerScale, borderScaleFactor: 2 * cornerScale, padding: 6 * cornerScale });
}
new ResizeObserver(fit).observe($("#stage-wrap"));

// ---------------- history (undo / redo) ----------------
const hist = { stack: [], i: -1, busy: false };
const snap = () => JSON.stringify({ c: cv.toObject(["qid", "premium"]), bg: st.bg, bgColor: st.bgColor, style: st.style });
function push() {
  if (hist.busy) return;
  hist.stack = hist.stack.slice(0, hist.i + 1); hist.stack.push(snap());
  if (hist.stack.length > 40) hist.stack.shift();
  hist.i = hist.stack.length - 1; updUndo();
}
async function restore(k) {
  hist.busy = true;
  const d = JSON.parse(hist.stack[k]);
  st.style = d.style; st.bgColor = d.bgColor;
  await cv.loadFromJSON(d.c);
  cv.getObjects().forEach(styleControls);
  st.bg = d.bg; markActive();
  hist.i = k; hist.busy = false; cv.requestRenderAll(); updUndo(); selection();
}
const updUndo = () => { $("#undo").disabled = hist.i <= 0; $("#redo").disabled = hist.i >= hist.stack.length - 1; };
cv.on("object:modified", push);

// ---------------- backgrounds ----------------
function paint(id) {
  const c = document.createElement("canvas"); c.width = c.height = S;
  const x = c.getContext("2d");
  const rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(42);
  if (id === "grid") {
    const g = x.createRadialGradient(540, 420, 40, 540, 540, 760); g.addColorStop(0, "#1a4cff"); g.addColorStop(.45, "#071a52"); g.addColorStop(1, "#020815");
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.strokeStyle = "rgba(92,200,255,.35)"; x.lineWidth = 2;
    for (let i = -12; i <= 12; i++) { x.beginPath(); x.moveTo(540 + i * 40, 640); x.lineTo(540 + i * 220, S); x.stroke(); }
    for (let k = 0; k < 9; k++) { const y = 640 + Math.pow(k / 8, 1.8) * 440; x.globalAlpha = .25 + k / 12; x.beginPath(); x.moveTo(0, y); x.lineTo(S, y); x.stroke(); }
    x.globalAlpha = 1;
    for (let i = 0; i < 140; i++) { x.fillStyle = `rgba(191,232,255,${rnd() * .8})`; const r = rnd() * 2.4; x.fillRect(rnd() * S, rnd() * 600, r, r); }
  } else if (id === "furnace") {
    const g = x.createRadialGradient(540, 1150, 60, 540, 900, 900); g.addColorStop(0, "#ffd24d"); g.addColorStop(.3, "#ff6a1f"); g.addColorStop(.65, "#5c1205"); g.addColorStop(1, "#140302");
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 120; i++) { x.fillStyle = `rgba(255,${140 + rnd() * 100 | 0},60,${rnd() * .8})`; x.beginPath(); x.arc(rnd() * S, rnd() * S, 2 + rnd() * 7, 0, 7); x.fill(); }
  } else if (id === "ocean") {
    const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, "#0a3fb8"); g.addColorStop(1, "#010a24"); x.fillStyle = g; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 60; i++) { const r = 4 + rnd() * 34, cx = rnd() * S, cy = rnd() * S; x.strokeStyle = "rgba(191,232,255,.35)"; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke(); x.fillStyle = "rgba(255,255,255,.5)"; x.beginPath(); x.arc(cx - r * .35, cy - r * .35, r * .2, 0, 7); x.fill(); }
  } else if (id === "sunset") {
    const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, "#2a1b6b"); g.addColorStop(.5, "#ff5fa2"); g.addColorStop(.75, "#ffb35c"); g.addColorStop(1, "#ffe6a8"); x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.fillStyle = "#fff3c4"; x.beginPath(); x.arc(540, 700, 220, 0, 7); x.fill();
    x.fillStyle = "#2a1b6b"; for (let k = 0; k < 7; k++) x.fillRect(320, 640 + k * 34, 440, 8 + k * 3);
  } else if (id === "pixelstars") {
    x.fillStyle = "#070b22"; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) { const p = rnd() > .9 ? 12 : 6; x.fillStyle = ["#ffffff", "#5cc8ff", "#ffe36a", "#ff7ad9"][i % 4]; x.fillRect(Math.floor(rnd() * 90) * 12, Math.floor(rnd() * 90) * 12, p, p); }
    x.fillStyle = "#1f5bff"; for (let a = 0; a < 6.28; a += .02) { const r = 150; x.fillRect(Math.round((820 + Math.cos(a) * r) / 12) * 12, Math.round((240 + Math.sin(a) * r * .5) / 12) * 12, 12, 12); }
  } else if (id === "holo") {
    const g = x.createLinearGradient(0, 0, S, S);
    ["#9bf6ff", "#bdb2ff", "#ffc6ff", "#fdffb6", "#caffbf", "#a0c4ff"].forEach((c2, i, a) => g.addColorStop(i / (a.length - 1), c2));
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.globalAlpha = .25; for (let i = 0; i < 30; i++) { x.fillStyle = i % 2 ? "#fff" : "#7ad7ff"; x.fillRect(0, i * 36, S, 14); }
  }
  return c.toDataURL("image/jpeg", 0.92);
}
async function setBackground(id, { record = true } = {}) {
  const b = BACKGROUNDS.find((x) => x.id === id);
  if (b?.premium && !st.unlocked) return askUnlock();
  st.bg = id;
  if (!b || b.kind === "none") { cv.backgroundImage = null; cv.backgroundColor = ""; }
  else if (b.kind === "color") { cv.backgroundImage = null; cv.backgroundColor = st.bgColor; }
  else {
    const src = b.kind === "draw" ? paint(id) : b.src;
    const img = await FabricImage.fromURL(src, { crossOrigin: "anonymous" });
    coverImage(img, b.crop);
    cv.backgroundImage = img; cv.backgroundColor = "#020b1e";
  }
  markActive(); cv.requestRenderAll(); if (record) push();
}
function coverImage(img, crop) {
  const iw = img.width, ih = img.height, s = Math.max(S / iw, S / ih);
  let left = (S - iw * s) / 2;
  if (crop === "left") left = 0;
  img.set({ scaleX: s, scaleY: s, left, top: (S - ih * s) / 2, originX: "left", originY: "top" });
}
async function uploadBackground(file) {
  const url = URL.createObjectURL(file);
  const img = await FabricImage.fromURL(await toDataURL(url));
  coverImage(img); cv.backgroundImage = img; st.bg = "upload"; markActive(); cv.requestRenderAll(); push();
}
const toDataURL = (url) => new Promise((res) => { const i = new Image(); i.onload = () => { const c = document.createElement("canvas"); const k = Math.min(1, 1600 / Math.max(i.width, i.height)); c.width = i.width * k; c.height = i.height * k; c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); res(c.toDataURL("image/jpeg", .9)); }; i.src = url; });

// ---------------- adding things ----------------
async function addImage(item, { x, y } = {}) {
  if (item.premium && !st.unlocked) return askUnlock();
  const img = await FabricImage.fromURL(item.src, { crossOrigin: "anonymous" });
  const w = (item.w || 0.4) * S;
  img.set({ originX: "center", originY: "center", left: (x ?? item.x ?? 0.5) * S, top: (y ?? item.y ?? 0.52) * S, imageSmoothing: !item.pixel });
  img.scale(w / img.width);
  img.qid = item.id; img.premium = !!item.premium;
  styleControls(img); cv.add(img); cv.setActiveObject(img); cv.requestRenderAll(); push();
  if (matchMedia("(max-width: 900px)").matches) $("#stage-wrap").scrollIntoView({ behavior: "smooth", block: "center" });
}
function addText(text, { top, font = "Anton", size = 104, fill = "#ffffff" } = {}) {
  const t = new Textbox(text, { width: 980, left: S / 2, top: top ?? S / 2, originX: "center", originY: "center", textAlign: "center",
    fontFamily: font, fontSize: size, fill, stroke: "#000000", strokeWidth: font === "Anton" ? 10 : 6, paintFirst: "stroke", lineHeight: 1.02, splitByGrapheme: false });
  t.qid = "text"; styleControls(t); cv.add(t); cv.setActiveObject(t); cv.requestRenderAll(); push();
  return t;
}
async function applyTemplate(t) {
  hist.busy = true;
  cv.clear(); cv.backgroundColor = "#020b1e";
  if (t.pfp) {
    await setBackground("grid", { record: false });
    await addImage(CHARACTERS[0], { y: 0.56 });
    await addImage(ACCESSORIES.find((a) => a.id === "shades"), { y: 0.6 });
    await addImage(ACCESSORIES.find((a) => a.id === "chain"), { y: 0.93 });
  } else {
    const img = await FabricImage.fromURL(t.bg, { crossOrigin: "anonymous" });
    coverImage(img); cv.backgroundImage = img; st.bg = "template";
    if (t.top) addText(t.top, { top: 110 });
    if (t.bottom) addText(t.bottom, { top: S - 110 });
  }
  cv.discardActiveObject(); markActive();
  hist.busy = false; cv.requestRenderAll(); push();
}

// ---------------- styles (post-processing on every render) ----------------
const tmp = document.createElement("canvas"); const tctx = tmp.getContext("2d", { willReadFrequently: true });
function applyStyle(ctx, id, light = false) {
  const c = ctx.canvas, W = c.width, H = c.height;
  if (id === "normal") return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (id === "pixel") {
    const n = 108; tmp.width = n; tmp.height = Math.round(n * H / W);
    tctx.imageSmoothingEnabled = true; tctx.drawImage(c, 0, 0, tmp.width, tmp.height);
    ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, W, H); ctx.drawImage(tmp, 0, 0, W, H);
  } else if (id === "comic") {
    const cell = 9; tmp.width = Math.ceil(W / cell); tmp.height = Math.ceil(H / cell);
    tctx.drawImage(c, 0, 0, tmp.width, tmp.height);
    const d = tctx.getImageData(0, 0, tmp.width, tmp.height).data;
    ctx.fillStyle = "#fff8e6"; ctx.fillRect(0, 0, W, H);
    for (let y = 0; y < tmp.height; y++) for (let x = 0; x < tmp.width; x++) {
      const i = (y * tmp.width + x) * 4, a = d[i + 3] / 255; if (a < 0.05) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2], lum = (r * .3 + g * .59 + b * .11) / 255;
      const k = 1.6;
      ctx.fillStyle = `rgb(${Math.min(255, r * k) | 0},${Math.min(255, g * k) | 0},${Math.min(255, b * k) | 0})`;
      ctx.beginPath(); ctx.arc(x * cell + cell / 2, y * cell + cell / 2, cell * (0.28 + (1 - lum) * 0.42), 0, 6.283); ctx.fill();
    }
  } else if (!light) {
    const im = ctx.getImageData(0, 0, W, H), p = im.data;
    if (id === "cartoon") {
      const L = new Float32Array(W * H);
      for (let i = 0, j = 0; i < p.length; i += 4, j++) {
        let r = p[i], g = p[i + 1], b = p[i + 2];
        const m = (r + g + b) / 3; r = m + (r - m) * 1.35; g = m + (g - m) * 1.35; b = m + (b - m) * 1.35;
        p[i] = Math.round(r / 51) * 51; p[i + 1] = Math.round(g / 51) * 51; p[i + 2] = Math.round(b / 51) * 51;
        L[j] = m;
      }
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const j = y * W + x, gx = L[j + 1] - L[j - 1], gy = L[j + W] - L[j - W];
        if (gx * gx + gy * gy > 2600) { const i = j * 4; p[i] = p[i + 1] = p[i + 2] = 12; }
      }
    } else if (id === "glitch") {
      const src = new Uint8ClampedArray(p), sh = 14;
      for (let y = 0; y < H; y++) {
        const band = ((y / 54) | 0) % 7 === 3 ? 38 : 0;
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4, xr = Math.min(W - 1, x + sh + band), xb = Math.max(0, x - sh + band);
          p[i] = src[(y * W + xr) * 4]; p[i + 2] = src[(y * W + xb) * 4 + 2]; p[i + 1] = src[(y * W + Math.min(W - 1, x + band)) * 4 + 1];
        }
        if (y % 4 === 0) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; p[i] *= .8; p[i + 1] *= .8; p[i + 2] *= .8; }
      }
    } else if (id === "neon" || id === "holo") {
      for (let i = 0; i < p.length; i += 4) {
        let r = p[i], g = p[i + 1], b = p[i + 2]; const m = (r + g + b) / 3;
        r = m + (r - m) * 1.7; g = m + (g - m) * 1.7; b = m + (b - m) * 1.7;
        p[i] = (r - 128) * 1.25 + 128; p[i + 1] = (g - 128) * 1.25 + 128; p[i + 2] = (b - 128) * 1.25 + 140;
      }
    }
    ctx.putImageData(im, 0, 0);
    if (id === "neon") { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .35; ctx.filter = "blur(10px)"; ctx.drawImage(c, 0, 0); ctx.filter = "none"; }
    if (id === "holo") {
      ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = .55;
      const g = ctx.createLinearGradient(0, 0, W, H); ["#ff7ad9", "#7ad7ff", "#b6ff9e", "#ffe36a", "#a78bff"].forEach((c2, i) => g.addColorStop(i / 4, c2));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = .18; const sh = ctx.createLinearGradient(0, 0, W, 0); sh.addColorStop(.3, "transparent"); sh.addColorStop(.5, "#fff"); sh.addColorStop(.7, "transparent"); ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H);
    }
  }
  ctx.restore();
}
// text stays sharp and readable whatever the style
function redrawText(ctx) {
  if (st.style === "normal") return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  cv.getObjects().forEach((o) => { if (o instanceof Textbox && o.visible) o.render(ctx); });
  ctx.restore();
}
cv.on("after:render", ({ ctx }) => { if (ctx === cv.contextContainer) { applyStyle(ctx, st.style, st.interacting); redrawText(ctx); } });
cv.on("mouse:down", () => { st.interacting = true; });
cv.on("mouse:up", () => { if (st.interacting) { st.interacting = false; cv.requestRenderAll(); } });
function setStyle(id) {
  const s = STYLES.find((x) => x.id === id);
  if (s?.premium && !st.unlocked) return askUnlock();
  st.style = id; markActive(); cv.requestRenderAll(); push();
}

// ---------------- export & share ----------------
async function render() {
  cv.discardActiveObject(); cv.requestRenderAll();
  const out = cv.toCanvasElement(1);
  const ctx = out.getContext("2d");
  applyStyle(ctx, st.style); redrawText(ctx);
  if (!st.unlocked) {   // small credit, removed with the premium pack
    ctx.save(); ctx.font = "700 30px Outfit, sans-serif"; ctx.textAlign = "right";
    const t = "qsui.space", w = ctx.measureText(t).width;
    ctx.fillStyle = "rgba(2,11,30,.6)"; ctx.beginPath(); ctx.roundRect(S - w - 64, S - 76, w + 40, 50, 25); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText(t, S - 44, S - 40); ctx.restore();
  }
  return new Promise((r) => out.toBlob(r, "image/png"));
}
async function download() {
  const blob = await render();
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `qsui-forge-${Date.now()}.png`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast("Saved! Post it on X and tag <b>@QsuiOne</b> 💧", "ok");
}
const SHARE_TEXT = "Made my $QSUI meme at qsui.space 💧🔥 Sui is quantum. @QsuiOne #QSUI #Sui";
async function share() {
  const blob = await render();
  const file = new File([blob], "qsui-forge.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: SHARE_TEXT }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "qsui-forge.png"; a.click();
  window.open("https://x.com/intent/post?text=" + encodeURIComponent(SHARE_TEXT), "_blank", "noopener");
  toast("Image saved. Attach it to the post that just opened on X.", "ok", 7000);
}

// ---------------- premium unlock (QSUI, burned 100%) ----------------
const unlockKey = (a) => "qsui-forge-unlocked:" + normAddr(a);
// Ways to pay for premium: QSUI is always burned; ONE goes to FORGE_ONE_DEST (0x0 by default = burned).
const PAY = { qsui: { type: QSUI, price: () => CONFIG.FORGE_PRICE_QSUI, dest: CONFIG.BURN_ADDRESS, sym: "QSUI" } };
if (CONFIG.ONE_TYPE) PAY.one = { type: normType(CONFIG.ONE_TYPE), price: () => CONFIG.FORGE_PRICE_ONE, dest: CONFIG.FORGE_ONE_DEST || CONFIG.BURN_ADDRESS, sym: "ONE" };
async function priceRaw(k) { const p = PAY[k], m = await coinMeta(client, p.type); return p.price() * 10n ** BigInt(m.decimals) + CONFIG.FORGE_TAG; }
async function paidVia(a, k) {
  const p = PAY[k], want = await priceRaw(k), dest = normAddr(p.dest);
  let after = null;
  for (let i = 0; i < 20; i++) {
    const page = await client.listTransactions({ filter: { sender: a, affectedAddress: p.dest }, after, limit: 50, include: { balanceChanges: true } });
    for (const r of page.transactions) {
      if (r.Transaction && (r.Transaction.balanceChanges || []).some((c) => normAddr(c.address) === dest && normType(c.coinType) === p.type && BigInt(c.amount) === want)) return true;
    }
    if (!page.hasNextPage) return false; after = page.endCursor;
  }
  return false;
}
async function checkUnlocked() {
  const a = wallet.account?.address;
  if (!a) { setUnlocked(false); return; }
  try { if (localStorage.getItem(unlockKey(a))) return setUnlocked(true); } catch {}
  for (const k of Object.keys(PAY)) {
    try { if (await paidVia(a, k)) { try { localStorage.setItem(unlockKey(a), "1"); } catch {} return setUnlocked(true); } } catch (e) { console.warn(e); }
  }
  setUnlocked(false);
}
function setUnlocked(v) {
  st.unlocked = v;
  document.body.classList.toggle("unlocked", v);
  $("#pro-state").innerHTML = v ? `<b>Premium unlocked</b> · every item, Holo styles, no watermark` : `Premium pack: <b>${CONFIG.FORGE_PRICE_QSUI.toLocaleString()} QSUI</b>, 100% burned`;
  $("#unlock-btn").hidden = v;
}
function askUnlock() { $("#unlock-modal").showModal(); }
const payLabel = (k) => `${PAY[k].dest === CONFIG.BURN_ADDRESS || normAddr(PAY[k].dest) === normAddr(CONFIG.BURN_ADDRESS) ? "Burn" : "Pay"} ${PAY[k].price().toLocaleString()} ${PAY[k].sym} & unlock`;
async function payUnlock(k) {
  const btn = $(k === "one" ? "#pay-one" : "#pay-btn");
  try {
    if (!wallet.account) await chooseWallet();
    $$(".paybtn").forEach((b) => (b.disabled = true)); btn.textContent = "Check your wallet…";
    const amount = await priceRaw(k);
    const tx = new Transaction(); tx.setSender(wallet.account.address);
    tx.transferObjects([coinWithBalance({ type: PAY[k].type, balance: amount })], PAY[k].dest);
    const r = await signAndExecute(tx, client);
    btn.textContent = "Confirming on Sui…";
    const res = await client.waitForTransaction({ digest: r.digest, timeout: 60_000 });
    if (res.$kind !== "Transaction") throw new Error("Transaction failed on-chain");
    try { localStorage.setItem(unlockKey(wallet.account.address), "1"); } catch {}
    setUnlocked(true); $("#unlock-modal").close();
    toast(`🔥 ${PAY[k].price().toLocaleString()} ${PAY[k].sym} paid. Premium unlocked! <a href="${CONFIG.EXPLORER_TX}${r.digest}" target="_blank" rel="noopener">View transaction</a>`, "ok", 9000);
  } catch (e) {
    if (e?.message !== "closed") toast(`Not unlocked: ${esc(e?.message || e)}`, "err", 7000);
  } finally { $$(".paybtn").forEach((b) => (b.disabled = false)); $("#pay-btn").textContent = payLabel("qsui"); if (PAY.one) $("#pay-one").textContent = payLabel("one"); }
}

// ---------------- UI ----------------
const lock = (p) => (p ? `<span class="lock" title="Premium">★</span>` : "");
function renderPanels() {
  $("#p-templates").innerHTML = TEMPLATES.map((t) => `<button class="card tpl" data-tpl="${t.id}">${t.pfp ? `<span class="tpl-pfp">PFP</span>` : `<img src="${t.bg}" alt="" loading="lazy">`}<span>${esc(t.name)}</span></button>`).join("");
  $("#p-characters").innerHTML = CHARACTERS.map((c) => `<button class="card thumb" data-char="${c.id}"><img src="${c.src}" alt="" loading="lazy" ${c.pixel ? 'style="image-rendering:pixelated"' : ""}>${lock(c.premium)}${c.tag ? `<span class="ctag">${c.tag}</span>` : ""}<span>${esc(c.name)}</span></button>`).join("") +
    `<label class="card thumb soon"><span class="soon-ic">+</span><span>Your mascot</span><small>Upload any PNG</small><input type="file" accept="image/*" class="char-up" hidden></label>`;
  const lim = limitedLive() ? `<div class="limhead">❄ Q-mas limited edition · until 6 Jan</div>` + LIMITED.map((a) => `<button class="card thumb lim" data-acc="${a.id}"><img src="${a.src}" alt="" loading="lazy"><span class="ltag">LIMITED</span><span>${esc(a.name)}</span></button>`).join("") + `<div class="limhead">All accessories</div>` : "";
  $("#p-accessories").innerHTML = lim + ACCESSORIES.map((a) => `<button class="card thumb" data-acc="${a.id}"><img src="${a.src}" alt="" loading="lazy">${lock(a.premium)}<span>${esc(a.name)}</span></button>`).join("");
  $("#p-backgrounds").innerHTML = BACKGROUNDS.map((b) => `<button class="card thumb bgc" data-bg="${b.id}"><span class="sw" style="${swatch(b)}"></span>${lock(b.premium)}<span>${esc(b.name)}</span></button>`).join("") +
    `<label class="card thumb bgc"><span class="sw up">⇪</span><span>Upload photo</span><input type="file" accept="image/*" id="bg-upload" hidden></label>` +
    `<label class="card thumb bgc"><input type="color" id="bg-color" value="${st.bgColor}"><span>Pick colour</span></label>`;
  $("#p-styles").innerHTML = STYLES.map((s) => `<button class="card thumb sty" data-style="${s.id}"><span class="sw sty-${s.id}"></span>${lock(s.premium)}<span>${esc(s.name)}</span></button>`).join("");
  markActive();
}
function swatch(b) {
  const m = { grid: "radial-gradient(circle at 50% 40%,#1a4cff,#020815)", arena: "url(/media/bg.jpg) center/cover", city: "url(/media/intro.jpg) left/cover", furnace: "radial-gradient(circle at 50% 110%,#ffd24d,#ff6a1f 30%,#140302 80%)",
    ocean: "linear-gradient(#0a3fb8,#010a24)", sunset: "linear-gradient(#2a1b6b,#ff5fa2,#ffe6a8)", pixelstars: "#070b22", holo: "linear-gradient(135deg,#9bf6ff,#ffc6ff,#fdffb6,#a0c4ff)", plain: "#1f5bff", none: "repeating-conic-gradient(#333 0 25%,#555 0 50%) 0/16px 16px" };
  return "background:" + (m[b.id] || "#222");
}
function markActive() {
  $$("[data-bg]").forEach((e) => e.classList.toggle("on", e.dataset.bg === st.bg));
  $$("[data-style]").forEach((e) => e.classList.toggle("on", e.dataset.style === st.style));
}
function setTab(t) {
  st.tab = t;
  $$(".tab").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  $$(".panel-body").forEach((p) => (p.hidden = p.id !== "p-" + t));
}

// selection toolbar
function selection() {
  const o = cv.getActiveObject();
  const bar = $("#selbar");
  bar.hidden = !o;
  if (!o) return;
  const isText = o instanceof Textbox;
  $("#sel-text-row").hidden = !isText;
  $("#sel-size").value = Math.round((o.scaleX || 1) * 100);
  $("#sel-rot").value = Math.round(o.angle || 0);
  if (isText) { $("#sel-text").value = o.text; $("#sel-font").value = o.fontFamily; $("#sel-color").value = o.fill; }
}
cv.on("selection:created", selection); cv.on("selection:updated", selection); cv.on("selection:cleared", selection);
cv.on("object:scaling", selection); cv.on("object:rotating", selection);

function act(fn) { const o = cv.getActiveObject(); if (!o) return; fn(o); o.setCoords(); cv.requestRenderAll(); }

function wire() {
  wireCommon();
  $$(".tab").forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-tpl],[data-char],[data-acc],[data-bg],[data-style]");
    if (!t) return;
    if (t.dataset.tpl) applyTemplate(TEMPLATES.find((x) => x.id === t.dataset.tpl));
    else if (t.dataset.char) addImage(CHARACTERS.find((x) => x.id === t.dataset.char));
    else if (t.dataset.acc) addImage([...ACCESSORIES, ...LIMITED].find((x) => x.id === t.dataset.acc));
    else if (t.dataset.bg) setBackground(t.dataset.bg);
    else if (t.dataset.style) setStyle(t.dataset.style);
  });
  document.addEventListener("change", (e) => {
    if (e.target.id === "bg-upload" && e.target.files[0]) uploadBackground(e.target.files[0]);
    if ((e.target.id === "char-upload" || e.target.classList.contains("char-up")) && e.target.files[0]) toDataURL(URL.createObjectURL(e.target.files[0])).then((src) => addImage({ id: "upload", src, w: 0.5 }));
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "bg-color") { st.bgColor = e.target.value; setBackground("plain", { record: false }); }
  });
  // text tab
  $("#add-top").onclick = () => addText("TOP TEXT", { top: 110 });
  $("#add-bottom").onclick = () => addText("BOTTOM TEXT", { top: S - 110 });
  $("#add-text").onclick = () => addText($("#new-text").value.trim() || "SUI IS QUANTUM", { font: $("#new-font").value, size: $("#new-font").value === "Press Start 2P" ? 56 : 96 });
  // selection tools
  $("#sel-size").oninput = (e) => act((o) => { const k = e.target.value / 100; o.set({ scaleX: Math.sign(o.scaleX || 1) * k, scaleY: k }); });
  $("#sel-rot").oninput = (e) => act((o) => o.rotate(+e.target.value));
  $("#sel-size").onchange = $("#sel-rot").onchange = push;
  $("#sel-flip").onclick = () => { act((o) => o.set("flipX", !o.flipX)); push(); };
  $("#sel-up").onclick = () => { act((o) => cv.bringObjectForward(o)); push(); };
  $("#sel-down").onclick = () => { act((o) => cv.sendObjectBackwards(o)); push(); };
  $("#sel-dup").onclick = async () => { const o = cv.getActiveObject(); if (!o) return; const c = await o.clone(["qid", "premium"]); c.set({ left: o.left + 40, top: o.top + 40 }); styleControls(c); cv.add(c); cv.setActiveObject(c); cv.requestRenderAll(); push(); };
  $("#sel-del").onclick = () => { const o = cv.getActiveObject(); if (!o) return; cv.remove(o); cv.discardActiveObject(); cv.requestRenderAll(); push(); };
  $("#sel-text").oninput = (e) => act((o) => o.set("text", e.target.value));
  $("#sel-font").onchange = (e) => { act((o) => o.set({ fontFamily: e.target.value, strokeWidth: e.target.value === "Anton" ? 10 : 6 })); push(); };
  $("#sel-color").oninput = (e) => act((o) => o.set("fill", e.target.value));
  $("#sel-text").onchange = $("#sel-color").onchange = push;
  addEventListener("keydown", (e) => {
    if (e.target.matches("input,textarea,select") || cv.getActiveObject()?.isEditing) return;
    if ((e.key === "Delete" || e.key === "Backspace") && cv.getActiveObject()) { e.preventDefault(); $("#sel-del").click(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? $("#redo").click() : $("#undo").click(); }
  });
  $("#undo").onclick = () => hist.i > 0 && restore(hist.i - 1);
  $("#redo").onclick = () => hist.i < hist.stack.length - 1 && restore(hist.i + 1);
  $("#clear").onclick = () => { cv.getObjects().slice().forEach((o) => cv.remove(o)); cv.discardActiveObject(); cv.requestRenderAll(); push(); };
  $$(".js-download").forEach((b) => (b.onclick = download));
  $$(".js-share").forEach((b) => (b.onclick = share));
  $("#unlock-btn").onclick = askUnlock;
  $("#pay-btn").onclick = () => payUnlock("qsui");
  if (PAY.one) { $("#pay-one").onclick = () => payUnlock("one"); $("#pay-one").textContent = payLabel("one"); $$(".one-on").forEach((e) => (e.hidden = false)); $$(".one-off").forEach((e) => (e.hidden = true)); }
  $$(".price-one").forEach((e) => (e.textContent = CONFIG.FORGE_PRICE_ONE.toLocaleString()));
  $("#unlock-close").onclick = () => $("#unlock-modal").close();
  $("#pay-btn").textContent = payLabel("qsui");
  $$(".price").forEach((e) => (e.textContent = CONFIG.FORGE_PRICE_QSUI.toLocaleString()));
  $$(".js-connect").forEach((b) => (b.onclick = () => (wallet.account ? disconnect() : chooseWallet().catch(() => {}))));
  onWallet((acc) => {
    $$(".js-connect").forEach((b) => { b.textContent = acc ? short(acc.address) : "Connect wallet"; b.classList.toggle("connected", !!acc); });
    checkUnlocked();
  });
}

async function loadFeatured() {
  try {
    const list = await (await fetch("/forge/featured.json", { cache: "no-cache" })).json();
    $("#featured-grid").innerHTML = list.map((f) => `<figure class="feat"><img src="${esc(f.img)}" alt="${esc(f.title || "")}" loading="lazy"><figcaption><b>${esc(f.title || "")}</b><span>${f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.by)}</a>` : esc(f.by)}</span></figcaption></figure>`).join("");
  } catch {}
}

document.addEventListener("DOMContentLoaded", async () => {
  loadFeatured();
  wire(); renderPanels(); setTab("templates"); setUnlocked(false); fit();
  try { await Promise.all(["Anton", "Outfit", "Press Start 2P"].map((f) => document.fonts.load(`40px "${f}"`))); } catch {}
  await applyTemplate(TEMPLATES.find((t) => t.pfp));
  hist.stack = [snap()]; hist.i = 0; updUndo();
  autoReconnect();
});

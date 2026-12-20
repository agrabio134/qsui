// "SUI IS QUANTUM" intro. Swipe up / scroll / tap and the screen shatters into pixels that fly
// away, revealing the site underneath.
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

export function intro({ onEnter } = {}) {
  const el = document.getElementById("intro");
  if (!el || document.documentElement.classList.contains("no-intro")) { onEnter?.(); return; }
  const root = document.documentElement;
  root.classList.add("intro-lock");
  const vids = [...el.querySelectorAll("video")];
  vids.forEach((v) => { v.muted = true; v.play().catch(() => {}); });
  const touch = matchMedia("(pointer: coarse)").matches;
  el.querySelector(".intro-hint span").textContent = touch ? "Swipe up to enter" : "Scroll or click to enter";

  let gone = false, sy = null;
  const go = (x, y) => {
    if (gone) return; gone = true;
    try { sessionStorage.setItem("qsui-intro-seen", "1"); } catch {}
    shatter(el, x ?? innerWidth / 2, y ?? innerHeight * 0.6).then(() => {
      el.remove(); root.classList.remove("intro-lock");
    });
    root.classList.add("entering");
    setTimeout(() => root.classList.remove("entering"), 1600);
    onEnter?.();
  };
  addEventListener("wheel", (e) => { if (e.deltaY > 8) go(); }, { passive: true });
  el.addEventListener("click", (e) => go(e.clientX, e.clientY));
  el.addEventListener("touchstart", (e) => { sy = e.touches[0].clientY; }, { passive: true });
  el.addEventListener("touchmove", (e) => { if (sy !== null && sy - e.touches[0].clientY > 40) go(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
  addEventListener("keydown", (e) => { if (["ArrowDown", "PageDown", " ", "Enter"].includes(e.key)) { e.preventDefault(); go(); } });
}

function shatter(el, ox, oy) {
  return new Promise((done) => {
    const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
    // 1. freeze the current frame (video + backdrop) into a canvas
    const snap = document.createElement("canvas");
    snap.width = W * dpr; snap.height = H * dpr;
    const sc = snap.getContext("2d"); sc.scale(dpr, dpr);
    sc.fillStyle = "#020b1e"; sc.fillRect(0, 0, W, H);
    for (const v of el.querySelectorAll("video")) {
      const r = v.getBoundingClientRect();
      if (!r.width || v.readyState < 2) continue;
      const vw = v.videoWidth, vh = v.videoHeight, cover = getComputedStyle(v).objectFit === "cover";
      const s = cover ? Math.max(r.width / vw, r.height / vh) : Math.min(r.width / vw, r.height / vh);
      const dw = vw * s, dh = vh * s;
      sc.save();
      if (v.classList.contains("intro-blur")) sc.filter = "blur(24px) brightness(.55)";
      sc.beginPath(); sc.rect(r.left, r.top, r.width, r.height); sc.clip();
      try { sc.drawImage(v, r.left + (r.width - dw) / 2, r.top + (r.height - dh) / 2, dw, dh); } catch {}
      sc.restore();
    }
    // 2. swap the live intro for a canvas of flying tiles
    const cv = document.createElement("canvas");
    cv.className = "intro-shards"; cv.width = W * dpr; cv.height = H * dpr;
    el.appendChild(cv);
    el.classList.add("breaking");
    if (reduce) { el.style.transition = "opacity .4s"; el.style.opacity = 0; return setTimeout(done, 450); }
    const ctx = cv.getContext("2d");
    const size = Math.max(26, Math.round(Math.min(W, H) / 16));
    const tiles = [];
    const maxD = Math.hypot(Math.max(ox, W - ox), Math.max(oy, H - oy));
    for (let y = 0; y < H; y += size) for (let x = 0; x < W; x += size) {
      const cx = x + size / 2, cy = y + size / 2, dx = cx - ox, dy = cy - oy, d = Math.hypot(dx, dy) || 1;
      const sp = 700 + Math.random() * 1300;
      tiles.push({ x, y, vx: (dx / d) * sp * (0.6 + Math.random() * 0.6), vy: (dy / d) * sp * 0.7 - (500 + Math.random() * 900),
        rot: (Math.random() - 0.5) * 9, delay: (d / maxD) * 0.28 + Math.random() * 0.06 });
    }
    const T = 1.25, t0 = performance.now();
    const frame = (now) => {
      const t = (now - t0) / 1000;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
      // flash
      const fl = Math.max(0, 1 - t / 0.35);
      if (fl > 0) { ctx.globalAlpha = fl * 0.55; ctx.fillStyle = "#bfe8ff"; ctx.fillRect(0, 0, cv.width, cv.height); }
      for (const p of tiles) {
        const lt = Math.max(0, t - p.delay);
        const k = Math.min(1, lt / (T - p.delay));
        const e = k * k;
        const a = 1 - Math.min(1, lt / 0.9);
        if (a <= 0) continue;
        const sc2 = 1 - e * 0.7;
        const px = p.x + p.vx * lt * 0.55, py = p.y + p.vy * lt * 0.55 + 260 * lt * lt;
        ctx.globalAlpha = a;
        ctx.setTransform(dpr * sc2, 0, 0, dpr * sc2, (px + size / 2) * dpr, (py + size / 2) * dpr);
        ctx.rotate(p.rot * lt);
        ctx.drawImage(snap, p.x * dpr, p.y * dpr, size * dpr, size * dpr, -size / 2, -size / 2, size, size);
        if (lt > 0 && lt < 0.5) { ctx.globalAlpha = a * (1 - lt / 0.5); ctx.strokeStyle = "#5cc8ff"; ctx.lineWidth = 2; ctx.strokeRect(-size / 2, -size / 2, size, size); }
      }
      if (t < T + 0.1) requestAnimationFrame(frame); else done();
    };
    requestAnimationFrame(frame);
  });
}

// Site-wide background video. Clear in the hero, darker further down so text stays readable.
export function bgVideo({ dimFrom = 0.38, dimTo = 0.8, fixedDim = null } = {}) {
  const wrap = document.createElement("div");
  wrap.className = "bgv";
  const small = Math.min(screen.width, screen.height) < 700 || navigator.connection?.saveData;
  wrap.innerHTML = `<video muted loop playsinline autoplay preload="auto" poster="/media/bg.jpg" src="/media/${small ? "bg-sd" : "bg-hd"}.mp4"></video><div class="bgv-dim"></div>`;
  document.body.prepend(wrap);
  const v = wrap.querySelector("video"), dim = wrap.querySelector(".bgv-dim");
  v.muted = true;
  if (reduce) v.removeAttribute("autoplay"); else v.play().catch(() => addEventListener("pointerdown", () => v.play().catch(() => {}), { once: true }));
  document.addEventListener("visibilitychange", () => (document.hidden || reduce ? v.pause() : v.play().catch(() => {})));
  const set = () => {
    const k = fixedDim ?? dimFrom + (dimTo - dimFrom) * Math.min(1, scrollY / (innerHeight * 0.8));
    dim.style.opacity = k;
  };
  addEventListener("scroll", set, { passive: true }); set();
}

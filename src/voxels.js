// QSUI liquid droplet — a 3D droplet of glossy bubbles built from the logo that breaks into particles,
// orbits, rises as embers and reassembles as you scroll. Plain 2D canvas, no libraries.
import { CELLS } from "./droplet-cells.js";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const GRID = 28;
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const FIRE = [[255, 236, 160], [255, 160, 40], [255, 90, 30], [200, 40, 20]];
const fireAt = (t) => {
  const i = Math.min(FIRE.length - 2, Math.floor(t * (FIRE.length - 1)));
  const f = t * (FIRE.length - 1) - i, a = FIRE[i], b = FIRE[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
};

export function voxelDroplet(canvas) {
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, dpr = 1;
  const mouse = { x: -1e4, y: -1e4, nx: 0, ny: 0 };
  let burst = -1e4;

  // two layers give the droplet thickness, so it reads as 3D when it turns
  const vox = [];
  for (const layer of [-0.5, 0.5]) {
    for (const [c, r, col] of CELLS) {
      vox.push({
        hx: c - GRID / 2 + 0.5, hy: r - GRID / 2 + 0.5, hz: layer,
        rgb: layer > 0 ? ((c) => [c[0] * 0.25, c[1] * 0.4, c[2] * 0.6 + 50])(hex(col)) : hex(col),
        front: layer < 0,
        rx: Math.random() * 1.2 - 0.1, ry: Math.random() * 1.2 - 0.1, rz: Math.random() * 800 - 400,
        ph: Math.random() * TAU, sp: 0.4 + Math.random() * 0.8, sz: 3 + Math.random() * 9,
        d: Math.random(), ox: 0, oy: 0, sx: 0, sy: 0, s: 0, a: 0, z: 0, col: "",
        rise: Math.random(),
      });
    }
  }
  const dust = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() * 1.6 + 0.4, v: 0.002 + Math.random() * 0.01, ph: Math.random() * TAU }));

  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  addEventListener("resize", resize);
  addEventListener("pointermove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.nx = e.clientX / W - 0.5; mouse.ny = e.clientY / H - 0.5; });
  addEventListener("pointerleave", () => { mouse.x = mouse.y = -1e4; });

  // ----- modes: each returns screen position / size / colour / alpha for voxel v -----
  const formAt = (cxF, cyF, sizeF) => (v, t, i, out) => {
    const cx = W * cxF(), cy = H * cyF(), cell = sizeF() / GRID;
    const ang = (reduce ? 0 : Math.sin(t * 0.45) * 0.42) + mouse.nx * 0.6;
    const tilt = mouse.ny * 0.25;
    const cos = Math.cos(ang), sin = Math.sin(ang);
    const x = v.hx * cos - v.hz * sin, z0 = v.hx * sin + v.hz * cos;
    const y = v.hy * Math.cos(tilt) - z0 * Math.sin(tilt), z = v.hy * Math.sin(tilt) + z0 * Math.cos(tilt);
    const p = 34 / (34 + z);
    out.x = cx + x * cell * p; out.y = cy + y * cell * p + (reduce ? 0 : Math.sin(t * 0.9) * 8);
    out.s = cell * p; out.z = z; out.a = 1;
    out.shade = v.front ? 0.78 + 0.22 * Math.abs(cos) : 1;
    out.fire = 0;
  };
  const scatter = (alpha) => (v, t, i, out) => {
    const p = 600 / (600 + v.rz);
    out.x = v.rx * W + Math.sin(t * 0.15 * v.sp + v.ph) * 40;
    out.y = v.ry * H + Math.cos(t * 0.12 * v.sp + v.ph) * 30;
    out.s = v.sz * p; out.z = v.rz; out.a = alpha * clamp(p, 0.3, 1); out.shade = 1; out.fire = 0;
  };
  const ring = (v, t, i, out) => {
    const n = vox.length, a = (i / n) * TAU * 3 + t * 0.08 * (v.front ? 1 : -1);
    const R = Math.min(W, H) * (0.42 + 0.06 * Math.sin(i * 0.7 + t * 0.4)) * (W < 700 ? 1.1 : 1.35);
    const x = Math.cos(a) * R, z = Math.sin(a) * R, y = Math.sin(a) * R * 0.28 + Math.sin(i + t) * 14;
    const p = 900 / (900 + z);
    out.x = W / 2 + x * p; out.y = H / 2 + y * p; out.s = (3 + v.sz * 0.5) * p; out.z = z;
    out.a = 0.42 * clamp(p, 0.3, 1); out.shade = 1; out.fire = 0;
  };
  const embers = (v, t, i, out) => {
    const k = (t * 0.05 * v.sp + v.rise) % 1;
    out.x = v.rx * W + Math.sin(t * 0.8 * v.sp + v.ph) * 26;
    out.y = H + 40 - k * (H + 120);
    out.s = (3 + v.sz * 0.75) * (1 - k * 0.55); out.z = v.rz;
    out.a = 0.9 * Math.sin(k * Math.PI); out.shade = 1; out.fire = k;
  };

  const MODES = {
    hero: formAt(() => (W < 860 ? 0.5 : 0.74), () => (W < 860 ? 0.27 : 0.52), () => (W < 860 ? Math.min(W * 0.74, H * 0.4) : Math.min(W * 0.42, H * 0.62))),
    right: formAt(() => (W < 960 ? 0.5 : 0.76), () => 0.5, () => Math.min(W < 960 ? W * 0.7 : W * 0.36, H * 0.56)),
    scatter: scatter(0.5),
    faint: scatter(0.28),
    ring, embers,
  };

  // sections declare their mode with data-vox
  let sections = [];
  const collect = () => (sections = [...document.querySelectorAll("[data-vox]")]);
  collect();
  addEventListener("load", collect);

  function modePair() {
    let base = 0;
    for (let i = 0; i < sections.length; i++) if (sections[i].getBoundingClientRect().top < H * 0.45) base = i;
    const next = sections[base + 1];
    let t = 0;
    if (next) t = clamp((H * 0.95 - next.getBoundingClientRect().top) / (H * 0.5));
    return [sections[base]?.dataset.vox || "hero", next?.dataset.vox || "hero", t];
  }

  const A = {}, B = {};
  let last = performance.now(), time = 0, visible = true;
  document.addEventListener("visibilitychange", () => (visible = !document.hidden));

  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    time += reduce ? 0 : dt;
    ctx.clearRect(0, 0, W, H);

    // dust
    for (const d of dust) {
      d.y -= d.v * dt * (reduce ? 0 : 1); if (d.y < -0.02) d.y = 1.02;
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(time * 1.5 + d.ph);
      ctx.fillStyle = "#9fd8ff";
      ctx.beginPath(); ctx.arc(d.x * W, d.y * H, d.s * 0.7, 0, TAU); ctx.fill();
    }

    const [ma, mb, tt] = modePair();
    const fa = MODES[ma] || MODES.hero, fb = MODES[mb] || MODES.hero;
    const bAge = (now - burst) / 1000, bAmt = bAge < 2.4 ? Math.sin(clamp(bAge / 2.4) * Math.PI) : 0;

    for (let i = 0; i < vox.length; i++) {
      const v = vox[i];
      fa(v, time, i, A);
      let o = A;
      const ti = ease(clamp((tt - v.d * 0.35) / 0.65));
      if (ti > 0) {
        fb(v, time, i, B);
        o = {
          x: A.x + (B.x - A.x) * ti, y: A.y + (B.y - A.y) * ti, s: A.s + (B.s - A.s) * ti, z: A.z + (B.z - A.z) * ti,
          a: A.a + (B.a - A.a) * ti, shade: A.shade + (B.shade - A.shade) * ti, fire: A.fire + (B.fire - A.fire) * ti,
        };
      }
      // cursor pushes voxels away, then they spring back
      let px = 0, py = 0;
      const dx = o.x - mouse.x, dy = o.y - mouse.y, dd = Math.hypot(dx, dy);
      if (dd < 130 && dd > 0.1) { const f = ((130 - dd) / 130) ** 2 * 60; px = (dx / dd) * f; py = (dy / dd) * f; }
      if (bAmt) { const bx = o.x - W / 2, by = o.y - H / 2, bl = Math.hypot(bx, by) || 1; px += (bx / bl) * 160 * bAmt * (0.4 + v.d); py += (by / bl) * 160 * bAmt * (0.4 + v.d) - 120 * bAmt * v.d; }
      v.ox += (px - v.ox) * 0.12; v.oy += (py - v.oy) * 0.12;
      v.sx = o.x + v.ox; v.sy = o.y + v.oy; v.s = o.s; v.z = o.z; v.a = o.a;
      let rgb = v.rgb;
      const fire = Math.max(o.fire, bAmt * (0.5 + v.d * 0.5));
      if (fire > 0.001) { const f = fireAt(Math.min(1, o.fire || v.d)); const m = Math.min(1, fire * 1.6); rgb = [rgb[0] + (f[0] - rgb[0]) * m, rgb[1] + (f[1] - rgb[1]) * m, rgb[2] + (f[2] - rgb[2]) * m]; }
      const sh = o.shade;
      v.col = `rgb(${rgb[0] * sh | 0},${rgb[1] * sh | 0},${rgb[2] * sh | 0})`;
    }
    vox.sort((a, b) => b.z - a.z);
    // liquid bubbles: each particle is a glossy droplet, not a square pixel
    for (const v of vox) {
      if (v.a <= 0.01) continue;
      const r = Math.max(0.8, v.s * 0.56);
      ctx.globalAlpha = v.a;
      ctx.fillStyle = v.col;
      ctx.beginPath(); ctx.arc(v.sx, v.sy, r, 0, TAU); ctx.fill();
      if (r > 2.5) {
        ctx.globalAlpha = v.a * 0.55;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(v.sx - r * 0.32, v.sy - r * 0.34, r * 0.3, 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(frame);

  return { burst: () => (burst = performance.now()), refresh: collect };
}

// Visual effects: boot loader, qubit field, scramble text, cursor, reveals, magnetic buttons
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const GLYPHS = "01░▒▓<>/\\|=+*#ΨΦψ∆λ⟨⟩";

export function scramble(el, finalText, dur = 900) {
  if (!el) return;
  if (finalText == null && el.children.length) return; // keep inner markup
  const text = finalText ?? el.dataset.text ?? el.textContent;
  el.dataset.text = text;
  if (reduce) { el.textContent = text; return; }
  const start = performance.now();
  cancelAnimationFrame(el._scr);
  const tick = (now) => {
    const p = Math.min(1, (now - start) / dur);
    const reveal = Math.floor(p * text.length);
    let out = "";
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (i < reveal || c === " ") out += c;
      else out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
    }
    el.textContent = out;
    if (p < 1) el._scr = requestAnimationFrame(tick);
    else el.textContent = text;
  };
  el._scr = requestAnimationFrame(tick);
}

export function bootLoader() {
  const boot = document.getElementById("boot");
  if (!boot) return Promise.resolve();
  const lines = [
    "> init qubit lattice ............ ok",
    "> load ML-DSA-65 keypair ........ ok",
    "> sync sui:mainnet epoch 1336 ... ok",
    "> condense droplet $QSUI ........ ok",
    "> furnace temperature ........... nominal",
  ];
  const log = boot.querySelector(".boot-log");
  const bar = boot.querySelector(".boot-bar i");
  return new Promise((res) => {
    if (reduce || sessionStorageSafe("qsui-booted")) { boot.remove(); return res(); }
    let i = 0;
    const step = () => {
      if (i < lines.length) {
        const d = document.createElement("div");
        d.textContent = lines[i];
        log.appendChild(d);
        bar.style.width = ((i + 1) / lines.length) * 100 + "%";
        i++;
        setTimeout(step, 170 + Math.random() * 120);
      } else {
        setTimeout(() => {
          boot.classList.add("done");
          setTimeout(() => { boot.remove(); res(); }, 600);
        }, 250);
      }
    };
    step();
  });
}

function sessionStorageSafe(k) {
  try { const v = sessionStorage.getItem(k); sessionStorage.setItem(k, "1"); return v; } catch { return null; }
}

// Qubit field: nodes flicker between |0> and |1>, entangle with nearby nodes and the cursor
export function qubitField(canvas) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  let w, h, dpr, nodes = [];
  const mouse = { x: -9999, y: -9999 };
  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.min(140, Math.floor((w * h) / 11000));
    nodes = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25,
      s: Math.random() < 0.5 ? 0 : 1, t: Math.random() * 400,
    }));
  };
  resize();
  addEventListener("resize", resize);
  canvas.parentElement.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
  });
  canvas.parentElement.addEventListener("pointerleave", () => { mouse.x = mouse.y = -9999; });

  let visible = true;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);

  const draw = () => {
    requestAnimationFrame(draw);
    if (!visible) return;
    ctx.clearRect(0, 0, w, h);
    // pixel grid
    ctx.strokeStyle = "rgba(56,189,248,0.045)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < w; x += 32) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); }
    for (let y = 0; y < h; y += 32) { ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); }
    ctx.stroke();

    for (const n of nodes) {
      if (!reduce) { n.x += n.vx; n.y += n.vy; }
      if (n.x < 0 || n.x > w) n.vx *= -1;
      if (n.y < 0 || n.y > h) n.vy *= -1;
      if (--n.t < 0) { n.s ^= 1; n.t = 200 + Math.random() * 500; }
      const dx = n.x - mouse.x, dy = n.y - mouse.y;
      const md = Math.hypot(dx, dy);
      if (md < 160) { n.x += dx / md * 0.6; n.y += dy / md * 0.6; }
    }
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < 120 && a.s === b.s) {
          ctx.strokeStyle = `rgba(34,211,238,${(1 - d / 120) * 0.35})`;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
      const md = Math.hypot(a.x - mouse.x, a.y - mouse.y);
      if (md < 200) {
        ctx.strokeStyle = `rgba(255,255,255,${(1 - md / 200) * 0.5})`;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
      }
      const size = a.s ? 3 : 2;
      ctx.fillStyle = a.s ? "#e0f7ff" : "#1e7bff";
      ctx.fillRect(Math.round(a.x - size / 2), Math.round(a.y - size / 2), size, size);
    }
  };
  draw();
}

export function cursor() {
  if (matchMedia("(pointer: coarse)").matches || reduce) return;
  const dot = document.createElement("div"); dot.className = "cur-dot";
  const ring = document.createElement("div"); ring.className = "cur-ring";
  document.body.append(dot, ring);
  let x = 0, y = 0, rx = 0, ry = 0;
  addEventListener("pointermove", (e) => { document.documentElement.classList.add("cur-on"); x = e.clientX; y = e.clientY; dot.style.transform = `translate(${x}px,${y}px)`; });
  const loop = () => {
    rx += (x - rx) * 0.16; ry += (y - ry) * 0.16;
    ring.style.transform = `translate(${rx}px,${ry}px)`;
    requestAnimationFrame(loop);
  };
  loop();
  document.addEventListener("pointerover", (e) => {
    ring.classList.toggle("hot", !!e.target.closest("a,button,input,select,label,.chip"));
  });
  document.documentElement.classList.add("has-cursor");
}

export function reveals() {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add("in");
      e.target.querySelectorAll("[data-scramble]").forEach((s) => scramble(s));
      if (e.target.matches("[data-scramble]")) scramble(e.target);
      io.unobserve(e.target);
    }
  }, { threshold: 0.18 });
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
  document.querySelectorAll("[data-hover-scramble]").forEach((el) => {
    el.addEventListener("mouseenter", () => scramble(el, null, 400));
  });
}

export function magnetic() {
  if (matchMedia("(pointer: coarse)").matches || reduce) return;
  document.querySelectorAll(".magnetic").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px,${(e.clientY - r.top - r.height / 2) * 0.25}px)`;
    });
    el.addEventListener("pointerleave", () => (el.style.transform = ""));
  });
}

export function tilt(el) {
  if (!el || matchMedia("(pointer: coarse)").matches || reduce) return;
  const host = el.parentElement;
  host.addEventListener("pointermove", (e) => {
    const r = host.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `rotateY(${px * 16}deg) rotateX(${-py * 16}deg)`;
  });
  host.addEventListener("pointerleave", () => (el.style.transform = ""));
}

export function countUp(el, to, fmt = (v) => v.toLocaleString()) {
  if (reduce) { el.textContent = fmt(to); return; }
  const start = performance.now(), from = 0, dur = 1200;
  const tick = (now) => {
    const p = Math.min(1, (now - start) / dur);
    const e = 1 - Math.pow(1 - p, 3);
    el.textContent = fmt(from + (to - from) * e);
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

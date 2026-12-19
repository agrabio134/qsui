// Dancing QSUI mascot, cut out of the dance clip. The video stores colour in the top half and the
// alpha mask in the bottom half (plain H.264, so it plays everywhere incl. iPhone); WebGL puts
// them back together with real transparency.
export function dancer({ href = "/burn", say = "Burn with me", showAfter = null } = {}) {
  if (sessionStorage.getItem?.("qsui-dancer-off")) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const wrap = document.createElement("div");
  wrap.className = "dancer";
  wrap.innerHTML = `<a class="dancer-hit" href="${href}" aria-label="${say}"><span class="dancer-say">${say}</span><canvas width="432" height="480"></canvas></a><button class="dancer-x" aria-label="Hide the dancing mascot">×</button>`;
  const css = document.createElement("style");
  css.textContent = `
  .dancer{position:fixed;right:clamp(4px,2vw,28px);bottom:0;z-index:45;height:min(26vh,230px);aspect-ratio:432/480;transform:translateY(110%);transition:transform .6s cubic-bezier(.2,1.4,.4,1)}
  .dancer.on{transform:none}
  .dancer-hit{display:block;width:100%;height:100%;position:relative}
  .dancer canvas{width:100%;height:100%;display:block;filter:drop-shadow(0 10px 24px rgba(31,91,255,.55))}
  .dancer-say{position:absolute;right:62%;top:4%;white-space:nowrap;font:700 14px "DM Sans",system-ui,sans-serif;color:#160600;background:#ff8a3d;padding:8px 14px;border-radius:999px 999px 4px 999px;box-shadow:0 8px 24px rgba(255,106,31,.45);animation:dsay 2.4s ease-in-out infinite}
  .dancer-x{position:absolute;right:0;top:0;width:26px;height:26px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(2,11,30,.8);color:#fff;font-size:15px;line-height:1;cursor:pointer;opacity:0;transition:opacity .2s}
  .dancer:hover .dancer-x,.dancer:focus-within .dancer-x{opacity:1}
  #toasts{right:auto!important;left:16px}
  @keyframes dsay{50%{transform:translateY(-5px) rotate(-2deg)}}
  @media (max-width:640px){.dancer{height:150px}.dancer-say{font-size:12px;padding:6px 10px}.dancer-x{opacity:1;width:22px;height:22px}}
  @media (prefers-reduced-motion:reduce){.dancer{transition:none}.dancer-say{animation:none}}`;
  document.head.appendChild(css);
  document.body.appendChild(wrap);

  const canvas = wrap.querySelector("canvas");
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true });
  if (!gl) { wrap.remove(); return; }
  const video = document.createElement("video");
  Object.assign(video, { src: "/media/qsui-dance.mp4", muted: true, loop: true, playsInline: true, autoplay: !reduce, preload: "auto" });
  video.setAttribute("playsinline", ""); video.setAttribute("muted", "");

  const vs = `attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}`;
  const fs = `precision mediump float;varying vec2 uv;uniform sampler2D t;void main(){vec3 c=texture2D(t,vec2(uv.x,uv.y*.5)).rgb;float a=texture2D(t,vec2(uv.x,.5+uv.y*.5)).r;gl_FragColor=vec4(c,a);}`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog); gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
  gl.clearColor(0, 0, 0, 0);

  let visible = true;
  const draw = () => {
    if (video.readyState >= 2 && visible) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(draw); else requestAnimationFrame(draw);
  };
  video.addEventListener("loadeddata", () => { draw(); if (!reduce) video.play().catch(() => {}); }, { once: true });
  video.load();

  // pause when the tab is hidden; start the dance again on the first tap if autoplay was blocked
  document.addEventListener("visibilitychange", () => { visible = !document.hidden; if (visible && !reduce) video.play().catch(() => {}); else video.pause(); });
  addEventListener("pointerdown", () => { if (video.paused && !reduce) video.play().catch(() => {}); }, { once: true });

  wrap.querySelector(".dancer-x").onclick = (e) => {
    e.preventDefault(); wrap.classList.remove("on");
    try { sessionStorage.setItem("qsui-dancer-off", "1"); } catch {}
    setTimeout(() => { video.pause(); wrap.remove(); }, 600);
  };

  // slide in: right away, or once a section (e.g. past the hero) scrolls into view
  if (!showAfter) requestAnimationFrame(() => wrap.classList.add("on"));
  else {
    const target = document.querySelector(showAfter);
    const check = () => wrap.classList.toggle("on", !target || target.getBoundingClientRect().top < innerHeight * 0.6);
    addEventListener("scroll", check, { passive: true }); check();
  }
}

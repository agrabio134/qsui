// Main page: lore, episodes, gallery, particles. The Burn Vault lives on /burn.
import { CONFIG } from "./config.js";
import * as fx from "./effects.js";
import { voxelDroplet } from "./voxels.js";
import { $, $$, wireCommon } from "./util.js";
import { dancer } from "./dancer.js";

const EPISODES = [
  ["ep1", "Awakening", "The droplet charges up in the valley"],
  ["ep2", "The Shadow", "Something waits in the classroom"],
  ["ep3", "The Machine", "Blue water against red steel"],
  ["ep4", "Escape Velocity", "Through the asteroid field"],
  ["ep5", "Cliffside", "An uneasy truce with the machine"],
  ["ep6", "Pixel Duel", "Round one, fight"],
  ["ep7", "Rewind", "Old film, same droplet"],
];
const ART = ["Night shift", "Undercover", "The Don", "Make it rain", "Money printer", "In the matrix", "GM class", "This is fine", "Flying private", "Paperwork"];

function media() {
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    const v = e.target;
    if (e.isIntersecting) { v.preload = "auto"; v.play().catch(() => {}); } else v.pause();
  }), { threshold: 0.35 });
  $$("video[data-auto]").forEach((v) => io.observe(v));

  const player = $("#ep-player"), list = $("#ep-list");
  list.innerHTML = EPISODES.map(([id, t, d], i) =>
    `<button class="ep ${i ? "" : "on"}" data-ep="${id}"><img src="media/${id}.jpg" alt="" loading="lazy"><span><b>Ep. ${i + 1} · ${t}</b><small>${d}</small></span></button>`).join("");
  list.addEventListener("click", (e) => {
    const b = e.target.closest(".ep"); if (!b) return;
    $$(".ep", list).forEach((x) => x.classList.toggle("on", x === b));
    player.poster = `media/${b.dataset.ep}.jpg`; player.src = `media/${b.dataset.ep}.mp4`;
    player.play().catch(() => {});
  });
  player.addEventListener("ended", () => $(".ep.on", list)?.nextElementSibling?.click());

  const strip = $("#strip");
  strip.innerHTML = ART.map((t, i) => `<button class="art" data-src="media/art${i + 1}.jpg"><img src="media/art${i + 1}.jpg" alt="QSUI droplet: ${t}" loading="lazy"><span>${t}</span></button>`).join("");
  const step = () => strip.querySelector(".art").offsetWidth + 16;
  $("#g-prev").onclick = () => strip.scrollBy({ left: -step(), behavior: "smooth" });
  $("#g-next").onclick = () => strip.scrollBy({ left: step(), behavior: "smooth" });
  const lb = $("#lightbox");
  strip.addEventListener("click", (e) => { const a = e.target.closest(".art"); if (!a) return; $("img", lb).src = a.dataset.src; $("img", lb).alt = a.textContent; lb.showModal(); });
  lb.addEventListener("click", () => lb.close());

  const ca = CONFIG.QSUI_TYPE.split("::")[0].slice(2);
  $("#addr").innerHTML = ca.match(/.{1,8}/g).map((c) => `<span>${c}</span>`).join("") + `<span class="tail">::qsui::QSUI</span>`;
  $$(".chap, .fact, .theater, .tok > *, .burn-cta").forEach((el) => el.classList.add("reveal"));
}

document.addEventListener("DOMContentLoaded", () => {
  wireCommon();
  media();
  voxelDroplet($("#vox"));
  fx.scramble($("#hero-title"), null, 900);
  fx.reveals();
  dancer({ href: "/burn", say: "Burn with me 🔥", showAfter: "#story" });
});

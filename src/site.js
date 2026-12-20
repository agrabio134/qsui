// Main page: lore, episodes, gallery, particles. The Burn Vault lives on /burn.
import { CONFIG } from "./config.js";
import * as fx from "./effects.js";
import { voxelDroplet } from "./voxels.js";
import { $, $$, wireCommon } from "./util.js";
import { dancer } from "./dancer.js";
import { intro, bgVideo } from "./intro.js";

const EPISODES = [
  ["ep1", "Awakening", "The droplet charges up in the valley"],
  ["ep2", "The Shadow", "Something waits in the classroom"],
  ["ep3", "The Machine", "Blue water against red steel"],
  ["ep4", "Escape Velocity", "Through the asteroid field"],
  ["ep5", "Cliffside", "An uneasy truce with the machine"],
  ["ep6", "Pixel Duel", "Round one, fight"],
  ["ep7", "Rewind", "Old film, same droplet"],
];
// Sui's post-quantum timeline. To add news: add an entry here (state: done | live | now | next) and rebuild.
const TIMELINE_CHECKED = "19 Dec 2026";
const TIMELINE = [
  ["Apr 2025", "done", "The plan is written", "Sui maps out how every part of the chain moves to post-quantum cryptography: signatures, hashing, encryption and zero-knowledge proofs.", "https://www.sui.io/blog/suis-post-quantum-signature-schemes"],
  ["Mar 2026", "done", "Address aliases launch", "The feature that later lets any account switch to a new key without changing its address.", "https://www.sui.io/blog/post-quantum-signatures-mainnet"],
  ["Jun 2026", "done", "Washington sets a deadline", "US Executive Order 14412 tells federal agencies to finish post-quantum key exchange by 2030 and signatures by 2031.", "https://www.sui.io/blog/suis-post-quantum-signature-schemes"],
  ["Aug 2026", "done", "Two NIST schemes picked", "Sui commits to ML-DSA-65 for accounts and SLH-DSA for high-value vaults, with quantum-safe keys derived from your existing recovery phrase.", "https://theblock.co/news/web3/2026-08-06-sui-post-quantum-signature-scheme-410968"],
  ["Oct 2026", "done", "Running on devnet", "ML-DSA-65 signatures go live on Sui devnet for builders to test.", "https://www.sui.io/blog/post-quantum-signatures-mainnet"],
  ["Nov 2026", "done", "Running on testnet", "The same signatures move to testnet ahead of mainnet.", "https://www.sui.io/blog/post-quantum-signatures-mainnet"],
  ["Dec 9, 2026", "live", "Live on Sui Mainnet", "Post-quantum signatures (ML-DSA-65, NIST FIPS 204) are live and optional. Rotate to a quantum-safe key with the same address, recovery phrase and assets. Ledger ships initial support.", "https://www.sui.io/blog/post-quantum-signatures-mainnet"],
  ["Dec 2026", "now", "Slush wallet, dev mode", "Post-quantum signing arrives in the Slush wallet's developer mode.", "https://www.sui.io/blog/post-quantum-signatures-mainnet"],
  ["Jan 2027", "next", "Quantum-safe by default", "Slush public release: new wallets get post-quantum addresses.", "https://www.sui.io/blog/post-quantum-signatures-mainnet"],
  ["Feb 2027", "next", "Validators upgrade too", "Mysticeti consensus signing and checkpoint signing move to ML-DSA-44.", "https://www.sui.io/blog/post-quantum-signatures-mainnet"],
  ["Q1 2027", "next", "Quantum-safe zkLogin", "Sign in with Google and others, now protected against quantum attacks.", "https://www.sui.io/blog/post-quantum-signatures-mainnet"],
];
const BADGE = { done: "Done", live: "Live", now: "In progress", next: "Roadmap" };

const ART = ["Night shift", "Undercover", "The Don", "Make it rain", "Money printer", "In the matrix", "GM class", "This is fine", "Flying private", "Paperwork"];

function timeline() {
  const host = (u) => new URL(u).hostname.replace(/^www\./, "");
  $("#tl").innerHTML = TIMELINE.map(([when, st, title, text, url]) =>
    `<article class="tli ${st}"><span class="dot"></span><div class="tlc"><div class="tlm"><time>${when}</time><span class="badge ${st}">${BADGE[st]}</span></div><h3>${title}</h3><p>${text}</p><a href="${url}" target="_blank" rel="noopener">Source: ${host(url)} ↗</a></div></article>`).join("");
  $("#tl-note").textContent = `Checked ${TIMELINE_CHECKED}. Roadmap dates are Sui's targets and can move.`;
}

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
  $$(".chap, .fact, .theater, .tok > *, .burn-cta, .tli").forEach((el) => el.classList.add("reveal"));
}

document.addEventListener("DOMContentLoaded", () => {
  bgVideo();
  wireCommon();
  timeline();
  media();
  voxelDroplet($("#vox"));
  intro({ onEnter: () => fx.scramble($("#hero-title"), null, 900) });
  fx.reveals();
  dancer({ href: "/burn", say: "Burn with me 🔥", showAfter: "#story" });
});

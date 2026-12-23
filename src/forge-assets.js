// QSUI Forge assets. Every accessory and the vector QSUI faces are original SVG drawn for this site.
// To add a project's character or accessory: add an entry below (svg or img url) and rebuild.

const svg = (w, h, body, defs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>`;
export const svgUrl = (s) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s);

// ---------- vector QSUI droplet with swappable faces ----------
const DROP = "M200 18C262 128 366 214 366 322 366 414 294 476 200 476 106 476 34 414 34 322 34 214 138 128 200 18Z";
const dropDefs = `<radialGradient id="g" cx=".38" cy=".42" r=".75"><stop offset="0" stop-color="#5b9bff"/><stop offset=".55" stop-color="#2459ff"/><stop offset="1" stop-color="#1233c2"/></radialGradient>`;
const body = `<path d="${DROP}" fill="url(#g)" stroke="#071a52" stroke-width="10" stroke-linejoin="round"/>
<ellipse cx="128" cy="232" rx="24" ry="48" fill="#fff" opacity=".55" transform="rotate(28 128 232)"/><ellipse cx="112" cy="300" rx="9" ry="12" fill="#fff" opacity=".45"/>`;
const eyeW = (x) => `<ellipse cx="${x}" cy="300" rx="38" ry="42" fill="#fff" stroke="#071a52" stroke-width="7"/>`;
const FACES = {
  angry: `${eyeW(146)}${eyeW(254)}<circle cx="158" cy="308" r="17" fill="#0b0b14"/><circle cx="242" cy="308" r="17" fill="#0b0b14"/><circle cx="164" cy="301" r="5" fill="#fff"/><circle cx="248" cy="301" r="5" fill="#fff"/>
    <path d="M98 246L188 278M302 246L212 278" stroke="#071a52" stroke-width="17" stroke-linecap="round"/><path d="M172 392Q200 372 228 392" fill="none" stroke="#071a52" stroke-width="9" stroke-linecap="round"/>`,
  happy: `<path d="M112 312Q146 262 180 312M220 312Q254 262 288 312" fill="none" stroke="#071a52" stroke-width="13" stroke-linecap="round"/>
    <path d="M146 362Q200 452 254 362Z" fill="#0b0b14" stroke="#071a52" stroke-width="6" stroke-linejoin="round"/><path d="M172 398Q200 430 228 398Q200 386 172 398Z" fill="#ff6b81"/>
    <ellipse cx="104" cy="356" rx="20" ry="11" fill="#ff7aa8" opacity=".55"/><ellipse cx="296" cy="356" rx="20" ry="11" fill="#ff7aa8" opacity=".55"/>`,
  smug: `${eyeW(146)}${eyeW(254)}<circle cx="160" cy="314" r="16" fill="#0b0b14"/><circle cx="268" cy="314" r="16" fill="#0b0b14"/>
    <path d="M106 300Q146 254 186 300Z M214 300Q254 254 294 300Z" fill="#2459ff" stroke="#071a52" stroke-width="7" stroke-linejoin="round"/>
    <path d="M166 390Q206 400 238 372" fill="none" stroke="#071a52" stroke-width="9" stroke-linecap="round"/>`,
  shocked: `${eyeW(146)}${eyeW(254)}<circle cx="146" cy="300" r="9" fill="#0b0b14"/><circle cx="254" cy="300" r="9" fill="#0b0b14"/>
    <path d="M110 236Q146 214 180 232M220 232Q254 214 290 236" fill="none" stroke="#071a52" stroke-width="12" stroke-linecap="round"/><ellipse cx="200" cy="398" rx="24" ry="30" fill="#0b0b14"/>`,
  laser: `${eyeW(146)}${eyeW(254)}<circle cx="158" cy="306" r="19" fill="#ff1f3d"/><circle cx="242" cy="306" r="19" fill="#ff1f3d"/>
    <path d="M98 246L188 278M302 246L212 278" stroke="#071a52" stroke-width="17" stroke-linecap="round"/><path d="M172 392Q200 372 228 392" fill="none" stroke="#071a52" stroke-width="9" stroke-linecap="round"/>`,
};
const qsuiFace = (f) => svg(400, 490, body + FACES[f], dropDefs);

// ---------- accessories ----------
const gold = `<linearGradient id="au" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2a8"/><stop offset=".45" stop-color="#ffc83d"/><stop offset="1" stop-color="#c77c00"/></linearGradient>`;
const ice = `<linearGradient id="ic" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#bfe8ff"/><stop offset="1" stop-color="#7cc4ff"/></linearGradient>`;
const A = {
  shades: svg(520, 170, `<path d="M20 30H500V52H470L452 128Q446 150 420 150H312Q288 150 282 128L268 74Q260 60 252 74L238 128Q232 150 208 150H100Q74 150 68 128L50 52H20Z" fill="#0c0c14" stroke="#000" stroke-width="6" stroke-linejoin="round"/>
    <path d="M86 62L110 62L80 128H64Z M318 62H342L312 128H296Z" fill="#fff" opacity=".28"/>`),
  pixel: svg(560, 140, `<g fill="#0a0a0a"><rect x="0" y="0" width="560" height="28"/><rect x="40" y="28" width="200" height="84"/><rect x="320" y="28" width="200" height="84"/><rect x="240" y="28" width="80" height="28"/><rect x="68" y="112" width="144" height="28"/><rect x="348" y="112" width="144" height="28"/></g>
    <g fill="#fff"><rect x="68" y="40" width="28" height="28"/><rect x="96" y="68" width="28" height="28"/><rect x="348" y="40" width="28" height="28"/><rect x="376" y="68" width="28" height="28"/></g>`),
  visor: svg(560, 160, `<path d="M30 60Q280 0 530 60L510 130Q280 90 50 130Z" fill="#5cc8ff" fill-opacity=".55" stroke="#bff0ff" stroke-width="6"/><path d="M80 70Q280 30 480 70" stroke="#fff" stroke-width="8" fill="none" opacity=".7" stroke-linecap="round"/>`),
  laser: svg(640, 220, `<g><circle cx="150" cy="110" r="70" fill="url(#lz)"/><circle cx="490" cy="110" r="70" fill="url(#lz)"/><circle cx="150" cy="110" r="22" fill="#fff"/><circle cx="490" cy="110" r="22" fill="#fff"/>
    <path d="M150 96L0 40V180L150 124Z M490 96L640 40V180L490 124Z" fill="#ff2a3d" opacity=".55"/></g>`, `<radialGradient id="lz"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#ff3b4f"/><stop offset="1" stop-color="#ff0022" stop-opacity="0"/></radialGradient>`),
  crown: svg(480, 330, `<path d="M40 300L20 90L130 180L240 30L350 180L460 90L440 300Z" fill="url(#au)" stroke="#8a5200" stroke-width="10" stroke-linejoin="round"/>
    <rect x="40" y="262" width="400" height="40" rx="10" fill="#ffd45e" stroke="#8a5200" stroke-width="8"/><circle cx="240" cy="200" r="30" fill="#2459ff" stroke="#fff" stroke-width="6"/><circle cx="120" cy="226" r="18" fill="#ff3b6b"/><circle cx="360" cy="226" r="18" fill="#3ddc97"/>
    <circle cx="20" cy="90" r="16" fill="#fff2a8"/><circle cx="240" cy="30" r="18" fill="#fff2a8"/><circle cx="460" cy="90" r="16" fill="#fff2a8"/>`, gold),
  beanie: svg(460, 330, `<path d="M40 250Q40 40 230 40Q420 40 420 250Z" fill="#1f5bff" stroke="#071a52" stroke-width="10"/><g stroke="#3d7bff" stroke-width="10">${[90, 140, 190, 240, 290, 340, 390].map((x) => `<path d="M${x} 90V245"/>`).join("")}</g>
    <rect x="20" y="226" width="420" height="84" rx="22" fill="#0e3bd1" stroke="#071a52" stroke-width="10"/><circle cx="230" cy="34" r="34" fill="#bfe8ff" stroke="#071a52" stroke-width="8"/>
    <path d="M230 238C246 258 262 272 262 286A32 32 0 0 1 198 286C198 272 214 258 230 238Z" fill="#fff"/>`),
  tophat: svg(420, 380, `<rect x="90" y="20" width="240" height="280" rx="14" fill="#111" stroke="#000" stroke-width="8"/><rect x="90" y="220" width="240" height="46" fill="#2459ff"/><ellipse cx="210" cy="320" rx="200" ry="46" fill="#151515" stroke="#000" stroke-width="8"/><rect x="104" y="36" width="24" height="170" rx="10" fill="#fff" opacity=".12"/>`),
  cap: svg(520, 300, `<path d="M70 210Q70 40 250 40Q430 40 430 210Z" fill="#ff6a1f" stroke="#5a1d00" stroke-width="10"/><path d="M60 206H500Q510 250 470 262Q300 290 60 250Z" fill="#e2520b" stroke="#5a1d00" stroke-width="10" stroke-linejoin="round"/>
    <circle cx="250" cy="42" r="16" fill="#5a1d00"/><text x="250" y="170" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="96" text-anchor="middle" fill="#fff">Q</text>`),
  wizard: svg(440, 480, `<path d="M220 10L380 400H60Z" fill="#4b2bb8" stroke="#1d0f57" stroke-width="10" stroke-linejoin="round"/><ellipse cx="220" cy="410" rx="210" ry="50" fill="#3a1f99" stroke="#1d0f57" stroke-width="10"/>
    <g fill="#ffe36a"><path d="M200 140l10 22 24 4-18 16 5 24-21-12-21 12 5-24-18-16 24-4z"/><circle cx="270" cy="280" r="10"/><circle cx="160" cy="320" r="8"/><circle cx="240" cy="210" r="6"/></g>
    <path d="M150 300 a60 30 -20 1 0 140 -40" fill="none" stroke="#5cc8ff" stroke-width="6" opacity=".8"/>`),
  halo: svg(440, 170, `<ellipse cx="220" cy="85" rx="190" ry="52" fill="none" stroke="url(#au)" stroke-width="26"/><ellipse cx="220" cy="85" rx="190" ry="52" fill="none" stroke="#fff6c2" stroke-width="6" opacity=".9"/>`, gold),
  party: svg(300, 380, `<path d="M150 20L270 350H30Z" fill="#ff4fa3" stroke="#6b0f3e" stroke-width="10" stroke-linejoin="round"/><path d="M110 130L210 160M80 220L240 260M50 310L260 340" stroke="#ffe36a" stroke-width="18"/><circle cx="150" cy="22" r="22" fill="#5cc8ff"/>`),
  chain: svg(520, 420, `<path d="M40 20Q260 300 480 20" fill="none" stroke="url(#au)" stroke-width="30" stroke-dasharray="34 10" stroke-linecap="round"/>
    <circle cx="260" cy="300" r="92" fill="url(#au)" stroke="#8a5200" stroke-width="10"/><circle cx="260" cy="300" r="70" fill="#1f5bff" stroke="#fff2a8" stroke-width="6"/>
    <path d="M260 250C280 276 298 292 298 312A38 38 0 0 1 222 312C222 292 240 276 260 250Z" fill="#fff"/>`, gold),
  ice: svg(560, 440, `<path d="M40 20Q280 300 520 20" fill="none" stroke="url(#ic)" stroke-width="34" stroke-dasharray="22 8"/>
    <rect x="130" y="250" width="300" height="130" rx="26" fill="url(#ic)" stroke="#e8f7ff" stroke-width="8"/>
    <text x="280" y="345" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="78" text-anchor="middle" fill="#1f5bff">QSUI</text>
    <g fill="#fff">${[[160, 270], [400, 270], [400, 360], [160, 360], [280, 262]].map(([x, y]) => `<path d="M${x} ${y - 14}l5 9 9 5-9 5-5 9-5-9-9-5 9-5z"/>`).join("")}</g>`, ice),
  onefinger: svg(300, 460, `<path d="M118 40Q118 16 142 16Q166 16 166 40V214H118Z" fill="#2f6bff" stroke="#071a52" stroke-width="10" stroke-linejoin="round"/>
    <path d="M60 220Q60 196 90 196H210Q244 196 244 230V330Q244 420 150 420Q60 420 60 330Z" fill="#2459ff" stroke="#071a52" stroke-width="10"/>
    <path d="M60 250H244M60 300H244" stroke="#071a52" stroke-width="7" opacity=".55"/><path d="M128 40V190" stroke="#fff" stroke-width="10" opacity=".35" stroke-linecap="round"/>`),
  foam: svg(360, 520, `<path d="M150 30Q150 6 178 6Q206 6 206 30V200H150Z" fill="#ffd400" stroke="#6b4c00" stroke-width="10"/><path d="M70 200Q70 176 104 176H260Q300 176 300 220V360L250 500H120L70 360Z" fill="#ffd400" stroke="#6b4c00" stroke-width="10" stroke-linejoin="round"/>
    <text x="185" y="330" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="88" text-anchor="middle" fill="#1f5bff">ONE</text><text x="185" y="410" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="46" text-anchor="middle" fill="#ff4f2f">#1</text>`),
  atom: svg(560, 560, `<g fill="none" stroke="#5cc8ff" stroke-width="10" opacity=".95"><ellipse cx="280" cy="280" rx="260" ry="90"/><ellipse cx="280" cy="280" rx="260" ry="90" transform="rotate(60 280 280)"/><ellipse cx="280" cy="280" rx="260" ry="90" transform="rotate(-60 280 280)"/></g>
    <g fill="#bff0ff"><circle cx="540" cy="280" r="16"/><circle cx="150" cy="58" r="16"/><circle cx="150" cy="502" r="16"/></g>`),
  fire: svg(420, 520, `<path d="M210 10C250 120 380 180 380 330C380 440 300 510 210 510C120 510 40 440 40 330C40 240 100 200 120 130C150 180 160 220 190 230C190 150 170 80 210 10Z" fill="url(#fi)"/><path d="M210 230C240 290 300 320 300 400C300 460 260 500 210 500C160 500 120 460 120 400C120 350 160 330 170 290C190 320 200 330 210 330Z" fill="#ffe36a"/>`,
    `<linearGradient id="fi" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff3b00"/><stop offset=".6" stop-color="#ff8a1f"/><stop offset="1" stop-color="#ffcf3d"/></linearGradient>`),
  sparkles: svg(400, 400, `<g fill="#fff6a8">${[[110, 110, 60], [290, 170, 42], [170, 300, 34], [320, 320, 24]].map(([x, y, r]) => `<path d="M${x} ${y - r}Q${x + r * 0.15} ${y - r * 0.15} ${x + r} ${y}Q${x + r * 0.15} ${y + r * 0.15} ${x} ${y + r}Q${x - r * 0.15} ${y + r * 0.15} ${x - r} ${y}Q${x - r * 0.15} ${y - r * 0.15} ${x} ${y - r}Z"/>`).join("")}</g>`),
  bolt: svg(260, 420, `<path d="M160 10L30 240H130L90 410L240 160H140Z" fill="#ffe36a" stroke="#8a5f00" stroke-width="10" stroke-linejoin="round"/>`),
  money: svg(460, 300, `${[0, 1, 2].map((i) => `<g transform="translate(${20 + i * 18} ${150 - i * 56}) rotate(${-6 + i * 4})"><rect width="380" height="120" rx="12" fill="#3aa65c" stroke="#145c2b" stroke-width="8"/><circle cx="190" cy="60" r="34" fill="#c8f0d2" stroke="#145c2b" stroke-width="6"/><text x="190" y="80" font-family="Arial Black,Arial" font-weight="900" font-size="50" text-anchor="middle" fill="#145c2b">$</text></g>`).join("")}`),
  gm: svg(420, 300, `<path d="M40 40H380Q400 40 400 60V200Q400 220 380 220H170L100 280L110 220H40Q20 220 20 200V60Q20 40 40 40Z" fill="#fff" stroke="#0b0b14" stroke-width="10" stroke-linejoin="round"/><text x="210" y="168" font-family="Arial Black,Arial" font-weight="900" font-size="104" text-anchor="middle" fill="#1f5bff">GM</text>`),
  burnit: svg(480, 200, `<rect x="10" y="10" width="460" height="180" rx="90" fill="#ff6a1f" stroke="#3a1000" stroke-width="10"/><text x="240" y="128" font-family="Arial Black,Arial" font-weight="900" font-size="78" text-anchor="middle" fill="#fff">BURN IT</text>`),
  wagmi: svg(480, 200, `<rect x="10" y="10" width="460" height="180" rx="24" fill="#1f5bff" stroke="#bfe8ff" stroke-width="10" transform="rotate(-4 240 100)"/><text x="240" y="130" font-family="Arial Black,Arial" font-weight="900" font-size="88" text-anchor="middle" fill="#fff" transform="rotate(-4 240 100)">WAGMI</text>`),
};

// ---------- catalogue ----------
// premium: unlocked with the one-time QSUI burn (see CONFIG.FORGE_PRICE_QSUI)

// ---------- ONE: an original "number one" character (fan-made, swap in official art when the ONE team sends it) ----------
const oneDefs = `<linearGradient id="og" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#dfe9ff"/><stop offset="1" stop-color="#9db8ff"/></linearGradient>`;
const ONE_BODY = "M150 70Q150 40 182 34L250 20Q290 14 290 54V410H350Q376 410 376 438V468Q376 494 350 494H110Q84 494 84 468V438Q84 410 110 410H170V150L118 162Q86 168 82 138L80 118Q78 92 104 84Z";
function oneChar(face, arm) {
  const eyes = {
    happy: `<path d="M178 230Q196 208 214 230M238 230Q256 208 274 230" stroke="#071a52" stroke-width="12" fill="none" stroke-linecap="round"/><path d="M190 290Q226 330 262 290" stroke="#071a52" stroke-width="11" fill="#ff6b81" stroke-linejoin="round"/>`,
    hype: `<circle cx="196" cy="226" r="20" fill="#fff" stroke="#071a52" stroke-width="8"/><circle cx="256" cy="226" r="20" fill="#fff" stroke="#071a52" stroke-width="8"/><circle cx="200" cy="228" r="9" fill="#071a52"/><circle cx="252" cy="228" r="9" fill="#071a52"/><path d="M184 282Q226 344 268 282Z" fill="#071a52"/><path d="M200 300Q226 320 252 300" fill="#ff6b81"/>`,
    smug: `<path d="M176 226H214M238 226H276" stroke="#071a52" stroke-width="12" stroke-linecap="round"/><circle cx="204" cy="232" r="7" fill="#071a52"/><circle cx="266" cy="232" r="7" fill="#071a52"/><path d="M196 296Q236 306 262 284" stroke="#071a52" stroke-width="10" fill="none" stroke-linecap="round"/>`,
  }[face];
  const armSvg = arm
    ? `<path d="M286 300Q340 300 352 250" stroke="#071a52" stroke-width="30" fill="none" stroke-linecap="round"/><path d="M286 300Q340 300 352 250" stroke="#e8efff" stroke-width="16" fill="none" stroke-linecap="round"/>
       <rect x="330" y="150" width="34" height="92" rx="17" fill="#e8efff" stroke="#071a52" stroke-width="9"/><rect x="318" y="226" width="62" height="54" rx="22" fill="#e8efff" stroke="#071a52" stroke-width="9"/>`
    : "";
  return svg(420, 520, `${armSvg}<path d="${ONE_BODY}" fill="url(#og)" stroke="#071a52" stroke-width="11" stroke-linejoin="round"/>
    <path d="M186 60L264 46" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".9"/><ellipse cx="190" cy="268" rx="0" ry="0"/>${eyes}
    <circle cx="176" cy="268" r="11" fill="#ff9ab0" opacity=".6"/><circle cx="282" cy="268" r="11" fill="#ff9ab0" opacity=".6"/>`, oneDefs);
}

export const CHARACTERS = [
  { id: "qsui-angry", name: "QSUI", src: svgUrl(qsuiFace("angry")), w: 0.5 },
  { id: "qsui-happy", name: "QSUI happy", src: svgUrl(qsuiFace("happy")), w: 0.5 },
  { id: "qsui-smug", name: "QSUI smug", src: svgUrl(qsuiFace("smug")), w: 0.5 },
  { id: "qsui-shocked", name: "QSUI shocked", src: svgUrl(qsuiFace("shocked")), w: 0.5 },
  { id: "qsui-laser", name: "QSUI laser", src: svgUrl(qsuiFace("laser")), w: 0.5, premium: true },
  { id: "qsui-dance-1", name: "Dance 1", src: "/forge/qsui-dance-1.webp", w: 0.62, y: 0.58 },
  { id: "qsui-dance-2", name: "Dance 2", src: "/forge/qsui-dance-2.webp", w: 0.62, y: 0.58 },
  { id: "qsui-dance-3", name: "Dance 3", src: "/forge/qsui-dance-3.webp", w: 0.62, y: 0.58 },
  { id: "qsui-pixel", name: "Pixel QSUI", src: "/forge/qsui-pixel.png", w: 0.5, pixel: true },
  { id: "one-happy", name: "ONE", src: svgUrl(oneChar("happy")), w: 0.42, tag: "ONE" },
  { id: "one-hype", name: "ONE #1", src: svgUrl(oneChar("hype", true)), w: 0.46, tag: "ONE" },
  { id: "one-smug", name: "ONE smug", src: svgUrl(oneChar("smug")), w: 0.42, tag: "ONE" },
];
// ---------- limited edition: Q-mas pack, live until LIMITED_UNTIL ----------
export const LIMITED_UNTIL = Date.UTC(2027, 0, 7); // 7 Jan 2027
export const limitedLive = () => Date.now() < LIMITED_UNTIL;
const X = {
  santa: svg(460, 380, `<path d="M40 300Q120 60 300 50Q400 46 420 150L380 170Q350 110 300 120Q220 140 230 300Z" fill="#e3262f" stroke="#5c0a0e" stroke-width="10" stroke-linejoin="round"/>
    <rect x="20" y="282" width="300" height="72" rx="36" fill="#fff" stroke="#c9d6ea" stroke-width="8"/><circle cx="410" cy="190" r="40" fill="#fff" stroke="#c9d6ea" stroke-width="8"/>`),
  snow: svg(500, 500, `<g stroke="#ffffff" stroke-width="9" stroke-linecap="round">${[[120, 120, 60], [360, 170, 44], [200, 340, 50], [400, 390, 30], [70, 420, 26]].map(([x, y, r]) =>
    [0, 60, 120].map((a) => `<line x1="${x - r}" y1="${y}" x2="${x + r}" y2="${y}" transform="rotate(${a} ${x} ${y})"/>`).join("")).join("")}</g>`),
  gift: svg(400, 420, `<rect x="40" y="170" width="320" height="230" rx="14" fill="#1f5bff" stroke="#071a52" stroke-width="10"/><rect x="20" y="120" width="360" height="70" rx="12" fill="#2f6bff" stroke="#071a52" stroke-width="10"/>
    <rect x="175" y="120" width="50" height="280" fill="#ffd24d" stroke="#071a52" stroke-width="8"/><path d="M200 120Q120 20 100 80Q90 120 200 120Q310 120 300 80Q280 20 200 120Z" fill="#ffd24d" stroke="#071a52" stroke-width="9"/>
    <text x="200" y="320" font-family="Arial Black,Arial" font-weight="900" font-size="64" text-anchor="middle" fill="#fff" opacity=".9">Q</text>`),
  cane: svg(220, 460, `<path d="M150 440V150Q150 60 100 60Q50 60 50 120" fill="none" stroke="#071a52" stroke-width="58" stroke-linecap="round"/><path d="M150 440V150Q150 60 100 60Q50 60 50 120" fill="none" stroke="#fff" stroke-width="40" stroke-linecap="round"/>
    <path d="M150 440V150Q150 60 100 60Q50 60 50 120" fill="none" stroke="#e3262f" stroke-width="40" stroke-dasharray="22 26"/>`),
  qmas: svg(760, 220, `<rect x="10" y="20" width="740" height="180" rx="90" fill="#0d6b3a" stroke="#04210f" stroke-width="10"/><text x="380" y="140" font-family="Arial Black,Arial" font-weight="900" font-size="88" text-anchor="middle" fill="#fff">MERRY Q-MAS</text>`),
};
export const LIMITED = [
  { id: "santa", name: "Santa hat", svg: X.santa, w: 0.44, y: 0.3, limited: true },
  { id: "snow", name: "Snowflakes", svg: X.snow, w: 0.9, y: 0.26, limited: true },
  { id: "gift", name: "Q gift", svg: X.gift, w: 0.24, x: 0.2, y: 0.8, limited: true },
  { id: "cane", name: "Candy cane", svg: X.cane, w: 0.14, x: 0.82, y: 0.7, limited: true },
  { id: "qmas", name: "Merry Q-mas", svg: X.qmas, w: 0.66, y: 0.12, limited: true },
].map((a) => ({ ...a, src: svgUrl(a.svg) }));
export const ACCESSORIES = [
  { id: "shades", name: "Shades", svg: A.shades, w: 0.4, y: 0.52 },
  { id: "pixel", name: "Deal with it", svg: A.pixel, w: 0.42, y: 0.52 },
  { id: "visor", name: "Quantum visor", svg: A.visor, w: 0.42, y: 0.52 },
  { id: "laser", name: "Laser eyes", svg: A.laser, w: 0.5, y: 0.52, premium: true },
  { id: "onefinger", name: "ONE finger", svg: A.onefinger, w: 0.16, x: 0.8, y: 0.62 },
  { id: "foam", name: "ONE foam finger", svg: A.foam, w: 0.2, x: 0.18, y: 0.66 },
  { id: "crown", name: "Crown", svg: A.crown, w: 0.32, y: 0.2, premium: true },
  { id: "beanie", name: "QSUI beanie", svg: A.beanie, w: 0.32, y: 0.2 },
  { id: "tophat", name: "Top hat", svg: A.tophat, w: 0.28, y: 0.17 },
  { id: "cap", name: "Cap", svg: A.cap, w: 0.34, y: 0.22 },
  { id: "wizard", name: "Quantum wizard", svg: A.wizard, w: 0.3, y: 0.14 },
  { id: "party", name: "Party hat", svg: A.party, w: 0.2, y: 0.14 },
  { id: "halo", name: "Halo", svg: A.halo, w: 0.34, y: 0.1, premium: true },
  { id: "chain", name: "Gold chain", svg: A.chain, w: 0.36, y: 0.8 },
  { id: "ice", name: "Iced-out chain", svg: A.ice, w: 0.4, y: 0.8, premium: true },
  { id: "atom", name: "Quantum orbit", svg: A.atom, w: 0.7, y: 0.5 },
  { id: "fire", name: "Fire", svg: A.fire, w: 0.22, x: 0.84, y: 0.78 },
  { id: "sparkles", name: "Sparkles", svg: A.sparkles, w: 0.26, x: 0.8, y: 0.22 },
  { id: "bolt", name: "Lightning", svg: A.bolt, w: 0.14, x: 0.18, y: 0.24 },
  { id: "money", name: "Bag", svg: A.money, w: 0.3, x: 0.78, y: 0.84 },
  { id: "gm", name: "GM bubble", svg: A.gm, w: 0.3, x: 0.76, y: 0.18 },
  { id: "burnit", name: "BURN IT", svg: A.burnit, w: 0.32, x: 0.24, y: 0.86 },
  { id: "wagmi", name: "WAGMI", svg: A.wagmi, w: 0.32, x: 0.74, y: 0.86 },
].map((a) => ({ ...a, src: svgUrl(a.svg) }));

// backgrounds: kind "draw" is painted procedurally at 1080px; "img" uses a file
export const BACKGROUNDS = [
  { id: "grid", name: "Quantum grid", kind: "draw" },
  { id: "arena", name: "Sky arena", kind: "img", src: "/media/bg.jpg" },
  { id: "city", name: "Night city", kind: "img", src: "/media/intro.jpg", crop: "left" },
  { id: "furnace", name: "Furnace", kind: "draw" },
  { id: "ocean", name: "Deep ocean", kind: "draw" },
  { id: "sunset", name: "Sunset", kind: "draw" },
  { id: "pixelstars", name: "Pixel space", kind: "draw" },
  { id: "holo", name: "Holo foil", kind: "draw", premium: true },
  { id: "plain", name: "Solid colour", kind: "color" },
  { id: "none", name: "Transparent", kind: "none" },
];

export const STYLES = [
  { id: "normal", name: "Normal" },
  { id: "pixel", name: "Pixel art" },
  { id: "cartoon", name: "Cartoon" },
  { id: "comic", name: "Comic" },
  { id: "glitch", name: "Glitch" },
  { id: "neon", name: "Neon" },
  { id: "holo", name: "Holo 3D", premium: true },
];

// ready-made memes: background image + editable text
export const TEMPLATES = [
  { id: "t-don", name: "The Don", bg: "/forge/art3.jpg", top: "I'M GONNA MAKE HIM", bottom: "A BURN HE CAN'T REFUSE" },
  { id: "t-fine", name: "This is fine", bg: "/forge/art8.jpg", top: "ME HOLDING", bottom: "THROUGH Q-DAY" },
  { id: "t-print", name: "Money printer", bg: "/forge/art5.jpg", top: "SUI DEVS", bottom: "SHIPPING POST-QUANTUM" },
  { id: "t-gm", name: "GM class", bg: "/forge/art7.jpg", top: "", bottom: "GM QUANTUM FRENS" },
  { id: "t-jet", name: "Flying private", bg: "/forge/art9.jpg", top: "BURNED 1M TOKENS", bottom: "STILL FLYING PRIVATE" },
  { id: "t-matrix", name: "In the matrix", bg: "/forge/art6.jpg", top: "WHEN THEY SAY", bottom: "QUANTUM IS FUD" },
  { id: "t-paper", name: "Paperwork", bg: "/forge/art10.jpg", top: "READING THE", bottom: "ML-DSA-65 SPEC" },
  { id: "t-under", name: "Undercover", bg: "/forge/art2.jpg", top: "ME CHECKING", bottom: "IF MY KEYS ARE EXPOSED" },
  { id: "t-sui", name: "Sui is quantum", bg: "/media/intro.jpg", top: "", bottom: "SUI IS QUANTUM" },
  { id: "t-pfp", name: "PFP starter", pfp: true },
];

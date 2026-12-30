/* Entangled Pairs mint page. Reads the chain through GraphQL, signs through the visitor's own wallet.
   Everything it needs is in config.json: network, package, collection, where the pictures are. */
import { Transaction, registerSlushWallet, getWallets } from '/pairs/vendor/sui.js';

const CFG = await (await fetch('/pairs/config.json', { cache: 'no-store' })).json();
const $ = (id) => document.getElementById(id);
const PIECE = `${CFG.pkg}::pairs::Particle`;
const short = (a) => a.slice(0, 6) + '...' + a.slice(-4);
const sui = (mist) => (Number(mist) / 1e9).toLocaleString('en-US', { maximumFractionDigits: 3 });

let wallet = null, account = null, col = null, qty = 1, busy = false;
const viewOnly = new URLSearchParams(location.search).get('view');   // look at any address without connecting

$('home').href = CFG.site;
$('heroA').src = `${CFG.artBase}/unpaired.png`; $('heroB').src = `${CFG.artBase}/sealed.png`;

function say(text, kind = '') { $('msg').textContent = text; $('msg').className = kind; }

async function gql(query, variables = {}) {
  const r = await fetch(CFG.gql, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
  const j = await r.json();
  if (j.errors) throw new Error(j.errors[0]?.message || 'The network did not answer.');
  return j.data;
}

/* ---------- reading ---------- */

async function loadCollection() {
  const d = await gql('query($id:SuiAddress!){ object(address:$id){ asMoveObject{ contents{ json } } } }', { id: CFG.collection });
  col = d.object.asMoveObject.contents.json;
  $('sMinted').textContent = `${col.minted} / 2,222`;
  const w = (col.pool || []).length;
  $('poolNote').textContent = w === 0 ? '' : w === 1 ? '1 particle is waiting for an entangled partner.' : `${w} particles are waiting for an entangled partner.`;
  $('sOpened').textContent = col.opened;
  $('sSafe').textContent = col.secured;
  $('sPrice').textContent = `${sui(col.price)} SUI`;
  paintMint();
}

// Quantum-safe scanner is on only once its public key is on chain.
const checkerOn = () => !!col && (Array.isArray(col.checker) ? col.checker.length > 0 : String(col.checker || '').length > 0);
// Launch: January 2, 2027, 02:00 UTC. The page holds the button until then even if the sale is open.
const LAUNCH = Date.UTC(2027, 0, 2, 2, 0, 0);
function countdown() {
  const ms = LAUNCH - Date.now();
  if (ms <= 0) return '';
  const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1e3) % 60;
  return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}
setInterval(() => { if (LAUNCH > Date.now() - 2000) paintMint(); }, 1000);

function paintMint() {
  document.body.classList.toggle('qs-on', checkerOn());
  const cd = countdown();
  if (cd) { const b = $('mintBtn'); b.textContent = `Mint opens in ${cd}`; b.disabled = true; $('less').disabled = true; $('more').disabled = true; return; }
  if (!col) return;
  const left = 2222 - Number(col.minted), max = Math.max(1, Math.min(Number(col.max_per_tx), left));
  qty = Math.min(qty, max);
  $('qty').textContent = qty;
  $('qtyNote').textContent = qty === 1 ? 'particle' : 'particles';
  const b = $('mintBtn');
  if (left === 0) { b.textContent = 'Minted out'; b.disabled = true; }
  else if (!col.sale_open) { b.textContent = 'Mint is not open yet'; b.disabled = true; }
  else if (!account || !wallet) { b.textContent = 'Connect to mint'; b.disabled = false; }
  else { b.textContent = `Mint for ${sui(BigInt(col.price) * BigInt(qty))} SUI`; b.disabled = busy; }
  $('less').disabled = qty <= 1; $('more').disabled = qty >= max;
}

const u64b64 = (n) => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n), true); return btoa(String.fromCharCode(...b)); };

const idb64 = (id) => btoa(String.fromCharCode(...id.slice(2).match(/.{2}/g).map((h) => parseInt(h, 16))));

/** Every piece an address holds, with the truth the collection holds about it: its pair, its half, the pair's
    state and who holds its partner. A piece in a wallet can be behind (nobody else can edit it), so the page
    never trusts the piece's own copy. */
async function loadMine(addr) {
  const pieces = []; let after = null;
  do {
    const d = await gql(`query($a:SuiAddress!,$t:String!,$c:String){ address(address:$a){ objects(first:50, after:$c, filter:{type:$t}){
      pageInfo{ hasNextPage endCursor } nodes{ address contents{ json } } } } }`, { a: addr, t: PIECE, c: after });
    const o = d.address?.objects; if (!o) break;
    for (const n of o.nodes) pieces.push({ id: n.address, ...n.contents.json });
    after = o.pageInfo.hasNextPage ? o.pageInfo.endCursor : null;
  } while (after);
  if (!pieces.length) return [];
  const seats = {}, pairState = {}, owner = {};
  for (let i = 0; i < pieces.length; i += 20) {
    const part = pieces.slice(i, i + 20);
    const q = part.map((p, k) => `s${k}: address(address:"${col.seats.id}"){ dynamicField(name:{type:"0x2::object::ID", bcs:"${idb64(p.id)}"}){ value{ ... on MoveValue{ json } } } }`).join('\n');
    const d = await gql(`{ ${q} }`);
    part.forEach((p, k) => { seats[p.id] = d['s' + k]?.dynamicField?.value?.json || null; });
  }
  const pairs = [...new Set(Object.values(seats).filter(Boolean).map((s) => String(s.pair)))];
  for (let i = 0; i < pairs.length; i += 20) {
    const part = pairs.slice(i, i + 20);
    const q = part.map((n) => `p${n}: address(address:"${col.pairs.id}"){ dynamicField(name:{type:"u64", bcs:"${u64b64(n)}"}){ value{ ... on MoveValue{ json } } } }`).join('\n');
    const d = await gql(`{ ${q} }`);
    for (const n of part) pairState[n] = d['p' + n]?.dynamicField?.value?.json;
  }
  const list = pieces.map((p) => {
    const seat = seats[p.id], real = seat ? pairState[String(seat.pair)] || {} : {};
    return { ...p, seat, real, half: seat ? seat.half : 0, pairNo: seat ? Number(seat.pair) : 0, partnerId: seat ? (seat.half === 0 ? real.b : real.a) : null };
  });
  const withPartner = list.filter((p) => p.partnerId);
  for (let i = 0; i < withPartner.length; i += 20) {
    const part = withPartner.slice(i, i + 20);
    const q = part.map((p, k) => `t${k}: object(address:"${p.partnerId}"){ owner{ __typename ... on AddressOwner{ address{ address } } } }`).join('\n');
    const d = await gql(`{ ${q} }`);
    part.forEach((p, k) => { const o = d['t' + k]?.owner; owner[p.id] = o?.address?.address || (o ? 'held in a kiosk or contract' : null); });
  }
  return list.map((p) => ({ ...p, partnerOwner: owner[p.id] })).sort((x, y) => (x.pairNo || 1e9) - (y.pairNo || 1e9) || x.half - y.half);
}

/** The file a piece should be showing, from the truth. One image for the pair: each half shows it with its
    own side lit (a / b, plus p once that half has its pass); the final form is the same file for both. */
function file(p) {
  if (!p.seat) return 'unpaired.png';
  if (!p.real.opened) return 'sealed.png';
  if (p.real.safe_a && p.real.safe_b) return `${p.real.art}s.png`;
  const mine = p.half === 0 ? p.real.safe_a : p.real.safe_b;
  return `${p.real.art}${p.half === 0 ? 'a' : 'b'}${mine ? 'p' : ''}.png`;
}
const picture = (p) => `${CFG.artBase}/${file(p)}`;

function card(p, me) {
  const el = document.createElement('div');
  const paired = !!p.seat, opened = paired && !!p.real.opened, safe = opened && p.real.safe_a && p.real.safe_b;
  const stale = !(p.image_url || '').endsWith('/' + file(p));               // the piece itself has not caught up with the truth
  const mySafe = opened && (p.half === 0 ? p.real.safe_a : p.real.safe_b);
  el.className = 'px card' + (safe ? ' safe' : '');
  const img = document.createElement('img'); img.src = picture(p); img.alt = p.name; img.loading = 'lazy';
  const h = document.createElement('h3'); h.textContent = paired ? `Entangled Pair #${p.pairNo} ${p.half === 0 ? 'A' : 'B'}` : 'Unpaired';
  const traits = Object.fromEntries((p.attributes?.contents || []).map((x) => [x.key, x.value]));
  const line = document.createElement('p');
  if (!paired) line.textContent = 'Unpaired. Waiting for an entangled partner: a later mint will be entangled with it at random.';
  else if (!opened) line.textContent = 'Entangled, in superposition. Whoever observes first decides both.';
  else if (stale && p.state < 2) { line.textContent = 'Your entangled partner observed. This pair is decided.'; line.className = 'hot'; }
  else line.textContent = [traits.Structure, traits.Core, traits.Scene, traits.Colour, traits.Form].filter(Boolean).join(' / ');
  const tw = document.createElement('p');
  tw.textContent = !paired ? 'Partner: none yet' : !p.partnerOwner ? 'Partner: not found' : p.partnerOwner === me ? 'Partner: you hold it' : p.partnerOwner.startsWith('0x') ? `Partner: ${short(p.partnerOwner)}` : `Partner: ${p.partnerOwner}`;
  const row = document.createElement('div'); row.className = 'row';
  const add = (text, cls, fn) => { const b = document.createElement('button'); b.className = 'btn sm ' + cls; b.textContent = text; b.onclick = fn; row.append(b); return b; };
  if (wallet && account?.address === me) {
    if (paired && !opened) add('Observe', 'pri', () => act('open', p));
    else if (stale) add(safe ? 'Show final form' : 'Reveal', safe ? 'gold' : 'pri', () => act('sync', p));
    if (opened && !mySafe && CFG.checker && checkerOn()) add('Go quantum safe', 'gold', () => act('pass', p));
    add('Send', '', () => openSend(p));
  }
  el.append(img, h, line, tw);
  if (opened && !safe) { const s = document.createElement('p'); s.textContent = `Quantum safe: ${(p.real.safe_a ? 1 : 0) + (p.real.safe_b ? 1 : 0)} of 2 halves`; el.append(s); }
  el.append(row);
  return el;
}

async function paintMine() {
  const addr = viewOnly || account?.address;
  if (!addr || !col) { $('mineBox').hidden = true; return; }
  const list = await loadMine(addr);
  $('mineBox').hidden = list.length === 0;
  $('mine').replaceChildren(...list.map((p) => card(p, addr)));
  return list;
}

/* ---------- wallet ---------- */

function wallets() {
  try { registerSlushWallet('Entangled Pairs'); } catch (e) {}
  return getWallets().get().filter((w) => w.chains?.some((c) => c.startsWith('sui:'))
    && (w.features?.['sui:signAndExecuteTransaction'] || w.features?.['sui:signAndExecuteTransactionBlock']));
}

function paintWallet() { $('wcBtn').textContent = account ? short(account.address) : 'Connect'; paintMint(); }

async function connect(w, silent = false) {
  const res = await w.features['standard:connect'].connect(silent ? { silent: true } : undefined);
  const acc = res?.accounts?.[0] ?? w.accounts?.[0];
  if (!acc) throw new Error('That wallet gave no account.');
  wallet = w; account = acc;
  try { localStorage.setItem('ep.wallet', w.name); } catch (e) {}
  paintWallet(); paintMine().catch(() => {});
}

function chooseWallet() {
  const list = wallets();
  $('wl').replaceChildren(...(list.length ? list.map((w) => {
    const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = w.name;
    b.onclick = async () => { try { await connect(w); $('wallets').close(); } catch (e) { say(e.message || 'Could not connect.', 'bad'); $('wallets').close(); } };
    return b;
  }) : [Object.assign(document.createElement('p'), { textContent: 'No Sui wallet found. Open this page in your wallet app, or install Slush.' })]));
  $('wallets').showModal();
}

async function restore() {
  let name; try { name = localStorage.getItem('ep.wallet'); } catch (e) {}
  if (!name) return;
  for (let t = 0; t < 15 && !wallet; t++) {
    const w = wallets().find((x) => x.name === name);
    if (w) { try { await connect(w, true); return; } catch (e) {} }
    await new Promise((r) => setTimeout(r, 400));
  }
}

/* ---------- sending transactions ---------- */

const ABORTS = { 1: 'The mint is not open.', 2: 'That is more than one mint allows.', 3: 'Not that many left.', 4: 'The payment did not match the price. Refresh and try again.',
  8: 'Observe it first.', 9: 'The checker did not approve that pass.', 10: 'The quantum-safe step is not switched on yet.',
  13: 'This particle has no entangled partner yet.' };

async function send(tx, waiting) {
  if (!wallet || !account) { chooseWallet(); return null; }
  busy = true; paintMint(); say('Approve it in your wallet');
  try {
    const feat = wallet.features['sui:signAndExecuteTransaction'] || wallet.features['sui:signAndExecuteTransactionBlock'];
    const run = feat.signAndExecuteTransaction || feat.signAndExecuteTransactionBlock;
    const res = await run.call(feat, { transaction: tx, account, chain: CFG.chain });
    say(waiting);
    for (let t = 0; t < 25; t++) {            // wait for the reader to see it
      const d = await gql('query($d:String!){ transaction(digest:$d){ effects{ status } } }', { d: res.digest }).catch(() => null);
      const st = d?.transaction?.effects?.status;
      if (st) { if (st !== 'SUCCESS') throw new Error('That did not go through. Nothing was spent.'); break; }
      await new Promise((r) => setTimeout(r, 1200));
    }
    return res.digest;
  } catch (e) {
    const code = Number((String(e.message || '').match(/abort code:?\s*(\d+)/i) || [])[1]);
    say(ABORTS[code] || (/reject|denied|cancel/i.test(e.message || '') ? 'Cancelled.' : /MoveAbort|resolution failed|dry run/i.test(e.message || '') ? 'That did not go through. Nothing was spent.' : (e.message || 'That did not go through.')), 'bad');
    return null;
  } finally { busy = false; paintMint(); }
}

async function mint() {
  if (!wallet || !account) return chooseWallet();
  await loadCollection();                                   // price can change; always pay the live one
  const tx = new Transaction();
  const [pay] = tx.splitCoins(tx.gas, [BigInt(col.price) * BigInt(qty)]);
  tx.moveCall({ target: `${CFG.pkg}::pairs::mint`, arguments: [tx.object(CFG.collection), pay, tx.pure.u64(qty), tx.object.random()] });
  const before = Number(col.minted);
  if (!(await send(tx, 'Minting'))) return;
  for (let t = 0; t < 12; t++) { await loadCollection(); if (Number(col.minted) > before) break; await new Promise((r) => setTimeout(r, 1000)); }
  await paintMine();
  say(qty === 1 ? 'Done. Your particle is in your wallet. If it is entangled, you can observe it. If it is unpaired, it is waiting for a partner.' : `Done. ${qty} particles are in your wallet. The entangled ones can be observed. The unpaired ones are waiting for a partner.`, 'good');
  $('mineBox').scrollIntoView({ behavior: 'smooth' });
}

async function act(kind, p) {
  const tx = new Transaction();
  if (kind === 'open') tx.moveCall({ target: `${CFG.pkg}::pairs::open`, arguments: [tx.object(CFG.collection), tx.object(p.id), tx.object.random()] });
  if (kind === 'sync') tx.moveCall({ target: `${CFG.pkg}::pairs::sync`, arguments: [tx.object(CFG.collection), tx.object(p.id)] });
  if (kind === 'pass') {
    say('Asking the checker');
    let pass;
    try {
      const r = await fetch(CFG.checker, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ piece: p.id, holder: account.address }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'The checker said no.');
      pass = j.pass;
    } catch (e) { return say(e.message || 'The checker did not answer.', 'bad'); }
    tx.moveCall({ target: `${CFG.pkg}::pairs::show_pass`, arguments: [tx.object(CFG.collection), tx.object(p.id), tx.pure.vector('u8', pass)] });
  }
  if (!(await send(tx, kind === 'open' ? 'Observing' : 'Confirming'))) return;
  const want = (x) => x.state !== p.state || x.image_url !== p.image_url;
  for (let t = 0; t < 12; t++) {
    const list = await paintMine().catch(() => null);
    if (list?.find((x) => x.id === p.id && want(x))) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  await loadCollection();
  say(kind === 'open' ? 'Observed. Both halves of this pair are now decided.' : kind === 'pass' ? 'Pass recorded for this half.' : 'Up to date.', 'good');
}

let sending = null;
function openSend(p) { sending = p; $('sendWhat').textContent = p.seat ? `Entangled Pair #${p.pairNo} ${p.half === 0 ? 'A' : 'B'}` : 'Unpaired particle'; $('sendTo').value = ''; $('send').showModal(); }
$('sendGo').onclick = async () => {
  const to = $('sendTo').value.trim().toLowerCase();
  if (!/^0x[0-9a-f]{64}$/.test(to)) { $('sendWhat').textContent = 'That is not a full Sui address (0x and 64 characters).'; return; }
  $('send').close();
  const tx = new Transaction();
  tx.transferObjects([tx.object(sending.id)], to);
  if (!(await send(tx, 'Sending'))) return;
  for (let t = 0; t < 12; t++) { const list = await paintMine().catch(() => null); if (list && !list.find((x) => x.id === sending.id)) break; await new Promise((r) => setTimeout(r, 1000)); }
  say(`Sent to ${short(to)}.`, 'good');
};

/* ---------- start ---------- */
document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });
$('wcBtn').onclick = () => chooseWallet();
$('less').onclick = () => { qty = Math.max(1, qty - 1); paintMint(); };
$('more').onclick = () => { qty += 1; paintMint(); };
$('mintBtn').onclick = () => mint();
if (!CFG.collection) {   // contract not published yet
  $('mintBtn').textContent = 'Mint is not open yet'; $('mintBtn').disabled = true;
  $('sMinted').textContent = '0 / 2,222'; $('sOpened').textContent = '0'; $('sSafe').textContent = '0'; $('sPrice').textContent = 'Soon';
  say('The contract is being deployed. Follow @QsuiOne for the mint date.');
} else { try { await loadCollection(); } catch (e) { say('Could not read the collection. Refresh in a moment.', 'bad'); } }
if (viewOnly) paintMine().catch(() => {});
restore();
if (CFG.collection) setInterval(() => { if (!busy) loadCollection().catch(() => {}); }, 20000);

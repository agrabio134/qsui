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
$('heroA').src = $('heroB').src = `${CFG.artBase}/sealed.png`;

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
  $('sMinted').textContent = `${col.minted} / 1,111`;
  $('sOpened').textContent = col.opened;
  $('sSafe').textContent = col.secured;
  $('sPrice').textContent = `${sui(col.price)} SUI`;
  paintMint();
}

function paintMint() {
  if (!col) return;
  const left = 1111 - Number(col.minted), max = Math.max(1, Math.min(Number(col.max_per_tx), left));
  qty = Math.min(qty, max);
  $('qty').textContent = qty;
  $('qtyNote').textContent = qty === 1 ? 'pair (2 NFTs)' : `pairs (${qty * 2} NFTs)`;
  const b = $('mintBtn');
  if (left === 0) { b.textContent = 'Minted out'; b.disabled = true; }
  else if (!col.sale_open) { b.textContent = 'Mint is not open yet'; b.disabled = true; }
  else if (!account || !wallet) { b.textContent = 'Connect to mint'; b.disabled = false; }
  else { b.textContent = `Mint for ${sui(BigInt(col.price) * BigInt(qty))} SUI`; b.disabled = busy; }
  $('less').disabled = qty <= 1; $('more').disabled = qty >= max;
}

const u64b64 = (n) => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n), true); return btoa(String.fromCharCode(...b)); };

/** Every piece an address holds, with the real state of its pair and who holds its twin. */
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
  const table = col.pairs.id, pairs = [...new Set(pieces.map((p) => String(p.pair)))];
  const pairState = {}, owner = {};
  for (let i = 0; i < pairs.length; i += 20) {
    const part = pairs.slice(i, i + 20);
    const q = part.map((n) => `p${n}: address(address:"${table}"){ dynamicField(name:{type:"u64", bcs:"${u64b64(n)}"}){ value{ ... on MoveValue{ json } } } }`).join('\n');
    const d = await gql(`{ ${q} }`);
    for (const n of part) pairState[n] = d['p' + n]?.dynamicField?.value?.json;
  }
  for (let i = 0; i < pieces.length; i += 20) {
    const part = pieces.slice(i, i + 20);
    const q = part.map((p, k) => `t${k}: object(address:"${p.twin}"){ owner{ __typename ... on AddressOwner{ address{ address } } } }`).join('\n');
    const d = await gql(`{ ${q} }`);
    part.forEach((p, k) => { const o = d['t' + k]?.owner; owner[p.id] = o?.address?.address || (o ? 'held in a kiosk or contract' : null); });
  }
  return pieces.map((p) => ({ ...p, real: pairState[String(p.pair)] || {}, twinOwner: owner[p.id] }))
    .sort((x, y) => Number(x.pair) - Number(y.pair) || x.half - y.half);
}

function picture(p) {
  if (!p.real.opened) return `${CFG.artBase}/sealed.png`;
  const safe = p.real.safe_a && p.real.safe_b;
  return `${CFG.artBase}/${p.real.art}${p.half === 0 ? 'a' : 'b'}${safe ? 's' : ''}.png`;
}

function card(p, me) {
  const el = document.createElement('div');
  const opened = !!p.real.opened, safe = opened && p.real.safe_a && p.real.safe_b;
  const stale = opened && (p.state === 0 || (safe && p.state !== 2));       // the piece itself has not caught up with its pair
  const mySafe = p.half === 0 ? p.real.safe_a : p.real.safe_b;
  el.className = 'px card' + (safe ? ' safe' : '');
  const img = document.createElement('img'); img.src = picture(p); img.alt = p.name; img.loading = 'lazy';
  const h = document.createElement('h3'); h.textContent = p.name;
  const traits = Object.fromEntries((p.attributes?.contents || []).map((x) => [x.key, x.value]));
  const line = document.createElement('p');
  if (!opened) line.textContent = 'Sealed. Whoever opens first decides both.';
  else if (p.state === 0) { line.textContent = 'Your twin was opened. This piece is decided.'; line.className = 'hot'; }
  else line.textContent = [traits.Structure, traits.Core, traits.Scene, traits.Colour, traits.Form].filter(Boolean).join(' / ');
  const tw = document.createElement('p');
  tw.textContent = !p.twinOwner ? 'Twin: not found' : p.twinOwner === me ? 'Twin: you hold it' : p.twinOwner.startsWith('0x') ? `Twin held by ${short(p.twinOwner)}` : `Twin: ${p.twinOwner}`;
  const row = document.createElement('div'); row.className = 'row';
  const add = (text, cls, fn) => { const b = document.createElement('button'); b.className = 'btn sm ' + cls; b.textContent = text; b.onclick = fn; row.append(b); return b; };
  if (wallet && account?.address === me) {
    if (!opened) add('Open', 'pri', () => act('open', p));
    else if (stale) add(safe ? 'Show gold form' : 'Reveal', safe ? 'gold' : 'pri', () => act('sync', p));
    if (opened && !mySafe && CFG.checker) add('Go quantum safe', 'gold', () => act('pass', p));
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

const ABORTS = { 1: 'The mint is not open.', 2: 'That is more pairs than one mint allows.', 3: 'Not enough pairs left for that.', 4: 'The payment did not match the price. Refresh and try again.',
  8: 'Open the piece first.', 9: 'The checker did not approve that pass.', 10: 'The quantum-safe step is not switched on yet.' };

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
  tx.moveCall({ target: `${CFG.pkg}::pairs::mint`, arguments: [tx.object(CFG.collection), pay, tx.pure.u64(qty)] });
  const before = Number(col.minted);
  if (!(await send(tx, 'Minting'))) return;
  for (let t = 0; t < 12; t++) { await loadCollection(); if (Number(col.minted) > before) break; await new Promise((r) => setTimeout(r, 1000)); }
  await paintMine();
  say(`Done. ${qty * 2} sealed pieces are in your wallet. Open one, or send one to someone first.`, 'good');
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
  if (!(await send(tx, kind === 'open' ? 'Opening' : 'Confirming'))) return;
  const want = (x) => kind === 'open' || kind === 'sync' ? x.state !== p.state : true;
  for (let t = 0; t < 12; t++) {
    const list = await paintMine().catch(() => null);
    if (list?.find((x) => x.id === p.id && want(x))) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  await loadCollection();
  say(kind === 'open' ? 'Opened. Both halves of this pair are now decided.' : kind === 'pass' ? 'Pass recorded for this half.' : 'Up to date.', 'good');
}

let sending = null;
function openSend(p) { sending = p; $('sendWhat').textContent = p.name; $('sendTo').value = ''; $('send').showModal(); }
$('sendGo').onclick = async () => {
  const to = $('sendTo').value.trim().toLowerCase();
  if (!/^0x[0-9a-f]{64}$/.test(to)) { $('sendWhat').textContent = 'That is not a full Sui address (0x and 64 characters).'; return; }
  $('send').close();
  const tx = new Transaction();
  tx.transferObjects([tx.object(sending.id)], to);
  if (!(await send(tx, 'Sending'))) return;
  for (let t = 0; t < 12; t++) { const list = await paintMine().catch(() => null); if (list && !list.find((x) => x.id === sending.id)) break; await new Promise((r) => setTimeout(r, 1000)); }
  say(`Sent ${sending.name} to ${short(to)}.`, 'good');
};

/* ---------- start ---------- */
document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });
$('wcBtn').onclick = () => chooseWallet();
$('less').onclick = () => { qty = Math.max(1, qty - 1); paintMint(); };
$('more').onclick = () => { qty += 1; paintMint(); };
$('mintBtn').onclick = () => mint();
if (!CFG.collection) {   // contract not published yet
  $('mintBtn').textContent = 'Mint is not open yet'; $('mintBtn').disabled = true;
  $('sMinted').textContent = '0 / 1,111'; $('sOpened').textContent = '0'; $('sSafe').textContent = '0'; $('sPrice').textContent = 'Soon';
  say('The contract is being deployed. Follow @QsuiOne for the mint date.');
} else { try { await loadCollection(); } catch (e) { say('Could not read the collection. Refresh in a moment.', 'bad'); } }
if (viewOnly) paintMine().catch(() => {});
restore();
if (CFG.collection) setInterval(() => { if (!busy) loadCollection().catch(() => {}); }, 20000);

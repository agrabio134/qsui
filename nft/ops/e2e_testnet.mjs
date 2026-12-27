/* Testnet run of the whole life of a pair: publish, set up, mint single pieces, random pairing, observe,
 * sync the partner, quantum-safe passes, settle the pool, payout.
 *   KEY_ADDRESS=0x... node e2e_testnet.mjs
 */
import { Transaction } from '@mysten/sui/transactions';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { execSync } from 'child_process';
import { readFileSync, writeFileSync } from 'fs';
import { client, signer, run, created, read, passMessage, NET } from './lib.mjs';

if (NET !== 'testnet') throw new Error('this script is for testnet only');
const kp = signer(); const me = kp.getPublicKey().toSuiAddress();
const ok = (c, m) => { if (!c) throw new Error('CHECK FAILED: ' + m); console.log('  ok:', m); };

console.log('publishing...');
const built = JSON.parse(execSync('sui move build --dump-bytecode-as-base64 --path ../move 2>/dev/null', { encoding: 'utf8', maxBuffer: 1 << 26 }));
let tx = new Transaction();
const [upg] = tx.publish({ modules: built.modules, dependencies: built.dependencies });
tx.transferObjects([upg], me);
let t = await run(tx, kp);
const types = t.objectTypes;
const pkg = (t.effects.changedObjects.find((o) => types[o.objectId] === 'package' || o.outputState === 'PackageWrite') || {}).objectId;
const col = created(t, '::pairs::Collection')[0], cap = created(t, '::pairs::AdminCap')[0], pub = created(t, '::package::Publisher')[0];
if (!pkg || !col || !cap) throw new Error('ids not found: ' + JSON.stringify({ pkg, col, cap, types }).slice(0, 600));
console.log({ pkg, col, cap });

const checker = new Ed25519Keypair();
const traits = readFileSync('../art/traits.bin');
tx = new Transaction();
const C = () => tx.object(col), A = () => tx.object(cap);
tx.moveCall({ target: `${pkg}::pairs::create_display`, arguments: [A(), tx.object('0xd'), tx.object(pub)] });
tx.moveCall({ target: `${pkg}::pairs::add_traits`, arguments: [A(), C(), tx.pure.vector('u8', [...traits])] });
tx.moveCall({ target: `${pkg}::pairs::lock_traits`, arguments: [A(), C()] });
tx.moveCall({ target: `${pkg}::pairs::set_base_url`, arguments: [A(), C(), tx.pure.string('https://example.test/art')] });
tx.moveCall({ target: `${pkg}::pairs::set_checker`, arguments: [A(), C(), tx.pure.vector('u8', [...checker.getPublicKey().toRawBytes()])] });
tx.moveCall({ target: `${pkg}::pairs::set_price`, arguments: [A(), C(), tx.pure.u64(10_000_000n)] });   // 0.01 test SUI
tx.moveCall({ target: `${pkg}::pairs::set_pool_target`, arguments: [A(), C(), tx.pure.u64(2)] });      // matching starts once 2 are waiting
tx.moveCall({ target: `${pkg}::pairs::set_sale`, arguments: [A(), C(), tx.pure.bool(true)] });
await run(tx, kp);
console.log('set up: traits loaded and locked, pool of 2, sale open');

const v = (x) => String(x?.value ?? x);
const partnerOf = (p) => (p.partner && typeof p.partner === 'object' ? (p.partner.vec?.[0] ?? p.partner.some ?? null) : p.partner) || null;
const mint = async (n) => {
  const tx = new Transaction();
  const [pay] = tx.splitCoins(tx.gas, [10_000_000n * BigInt(n)]);
  tx.moveCall({ target: `${pkg}::pairs::mint`, arguments: [tx.object(col), pay, tx.pure.u64(n), tx.object.random()] });
  return created(await run(tx, kp), '::pairs::Particle');
};
const call = async (fn, ...args) => { const tx = new Transaction(); tx.moveCall({ target: `${pkg}::pairs::${fn}`, arguments: args.map((a) => a(tx)) }); return run(tx, kp); };
const O = (id) => (tx) => tx.object(id), RND = (tx) => tx.object.random();
const refusedFor = async (f) => { try { await f(); return false; } catch (e) { return true; } };

const first = await mint(2);
ok(first.length === 2, 'minting 2 gave 2 pieces');
let w = await Promise.all(first.map((id) => read(id)));
ok(w.every((p) => p.state === 0 && String(p.pair) === '0' && partnerOf(p) === null), 'both are unpaired: no pair, no partner');
ok(w[0].image_url.endsWith('/unpaired.png'), 'unpaired picture: ' + w[0].image_url);
ok(await refusedFor(() => call('open', O(col), O(first[0]), RND)), 'an unpaired piece cannot be observed');

const [mine] = await mint(1);
let b = await read(mine, (o) => o.state === 1);
const partner = partnerOf(b);
ok(b.state === 1 && String(b.pair) === '1' && b.half === 1, 'the third mint was entangled straight away, as half B of pair 1');
ok(first.includes(partner), 'its partner is one of the two that were waiting: ' + partner);
ok(b.image_url.endsWith('/sealed.png'), 'sealed, in superposition');
let a = await read(partner);
ok(a.state === 0, 'the partner still looks unpaired in its wallet until it is synced');
await call('sync', O(col), O(partner));
a = await read(partner, (o) => o.state === 1);
ok(a.state === 1 && a.half === 0 && partnerOf(a) === mine, 'after sync the partner shows pair 1, half A, pointing back');

await call('open', O(col), O(mine), RND);
b = await read(mine, (o) => o.state === 2);
console.log('  observed:', b.name, b.image_url, JSON.stringify(b.attributes));
ok(b.state === 2 && b.image_url.endsWith(`/${b.art}b.png`), 'half B observed, its side lit');
a = await read(partner);
ok(a.state === 1, 'half A still looks sealed until it is synced');
await call('sync', O(col), O(partner));
a = await read(partner, (o) => o.state === 2);
ok(a.state === 2 && a.art === b.art && a.image_url.endsWith(`/${a.art}a.png`), 'after sync half A has the same artwork, its own side lit: ' + a.image_url);

// quantum-safe pass, signed by the checker key
const pass = async (piece) => [...await checker.sign(passMessage(col, piece, me))];
const P = (bytes) => (tx) => tx.pure.vector('u8', bytes);
await call('show_pass', O(col), O(partner), P(await pass(partner)));
a = await read(partner, (o) => (o.image_url || '').endsWith('ap.png'));
ok(a.state === 2 && a.image_url.endsWith(`/${a.art}ap.png`), 'one pass alone does not secure the pair; half A shows its pass mark');
const crossed = await pass(partner);
ok(await refusedFor(() => call('show_pass', O(col), O(mine), P(crossed))), 'a pass for another piece is refused');
tx = new Transaction();
tx.moveCall({ target: `${pkg}::pairs::show_pass`, arguments: [tx.object(col), tx.object(mine), tx.pure.vector('u8', await pass(mine))] });
tx.moveCall({ target: `${pkg}::pairs::sync`, arguments: [tx.object(col), tx.object(partner)] });
await run(tx, kp);
a = await read(partner, (o) => o.state === 3); b = await read(mine, (o) => o.state === 3);
ok(a.state === 3 && b.state === 3, 'both passes in: both halves are quantum safe');
ok(a.image_url === b.image_url && a.image_url.endsWith(`/${a.art}s.png`), 'both show the same final image: ' + a.image_url);

// one more joins the pool, then the sale closes and the pool is settled
const [late] = await mint(1);
let c = await read(col, (o) => String(o.minted) === '4');
ok(c.pool.length === 2 && String(c.paired) === '1', '4 minted: 1 pair, 2 waiting');
tx = new Transaction();
tx.moveCall({ target: `${pkg}::pairs::set_sale`, arguments: [tx.object(cap), tx.object(col), tx.pure.bool(false)] });
tx.moveCall({ target: `${pkg}::pairs::settle`, arguments: [tx.object(cap), tx.object(col), tx.object.random()] });
await run(tx, kp);
c = await read(col, (o) => String(o.paired) === '2');
ok(c.pool.length === 0 && String(c.paired) === '2', 'settle paired the two that were waiting');
await call('sync', O(col), O(late));
const l = await read(late, (o) => o.state === 1);
ok(String(l.pair) === '2' && first.includes(partnerOf(l)), 'the late piece is in pair 2 with the other early one');

ok(v(c.for_qsui) === '40000000', 'all 0.04 SUI is held for the QSUI buy (not bonded yet)');
tx = new Transaction();
tx.moveCall({ target: `${pkg}::pairs::set_bonded`, arguments: [tx.object(cap), tx.object(col)] });
tx.moveCall({ target: `${pkg}::pairs::set_sale`, arguments: [tx.object(cap), tx.object(col), tx.pure.bool(true)] });
await run(tx, kp);
const pieces = [...first, mine, late, ...(await mint(1))];
c = await read(col, (o) => String(o.minted) === '5');
ok(v(c.for_qsui) === '45000000' && v(c.for_one_burn) === '2500000' && v(c.for_contest) === '2500000', 'after bonding a mint splits 50 / 25 / 25');
await call('payout', O(col));
c = await read(col, (o) => v(o.for_qsui) === '0');
ok(v(c.for_qsui) === '0' && v(c.for_one_burn) === '0' && v(c.for_contest) === '0', 'payout emptied all three');

writeFileSync('testnet.json', JSON.stringify({ pkg, col, cap, pieces, checkerPublicKey: Buffer.from(checker.getPublicKey().toRawBytes()).toString('hex'), checkerSecret: checker.getSecretKey() }, null, 2));
console.log('ALL CHECKS PASSED. ids in testnet.json');

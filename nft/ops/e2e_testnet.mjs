/* Testnet run of the whole life of a pair: publish, set up, mint, open, sync the twin, quantum-safe pass, payout.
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
tx.moveCall({ target: `${pkg}::pairs::set_sale`, arguments: [A(), C(), tx.pure.bool(true)] });
await run(tx, kp);
console.log('set up: traits loaded and locked, sale open');

tx = new Transaction();
let [pay] = tx.splitCoins(tx.gas, [20_000_000n]);
tx.moveCall({ target: `${pkg}::pairs::mint`, arguments: [tx.object(col), pay, tx.pure.u64(2)] });
t = await run(tx, kp);
const pieces = created(t, '::pairs::Particle');
ok(pieces.length === 4, 'minting 2 pairs gave 4 pieces');
const all = await Promise.all(pieces.map((id) => read(id)));
const p1 = all.map((p, i) => ({ ...p, id: pieces[i] })).filter((p) => String(p.pair) === '1').sort((x, y) => x.half - y.half);
ok(p1.length === 2 && p1[0].twin === p1[1].id && p1[1].twin === p1[0].id, 'the two halves of pair 1 point at each other');
ok(p1[0].image_url.endsWith('/sealed.png') && p1[0].state === 0, 'they start sealed');

tx = new Transaction();
tx.moveCall({ target: `${pkg}::pairs::open`, arguments: [tx.object(col), tx.object(p1[0].id), tx.object.random()] });
t = await run(tx, kp);
let a = await read(p1[0].id, (o) => o.state === 1), b = await read(p1[1].id);
console.log('  opened:', a.name, a.image_url, JSON.stringify(a.attributes));
ok(a.state === 1, 'half A shows as observed');
ok(b.state === 0, 'half B still looks sealed until it is synced');
tx = new Transaction();
tx.moveCall({ target: `${pkg}::pairs::sync`, arguments: [tx.object(col), tx.object(p1[1].id)] });
await run(tx, kp);
b = await read(p1[1].id, (o) => o.state === 1);
ok(b.state === 1 && b.art === a.art, 'after sync half B has the same artwork number as A');
ok(b.image_url === a.image_url.replace(/a\.png$/, 'b.png'), 'and its own picture: ' + b.image_url);

// quantum-safe pass, signed by the checker key
const pass = async (piece) => [...await checker.sign(passMessage(col, piece, me))];
tx = new Transaction();
tx.moveCall({ target: `${pkg}::pairs::show_pass`, arguments: [tx.object(col), tx.object(p1[0].id), tx.pure.vector('u8', await pass(p1[0].id))] });
await run(tx, kp);
await new Promise((r) => setTimeout(r, 6000)); a = await read(p1[0].id);
ok(a.state === 1, 'one pass alone does not secure the pair');
let refused = false;
try {
  tx = new Transaction();   // a pass made for piece A must not work on piece B
  tx.moveCall({ target: `${pkg}::pairs::show_pass`, arguments: [tx.object(col), tx.object(p1[1].id), tx.pure.vector('u8', await pass(p1[0].id))] });
  await run(tx, kp);
} catch (e) { refused = true; }
ok(refused, 'a pass for another piece is refused');
tx = new Transaction();
tx.moveCall({ target: `${pkg}::pairs::show_pass`, arguments: [tx.object(col), tx.object(p1[1].id), tx.pure.vector('u8', await pass(p1[1].id))] });
tx.moveCall({ target: `${pkg}::pairs::sync`, arguments: [tx.object(col), tx.object(p1[0].id)] });
await run(tx, kp);
a = await read(p1[0].id, (o) => o.state === 2); b = await read(p1[1].id, (o) => o.state === 2);
ok(a.state === 2 && b.state === 2, 'both passes in: both halves are quantum safe');
ok(a.image_url.endsWith('as.png') && b.image_url.endsWith('bs.png'), 'gold pictures: ' + a.image_url);

let c = await read(col, (o) => String(o.minted) === '2');
ok(String(c.for_qsui.value ?? c.for_qsui) === '20000000', 'all 0.02 SUI is held for the QSUI buy (not bonded yet)');
tx = new Transaction();
tx.moveCall({ target: `${pkg}::pairs::set_bonded`, arguments: [tx.object(cap), tx.object(col)] });
[pay] = tx.splitCoins(tx.gas, [10_000_000n]);
tx.moveCall({ target: `${pkg}::pairs::mint`, arguments: [tx.object(col), pay, tx.pure.u64(1)] });
await run(tx, kp);
c = await read(col, (o) => String(o.minted) === '3');
const v = (x) => String(x.value ?? x);
ok(v(c.for_qsui) === '25000000' && v(c.for_one_burn) === '2500000' && v(c.for_contest) === '2500000', 'after bonding a mint splits 50 / 25 / 25');
tx = new Transaction();
tx.moveCall({ target: `${pkg}::pairs::payout`, arguments: [tx.object(col)] });
await run(tx, kp);
c = await read(col, (o) => String(o.for_qsui.value ?? o.for_qsui) === '0');
ok(v(c.for_qsui) === '0' && v(c.for_one_burn) === '0' && v(c.for_contest) === '0', 'payout emptied all three');

writeFileSync('testnet.json', JSON.stringify({ pkg, col, cap, pieces, checkerPublicKey: Buffer.from(checker.getPublicKey().toRawBytes()).toString('hex'), checkerSecret: checker.getSecretKey() }, null, 2));
console.log('ALL CHECKS PASSED. ids in testnet.json');

/* Everything the admin does after publishing, one command each. Ids come from deploy.json:
 *   { "pkg": "0x..", "collection": "0x..", "cap": "0x..", "publisher": "0x.." }
 *
 *   node setup.mjs display                       register name + picture for wallets and markets (once)
 *   node setup.mjs traits                        load ../art/traits.bin and lock it (once, cannot be undone)
 *   node setup.mjs url https://.../art           where the pictures are hosted (no trailing slash)
 *   node setup.mjs wallets 0xQSUI_BUY_BURN 0xTEAM   mint SUI splits 50 / 50
 *   node setup.mjs checker <64 hex public key>   switch on the quantum-safe step
 *   node setup.mjs price 5                       SUI for one mint (one particle, half of a pair)
 *   node setup.mjs pool 20                       how many unpaired particles wait before random matching starts (1 to 100)
 *   node setup.mjs sale open|closed
 *   node setup.mjs settle                        sale must be closed: pair up whoever is still waiting, at random
 *   node setup.mjs payout                        send collected SUI to the two wallets (anyone can)
 *   node setup.mjs status
 * Run with NET=mainnet SUI_KEY=suiprivkey... (the wallet that holds the AdminCap).
 */
import { Transaction } from '@mysten/sui/transactions';
import { readFileSync } from 'fs';
import { signer, run, read } from './lib.mjs';

const D = JSON.parse(readFileSync(new URL('./deploy.json', import.meta.url)));
const [cmd, ...a] = process.argv.slice(2);
const tx = new Transaction();
const call = (fn, ...args) => tx.moveCall({ target: `${D.pkg}::pairs::${fn}`, arguments: args });
const cap = () => tx.object(D.cap), col = () => tx.object(D.collection);
const hex = (s) => [...Buffer.from(s.replace(/^0x/, ''), 'hex')];

if (cmd === 'status' || !cmd) {
  const c = await read(D.collection);
  const v = (x) => Number(x.value ?? x) / 1e9;
  console.log({ minted: `${c.minted} of 2222`, pairs: c.paired, waitingForPartner: (c.pool || []).length, poolTarget: c.pool_target, observed: c.opened, quantumSafe: c.secured, priceSUI: Number(c.price) / 1e9, saleOpen: c.sale_open,
    traitsLocked: c.traits_locked, artUrl: c.base_url, checkerSet: (c.checker || '').length > 0,
    waiting: { qsuiBuyBurn: v(c.for_qsui), team: v(c.for_team) },
    wallets: { qsuiBuyBurn: c.qsui_wallet, team: c.team_wallet } });
  process.exit(0);
}
if (cmd === 'display') call('create_display', cap(), tx.object('0xd'), tx.object(D.publisher));
else if (cmd === 'traits') {
  const t = readFileSync(new URL('../art/traits.bin', import.meta.url));
  if (t.length !== 4444) throw new Error('traits.bin should be 4,444 bytes');
  call('add_traits', cap(), col(), tx.pure.vector('u8', [...t])); call('lock_traits', cap(), col());
} else if (cmd === 'url') { if (!/^https:\/\/\S+[^/]$/.test(a[0] || '')) throw new Error('give an https address with no trailing slash'); call('set_base_url', cap(), col(), tx.pure.string(a[0])); }
else if (cmd === 'wallets') { if (a.length !== 2 || !a.every((x) => /^0x[0-9a-f]{64}$/.test(x))) throw new Error('give two full addresses'); call('set_wallets', cap(), col(), ...a.map((x) => tx.pure.address(x))); }
else if (cmd === 'checker') { if (!/^[0-9a-f]{64}$/.test(a[0] || '')) throw new Error('give the 64 character public key'); call('set_checker', cap(), col(), tx.pure.vector('u8', hex(a[0]))); }
else if (cmd === 'price') { if (!(Number(a[0]) > 0)) throw new Error('give a price in SUI'); call('set_price', cap(), col(), tx.pure.u64(BigInt(Math.round(Number(a[0]) * 1e9)))); }
else if (cmd === 'sale') { if (!['open', 'closed'].includes(a[0])) throw new Error('open or closed'); call('set_sale', cap(), col(), tx.pure.bool(a[0] === 'open')); }
else if (cmd === 'pool') { const n = Number(a[0]); if (!(n >= 1 && n <= 100)) throw new Error('give a number from 1 to 100'); call('set_pool_target', cap(), col(), tx.pure.u64(BigInt(n))); }
else if (cmd === 'settle') call('settle', cap(), col(), tx.object.random());
else if (cmd === 'payout') call('payout', col());
else throw new Error('unknown command: ' + cmd);
const t = await run(tx, signer());
console.log('done', t.digest);

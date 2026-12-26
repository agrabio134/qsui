/* Turn mint SUI into a QSUI buy and burn it, in ONE transaction:
 *   SUI -> ONE on the Cetus ONE/SUI pool -> QSUI on its Blast curve (priced in ONE) -> QSUI burned.
 * Nothing is left over except dust change in ONE, which stays in the wallet for the next run.
 *
 *   NET=mainnet SUI_KEY=suiprivkey... node buy_qsui.mjs 250          dry run: what 250 SUI does right now
 *   NET=mainnet SUI_KEY=suiprivkey... node buy_qsui.mjs 250 --send   do it
 *   add --one-burn to buy ONE and burn the ONE instead (the 25% share after QSUI bonds)
 *   add --from 0x... on a dry run to simulate from any address without a key
 *
 * Do it in pieces (a few hundred SUI at a time) so each buy moves the price less.
 */
import { Transaction } from '@mysten/sui/transactions';
import { client, signer, run, gql, NET } from './lib.mjs';

if (NET !== 'mainnet') throw new Error('QSUI and ONE only exist on mainnet: run with NET=mainnet');
const ONE = '0xaaffd090b57fcdcf293f7e7ec59c119acc910eeb5fc4aadfb4185fa56b6a2cb5::suipump::SUIPUMP';   // $ONE (6 decimals)
const ONE_CURRENCY = '0xe4db3fbc9ad344e2ee7c1b84902d1454780089dfd58169b9fc65b5889dfc460b';             // Currency<ONE> in Sui's coin registry
const SUI_T = '0x2::sui::SUI';
const CETUS = '0x276cc3060ce52f746c711627dcc72fb859d75f0f31f6a0ed4cfe0ff32c7fdacd';
const CETUS_CONFIG = '0xdaa46292632c3c4d8f31f23ea0f9b36a28ff3677e9684980e4438403a67a3d8f';
const POOL = '0x1f30ac740fec626467ac825121314185a9a2feacd88185d70cea7e092d07fd3a';                     // Cetus ONE/SUI
const Q = {
  pkg: '0x9c2cef371c0e80648136f7ae65378ac9476e3fdb860538d00290e6e4f975b192',
  launch: '0x290be2e0c8178381b51027878b3afe73aef54820b21d044a574e4d35e79a292d',
  version: '0x25b905a97e1c4e66be7b332e0d4e4b37a423f7cfb1dbdbe6e088e561df7d0ee3',
  runtime: '0xc0b25b6adc2186c116d5bfa6442194c6cdb09eecc6c6907e98c737662b2c97f1',
  type: '0xb5d52b6fc4cfcd15ec65ebfb10437709057b0d0aa6d69f1d0f885dea9eeaceb8::qsui::QSUI',
  currency: '0x3d5231e61eb85b7e15a7ada27ef23c15c8aab5a6c40c4946a7969148246545e8',
};
const MAX_PRICE_MOVE = 0.03;   // the SUI -> ONE leg stops if it would push ONE's price up more than this
const SLIPPAGE = 0.05;         // the QSUI leg fails if it gets 5% less than the dry run said

const args = process.argv.slice(2);
const SUI = Number(args.find((a) => /^[\d.]+$/.test(a)));
const send = args.includes('--send'), oneBurn = args.includes('--one-burn');
const from = args.includes('--from') ? args[args.indexOf('--from') + 1] : null;
if (!(SUI > 0)) { console.log('usage: node buy_qsui.mjs <SUI> [--send] [--one-burn] [--from 0x...]'); process.exit(1); }
const kp = from ? null : signer();
const me = from || kp.getPublicKey().toSuiAddress();

const obj = async (id) => (await gql('query($id:SuiAddress!){ object(address:$id){ asMoveObject{ contents{ json } } } }', { id })).object.asMoveObject.contents.json;

function build(minQsui, sqrtLimit, burn = true) {
  const tx = new Transaction();
  tx.setSender(me);
  const amount = BigInt(Math.floor(SUI * 1e9));
  // a2b=false: pay SUI, receive ONE. by_amount_in=true. Stops at sqrtLimit instead of chasing the price.
  const [outA, outB, receipt] = tx.moveCall({ target: `${CETUS}::pool::flash_swap`, typeArguments: [ONE, SUI_T],
    arguments: [tx.object(CETUS_CONFIG), tx.object(POOL), tx.pure.bool(false), tx.pure.bool(true), tx.pure.u64(amount), tx.pure.u128(sqrtLimit), tx.object.clock()] });
  const [owed] = tx.moveCall({ target: `${CETUS}::pool::swap_pay_amount`, typeArguments: [ONE, SUI_T], arguments: [receipt] });
  const [coinB] = tx.splitCoins(tx.gas, [owed]);
  const [balB] = tx.moveCall({ target: '0x2::coin::into_balance', typeArguments: [SUI_T], arguments: [coinB] });
  const [zeroA] = tx.moveCall({ target: '0x2::balance::zero', typeArguments: [ONE] });
  tx.moveCall({ target: `${CETUS}::pool::repay_flash_swap`, typeArguments: [ONE, SUI_T], arguments: [tx.object(CETUS_CONFIG), tx.object(POOL), zeroA, balB, receipt] });
  tx.moveCall({ target: '0x2::balance::destroy_zero', typeArguments: [SUI_T], arguments: [outB] });
  const [one] = tx.moveCall({ target: '0x2::coin::from_balance', typeArguments: [ONE], arguments: [outA] });
  if (oneBurn) {
    tx.moveCall({ target: '0x2::coin_registry::burn', typeArguments: [ONE], arguments: [tx.object(ONE_CUR), one] });
  } else {
    const [qsui, change] = tx.moveCall({ target: `${Q.pkg}::launch::buy`, typeArguments: [Q.type, ONE],
      arguments: [tx.object(Q.launch), tx.object(Q.version), tx.object(Q.runtime), one, tx.pure.u64(minQsui)] });
    if (burn) tx.moveCall({ target: '0x2::coin_registry::burn', typeArguments: [Q.type], arguments: [tx.object(Q.currency), qsui] });
    else tx.transferObjects([qsui], me);          // measuring pass only: shows how much QSUI the buy returns
    tx.transferObjects([change], me);
  }
  return tx;
}

async function simulate(tx) {
  const bytes = await tx.build({ client });
  const r = await client.core.simulateTransaction({ transaction: bytes, include: { effects: true, balanceChanges: true, events: true } });
  const t = r.Transaction ?? r.transaction ?? r.FailedTransaction ?? r;
  const ok = t.effects?.status?.success ?? (t.effects?.status?.status === 'success');
  if (!ok) throw new Error('dry run failed: ' + JSON.stringify(t.effects?.status ?? r).slice(0, 400));
  return t;
}

let ONE_CUR = process.env.ONE_CURRENCY || ONE_CURRENCY;
const pool = await obj(POOL);
const sp = BigInt(pool.current_sqrt_price);
const price = (Number(sp) / 2 ** 64) ** 2 / 1e3;                                   // SUI per ONE
const limit = BigInt(Math.floor(Math.sqrt(price * (1 + MAX_PRICE_MOVE) * 1e3) * 2 ** 64));
if (!oneBurn) {
  const l = await obj(Q.launch);
  const raised = Number(l.real_quote_reserve) / 1e6, target = Number(l.graduation_target) / 1e6;
  console.log(`QSUI curve: ${raised.toLocaleString()} of ${target.toLocaleString()} ONE (${(raised / target * 100).toFixed(1)}% bonded), ${String(l.lifecycle?.['@variant'] ?? JSON.stringify(l.lifecycle))}`);
}
console.log(`ONE price ${price.toFixed(7)} SUI. Spending up to ${SUI} SUI from ${me.slice(0, 10)}...`);

const net = (t) => { const m = {}; for (const b of t.balanceChanges || []) { const k = b.coinType.split('::').pop(); m[k] = (m[k] || 0n) + BigInt(b.amount); } return m; };
const fmt = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.toString()]));

// pass 1 (never sent): the same route but keeping the QSUI, to read how much the buy returns
let minQsui = 0n;
if (!oneBurn) {
  const got = net(await simulate(build(0n, limit, false))).QSUI || 0n;
  if (got <= 0n) throw new Error('the dry run returned no QSUI (has the curve bonded?)');
  minQsui = got * BigInt(Math.round((1 - SLIPPAGE) * 1000)) / 1000n;
  console.log(`would buy and burn about ${(Number(got) / 1e9).toLocaleString()} QSUI`);
}
// pass 2: the real transaction, with the burn and the minimum
const dry = await simulate(build(minQsui, limit));
console.log('dry run of the real transaction ok. wallet balance changes:', fmt(net(dry)));
if (!send) process.exit(0);
if (!kp) throw new Error('--send needs a key, not --from');
const t = await run(build(minQsui, limit), kp);
console.log('SENT', t.digest);

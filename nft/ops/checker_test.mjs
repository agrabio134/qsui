/* Checks the checker: same message bytes as the contract test, a signature that verifies, and real
   mainnet lookups (one wallet known to sign with a quantum-safe key, one that does not). */
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { passMessage as libMsg } from './lib.mjs';
import { passMessage, signPass, findProof, onRequestPost } from '../page/functions/api/pass.js';

const ok = (c, m) => { if (!c) throw new Error('CHECK FAILED: ' + m); console.log('  ok:', m); };
const col = '0x' + '11'.repeat(32), piece = '0x' + '22'.repeat(32), holder = '0x' + 'ab'.repeat(32);
ok(Buffer.from(passMessage(col, piece, holder)).equals(Buffer.from(libMsg(col, piece, holder))), 'message bytes match the ones the testnet run proved against the contract');

const seed = crypto.getRandomValues(new Uint8Array(32)), seedHex = Buffer.from(seed).toString('hex');
const kp = Ed25519Keypair.fromSecretKey(seed);
const sig = Uint8Array.from(await signPass(seedHex, col, piece, holder));
ok(sig.length === 64 && await kp.getPublicKey().verify(passMessage(col, piece, holder), sig), 'the pass verifies under the checker public key');
ok(!(await kp.getPublicKey().verify(passMessage(col, piece, '0x' + 'cd'.repeat(32)), sig)), 'and not for another holder');

const GQL = 'https://graphql.mainnet.sui.io/graphql';
const [pqWallet, plainWallet] = process.argv.slice(2);
const proof = await findProof(GQL, pqWallet);
ok(!!proof, 'a wallet that signs with a quantum-safe key is found: ' + proof);
ok((await findProof(GQL, plainWallet)) === null, 'a wallet with no quantum-safe signature gets nothing');
ok((await findProof(GQL, plainWallet, proof)) === null, "someone else's proof transaction is refused");

const env = { CHECKER_SEED: seedHex, COLLECTION: col, GQL };
const call = (body) => onRequestPost({ request: new Request('http://x/api/pass', { method: 'POST', body: JSON.stringify(body) }), env });
let r = await call({ piece, holder: pqWallet });
ok(r.status === 200 && (await r.json()).pass.length === 64, 'the endpoint gives a pass to the quantum-safe wallet');
r = await call({ piece, holder: plainWallet });
ok(r.status === 403, 'and a 403 to the other');
r = await call({ piece: 'junk', holder: pqWallet });
ok(r.status === 400, 'bad input is a 400');
console.log('CHECKER OK');

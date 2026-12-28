/* The quantum-safe checker (Cloudflare Pages Function, also runs in Node 20+).
 *
 * POST /api/pass  { "piece": "0x...", "holder": "0x..." , "digest": "optional" }
 *   -> 200 { "pass": [64 numbers] }   the signature the contract's show_pass() accepts
 *   -> 403 { "error": "..." }         no proof found
 *
 * What counts as proof: a transaction on chain, sent by the holder's address, that succeeded and was
 * signed with a quantum-safe key (Sui signature scheme 7, ML-DSA-65). Sui only accepts that signature
 * if the holder has ADDED such a key to their address, so one of those transactions is the proof.
 * It never asks for a key, a phrase, or for anything to be removed.
 *
 * Vercel: set CHECKER_SEED in Project > Settings > Environment Variables.
 * (Originally a Cloudflare Pages Function.)
 *   CHECKER_SEED   secret, 64 hex characters: the checker's Ed25519 private seed. Its public key
 *                  goes on chain with set_checker. Whoever has this seed can hand out passes.
 *   COLLECTION     the Collection object id
 *   GQL            https://graphql.mainnet.sui.io/graphql  (or testnet)
 */
const PQ_FLAG = 7;                      // ML-DSA-65
const TAG = 'ENTANGLED_PAIRS_SAFE_V1';
const hex = (s) => Uint8Array.from(s.replace(/^0x/, '').match(/.{2}/g).map((b) => parseInt(b, 16)));
const isId = (s) => typeof s === 'string' && /^0x[0-9a-f]{64}$/.test(s);
const PKCS8 = hex('302e020100300506032b657004220420');

export function passMessage(collection, piece, holder) {
  return Uint8Array.from([...new TextEncoder().encode(TAG), ...hex(collection), ...hex(piece), ...hex(holder)]);
}

export async function signPass(seedHex, collection, piece, holder) {
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from([...PKCS8, ...hex(seedHex)]), { name: 'Ed25519' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('Ed25519', key, passMessage(collection, piece, holder)))];
}

async function gql(url, query, variables) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
  const j = await r.json();
  if (j.errors) throw new Error('reader error');
  return j.data;
}

const flagOf = (b64) => { try { return atob(b64).charCodeAt(0); } catch (e) { return -1; } };
const proves = (n, holder) => n && n.sender?.address === holder && n.effects?.status === 'SUCCESS' && (n.signatures || []).some((s) => flagOf(s.signatureBytes) === PQ_FLAG);
const FIELDS = 'digest sender{ address } effects{ status } signatures{ signatureBytes }';

/** Digest of a transaction that proves the holder signs with a quantum-safe key, or null. */
export async function findProof(url, holder, digest) {
  if (digest) {
    const d = await gql(url, `query($d:String!){ transaction(digest:$d){ ${FIELDS} } }`, { d: digest });
    return proves(d.transaction, holder) ? d.transaction.digest : null;
  }
  let before = null;
  for (let page = 0; page < 4; page++) {            // the holder's last 200 sent transactions
    const d = await gql(url, `query($a:SuiAddress!,$c:String){ transactions(last:50, before:$c, filter:{sentAddress:$a}){ pageInfo{ hasPreviousPage startCursor } nodes{ ${FIELDS} } } }`, { a: holder, c: before });
    const hit = d.transactions.nodes.find((n) => proves(n, holder));
    if (hit) return hit.digest;
    if (!d.transactions.pageInfo.hasPreviousPage) break;
    before = d.transactions.pageInfo.startCursor;
  }
  return null;
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

// Vercel Function (Node runtime). Collection and reader are fixed for the live mainnet collection;
// only the checker seed is secret and comes from the CHECKER_SEED environment variable.
const COLLECTION = process.env.COLLECTION || '0xf2fea217511a78c29903dfdfe62586cf0213b3cf458905bc890d40c9f294af8b';
const GQL = process.env.GQL || 'https://graphql.mainnet.sui.io/graphql';

export async function POST(request) {
  let b; try { b = await request.json(); } catch (e) { return json({ error: 'Bad request.' }, 400); }
  const piece = String(b.piece || '').toLowerCase(), holder = String(b.holder || '').toLowerCase();
  if (!isId(piece) || !isId(holder)) return json({ error: 'Bad request.' }, 400);
  if (b.digest !== undefined && !/^[1-9A-HJ-NP-Za-km-z]{32,50}$/.test(String(b.digest))) return json({ error: 'Bad request.' }, 400);
  const seed = (process.env.CHECKER_SEED || '').trim();
  if (!/^[0-9a-f]{64}$/.test(seed)) return json({ error: 'The quantum-safe checker is not switched on yet.' }, 503);
  let proof;
  try { proof = await findProof(GQL, holder, b.digest); } catch (e) { return json({ error: 'Could not read the chain. Try again.' }, 502); }
  if (!proof) return json({ error: 'No transaction signed with a quantum-safe key was found for this wallet. Add a quantum-safe key in your wallet, send any transaction with it, then try again.' }, 403);
  return json({ pass: await signPass(seed, COLLECTION, piece, holder), proof });
}
export function GET() { return json({ ok: true, ready: /^[0-9a-f]{64}$/.test((process.env.CHECKER_SEED || '').trim()) }); }

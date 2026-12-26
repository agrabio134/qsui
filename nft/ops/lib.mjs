/* Shared helpers: network client, signer, run a transaction, read an object. */
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { bcs } from '@mysten/sui/bcs';
import { readFileSync } from 'fs';
import os from 'os';

export const NET = process.env.NET || 'testnet';
export const client = new SuiGrpcClient({ network: NET, baseUrl: `https://fullnode.${NET}.sui.io:443` });
const GQL = `https://graphql.${NET}.sui.io/graphql`;

/** Signer from SUI_KEY (a suiprivkey... string), or from the local Sui keystore by address (KEY_ADDRESS). */
export function signer() {
  if (process.env.SUI_KEY) return Ed25519Keypair.fromSecretKey(process.env.SUI_KEY);
  const want = process.env.KEY_ADDRESS;
  if (!want) throw new Error('set SUI_KEY, or KEY_ADDRESS to use the local keystore');
  for (const k of JSON.parse(readFileSync(os.homedir() + '/.sui/sui_config/sui.keystore', 'utf8'))) {
    const raw = Uint8Array.from(Buffer.from(k, 'base64'));
    if (raw[0] !== 0) continue;
    const kp = Ed25519Keypair.fromSecretKey(raw.slice(1));
    if (kp.getPublicKey().toSuiAddress() === want) return kp;
  }
  throw new Error('that address is not in the keystore');
}

export async function run(tx, kp) {
  tx.setSender(kp.getPublicKey().toSuiAddress());
  const bytes = await tx.build({ client });
  const { signature } = await kp.signTransaction(bytes);
  const r = await client.core.executeTransaction({ transaction: bytes, signatures: [signature], include: { effects: true, objectTypes: true, events: true } });
  const t = r.Transaction ?? r.transaction ?? r;
  const ok = t.effects?.status?.success ?? (t.effects?.status?.status === 'success');
  if (!ok) throw new Error('transaction failed: ' + JSON.stringify(t.effects?.status ?? r).slice(0, 400));
  await client.core.waitForTransaction({ digest: t.digest });
  return t;
}

export function created(t, typePart) {
  const types = t.objectTypes || {};
  return (t.effects.changedObjects || []).filter((o) => o.idOperation === 'Created' && (types[o.objectId] || '').includes(typePart)).map((o) => o.objectId);
}

export async function gql(query, variables = {}) {
  const r = await fetch(GQL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
  const j = await r.json();
  if (j.errors) throw new Error(JSON.stringify(j.errors).slice(0, 300));
  return j.data;
}

/** Read an object, waiting until the indexer shows it in the state `until` asks for (the indexer runs a few seconds behind). */
export async function read(id, until = (o) => true) {
  let o;
  for (let n = 0; n < 30; n++) {
    o = await readNow(id);
    if (o.id !== undefined && until(o)) return o;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return o;
}

async function readNow(id) {
  const d = await gql('query($id:SuiAddress!){ object(address:$id){ owner{ __typename ... on AddressOwner{ address{ address } } } asMoveObject{ contents{ json } } } }', { id });
  return { owner: d.object?.owner?.address?.address, ...d.object?.asMoveObject?.contents?.json };
}

/** The bytes the contract checks a pass against: tag, collection id, piece id, holder. */
export function passMessage(collection, piece, holder) {
  const a = (x) => bcs.Address.serialize(x).toBytes();
  return Uint8Array.from([...Buffer.from('ENTANGLED_PAIRS_SAFE_V1'), ...a(collection), ...a(piece), ...a(holder)]);
}

/* Publish the package from the bytecode that CI built (move/build.json, from
 * `sui move build --dump-bytecode-as-base64`), then write deploy.json with the four ids.
 *   NET=mainnet SUI_KEY=suiprivkey... node publish.mjs
 */
import { Transaction } from '@mysten/sui/transactions';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { signer, run, created } from './lib.mjs';

if (existsSync(new URL('./deploy.json', import.meta.url))) throw new Error('deploy.json exists: already published');
const { modules, dependencies } = JSON.parse(readFileSync(new URL('../move/build.json', import.meta.url)));
const kp = signer(), me = kp.getPublicKey().toSuiAddress();
const tx = new Transaction();
const up = tx.publish({ modules, dependencies });
tx.transferObjects([up], me);
tx.setGasBudget(1_500_000_000n);
const t = await run(tx, kp);
const pick = (part) => created(t, part)[0];
const pkg = (t.effects.changedObjects || []).find((o) => o.idOperation === 'Created' && (t.objectTypes?.[o.objectId] || '') === 'package')?.objectId
  || (t.objectTypes && Object.entries(t.objectTypes).find(([, v]) => v === 'package')?.[0]);
const D = { pkg, collection: pick('::pairs::Collection'), cap: pick('::pairs::AdminCap'), publisher: pick('::package::Publisher'), upgradeCap: pick('::package::UpgradeCap'), digest: t.digest };
console.log(D);
writeFileSync(new URL('./deploy.json', import.meta.url), JSON.stringify(D, null, 1));

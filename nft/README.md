# Entangled Pairs

2,222 mints. Each mint is one particle: one NFT, half of a pair. On-chain randomness entangles it with
another minter's particle. Two NFTs, two owners, one image. 1,111 pairs, 1,111 images.
Either partner observes and the pair is dealt its image. When both halves have shown a quantum-safe pass,
the pair takes its final form.

You deploy this from your own wallet and you own everything: the contract, the admin key, the
checker key, the page. Nothing here calls home.

## What is in the box

| Folder | What it is |
| --- | --- |
| `move/` | The contract (`sources/pairs.move`) and its tests. `sui move test` runs 17 tests. |
| `art/` | `art.py` draws the whole set. `manifest.json` lists all 1,111 images, `traits.bin` is the same table packed for the chain. `out2/` holds the pictures after `python3 art.py render2`. |
| `page/` | The mint page (static files) and the checker (`functions/api/pass.js`, a Cloudflare Pages Function). |
| `ops/` | Scripts: `setup.mjs` (admin steps), `buy_qsui.mjs` (mint SUI into a QSUI buy and burn), `e2e_testnet.mjs` (the full test run). |
| `marketing/` | Launch plan, images, video prompts. |

## How it behaves

- **Mint** pays exactly `price x count` in SUI and gives `count` particles. A new particle is UNPAIRED.
- **Entangled.** The first 20 particles (the pool size, `setup.mjs pool`) wait. After that every new mint
  is matched to a random particle from the waiting pool, picked by Sui's on-chain randomness, and the
  matched pair is ENTANGLED. Nobody can choose or predict their partner. Near the end of the mint every
  new particle is matched, so a full mint leaves nobody unpaired. If you close the sale early, run
  `setup.mjs settle` to pair whoever is waiting (with an odd number, one stays unpaired until one more mints).
- **Observe** (`open`) works on an entangled particle. It uses on-chain randomness to deal the pair one of
  the images nobody has yet. No image is dealt twice. Nobody, including the team, can know or choose it.
- **One image.** Both NFTs of a pair show the same image. Before the final form each shows it with its
  own side lit and the partner's side faded.
- **Partner in another wallet.** Pairing and observing are decided on chain at once. A particle sitting in
  someone else's wallet keeps its old picture until its holder taps Reveal once (`sync`); Sui does not let
  anyone edit an NFT in someone else's wallet. The page always shows the real state.
- **Quantum safe.** A half shows a pass signed by the checker and gets a gold mark on its side. When both
  halves have, the pair takes its final form: one gold image, the same on both NFTs. The checker gives a
  pass to a wallet that has sent a transaction signed with a quantum-safe key. Holders only ever ADD a key.
  Nothing asks them to remove one.
- **Money.** Each mint payment is split as it arrives. Before `set_bonded`: 100% for the QSUI buy.
  After: 50% QSUI buy, 25% ONE buy and burn, 25% contests. `payout` (anyone can call it) sends the
  three amounts to the three wallets you set. The buys themselves are done from those wallets with
  `ops/buy_qsui.mjs`; the contract does not trade.

## Pictures

`python3 art.py render2` writes 5,557 files to `art/out2/`:

| File | Shown when |
| --- | --- |
| `unpaired.png` | no partner yet |
| `sealed.png` | entangled, not observed (superposition) |
| `{n}a.png` / `{n}b.png` | observed: the pair's image with side A / side B lit |
| `{n}ap.png` / `{n}bp.png` | same, after that half has its pass |
| `{n}s.png` | final form, both halves |

`n` is the image number, 0 to 1110. The contract builds these names itself; keep them.

## Deploy, in order

1. **Pictures.** `cd art && python3 art.py render2` (about 1.5 GB, 5,557 files). Host the `out2/` folder
   anywhere that serves files over https. Keep the file names.
2. **Publish.** `cd move && sui client publish`. Note four ids from the output: the package, and the
   created `Collection`, `AdminCap` and `Publisher` objects. Put them in `ops/deploy.json`
   (copy `deploy.example.json`).
3. **Set up** (`cd ops && npm install`, then with `NET=mainnet SUI_KEY=...`):
   `node setup.mjs display`, `traits`, `url https://your-host/art`, `wallets 0x.. 0x.. 0x..`, `price 5`.
   `traits` locks the art table for good, so run it only once you are happy with the set.
4. **Page.** Edit `page/config.json` (network `mainnet`, chain `sui:mainnet`, the mainnet GraphQL address,
   your package and collection ids, `artBase` = the picture address). Deploy `page/` to Cloudflare Pages.
5. **Checker** (can wait until after mint). Make a random 32 byte seed, keep it secret, set it as
   `CHECKER_SEED` on the Pages project with `COLLECTION` and `GQL`. Put the matching public key on
   chain with `node setup.mjs checker <public key hex>`, and set `"checker": "/api/pass"` in `config.json`.
6. **Open.** `node setup.mjs sale open`. Check `node setup.mjs status`.
7. **During the mint.** `node setup.mjs payout` whenever you like, then from the QSUI wallet
   `node buy_qsui.mjs 250` (dry run) and `node buy_qsui.mjs 250 --send`. A few hundred SUI at a time.
8. **When QSUI bonds.** `node setup.mjs bonded`. From then on the ONE share is burned with
   `node buy_qsui.mjs <SUI> --one-burn --send` from the ONE burn wallet.

## What has been tested, and what has not

Tested: 17 contract tests; a full run on testnet (mint, random pairing, observe, partner sync, passes,
final image, settle, split, payout);
the checker against real mainnet wallets; `buy_qsui.mjs` as a mainnet dry run (not sent).

Not tested yet: the page with a real wallet tapping through it; the checker deployed on Pages;
a real `buy_qsui.mjs --send`. The contract has not had an outside audit. Do a small real mint
yourself before announcing.

## Keys

- **AdminCap wallet**: can open and close the sale, change price, wallets and picture address, and
  flip `bonded`. It cannot take the mint money anywhere except the three wallets it sets, cannot
  choose art, and cannot change the art table after `traits`.
- **Checker seed**: can hand out quantum-safe passes. If it leaks, set a new one with `setup.mjs checker`.

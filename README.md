# Quantum Sui ($QSUI) — website + Burn Vault

- **Website:** `site/index.html` (story, episodes, gallery) and `site/burn.html` (the Burn Vault).
- **Hosting:** GitHub Pages, deployed by `.github/workflows/pages.yml` on every push to `main`.
- **Burn bot:** `.github/workflows/keeper.yml` runs `keeper/keeper.mjs` every hour.

## How the Burn Vault works
There is no database. Everything is read from the Sui blockchain (GraphQL, `https://graphql.mainnet.sui.io/graphql`).

1. A user picks a token, an amount and a duration (1–365 days) on `burn.html` and signs **one** transaction:
   - the tokens go to the **vault** `0xa8572ed1e3d16aa7081cace33bffcbdf53b2331b01472deb5f401a6c8cb4dc5d`
   - `100,000 QSUI + N base units` go to the fee wallet `0x3299…b0ec` (N = days; that is how the duration is recorded on-chain)
2. The order is split into equal daily slices: by the end of day *k* the vault has burned `amount × k / days`.
3. Every hour the bot rebuilds all orders and all past burns from the chain, works out what is due,
   and sends it from the vault to `0x0` (the Sui dead address). Because it compares against burns that
   are already on-chain, it can never burn the same slice twice, and if it misses runs it catches up.

A deposit to the vault without a valid fee (or with several tokens at once) is not an order. The bot
lists it in its log as "unmatched" so the team can refund it by hand.

## Setup checklist
1. **Vault key** → repo *Settings → Secrets and variables → Actions → New repository secret*,
   name `VAULT_SECRET_KEY`, value = the `suiprivkey1…` line from your backup file.
   Without it the bot runs read-only (it only prints what it would burn).
2. **Gas** → send 1–2 SUI to the vault address. Each burn costs a tiny amount of gas.
3. **Pages** → *Settings → Pages → Source: GitHub Actions* (already done if the site is live).
4. **Test** → burn something small for 1 day. Then *Actions → Burn keeper → Run workflow*.
   The first slice burns after 24 hours.

## Changing things
- Addresses, fee, durations: `src/config.js`, then `npm install && npm run build` and commit `site/`.
- Text and lore: `src/index.html` / `src/burn.html`, then rebuild.
- Episodes and art: `site/media/`, lists in `src/site.js`.
- Tests: `node test/ledger.test.mjs`.

## Good to know
- The vault is custodial: users trust the team's wallet and bot. Every deposit and burn is public on Suiscan.
- GitHub pauses scheduled workflows after 60 days without commits; the bot makes a small "heartbeat" commit on the 1st of each month to stay on.
- $QSUI is a community memecoin, not affiliated with Sui Foundation or Mysten Labs.

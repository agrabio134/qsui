// ============================================================
//  QSUI BURN VAULT — CONFIG (shared by the website and the keeper bot)
// ============================================================
export const CONFIG = {
  // $QSUI coin type
  QSUI_TYPE: "0xb5d52b6fc4cfcd15ec65ebfb10437709057b0d0aa6d69f1d0f885dea9eeaceb8::qsui::QSUI",

  // Flat fee per burn order, in whole QSUI
  FEE_QSUI: 100000n,
  // Share of every fee burned on the spot (sent to 0x0 in the same transaction). The rest goes to marketing.
  FEE_BURN_PCT: 60,

  // Marketing wallet: receives the remaining 40% of each fee
  FEE_ADDRESS: "0x32992c0ba10a77cbe918f403faa74614bf73c0e0459d30ed2178d7c50a44b0ec",

  // Vault wallet: holds tokens until they are burned. The keeper bot holds its key.
  VAULT_ADDRESS: "0xa8572ed1e3d16aa7081cace33bffcbdf53b2331b01472deb5f401a6c8cb4dc5d",

  // QSUI Forge (PFP & meme maker): one-time unlock of the premium pack, paid in QSUI and burned 100%.
  // The last few base units (FORGE_TAG) mark the payment so the site can find it again on-chain.
  FORGE_PRICE_QSUI: 25000n,
  FORGE_TAG: 777n,
  // $ONE payments: set the coin type and where ONE goes once the ONE team picks a burn or liquidity route.
  // $ONE (JustOneSui). Premium can also be paid in ONE; it goes to FORGE_ONE_DEST (0x0 = burned).
  // To route ONE to a liquidity wallet instead, put that wallet's address here.
  ONE_TYPE: "0xaaffd090b57fcdcf293f7e7ec59c119acc910eeb5fc4aadfb4185fa56b6a2cb5::suipump::SUIPUMP",
  FORGE_PRICE_ONE: 100000n,
  FORGE_ONE_DEST: "0x0",

  // Sui dead address — burned tokens go here and can never move again
  BURN_ADDRESS: "0x0",

  // Only count orders sent at or after this time (ms). Keeps old test transfers out.
  START_MS: Date.UTC(2026, 11, 19),

  PRESETS: [7, 10, 30, 90],
  MIN_DAYS: 1,
  MAX_DAYS: 365,

  NETWORK: "mainnet",
  CHAIN: "sui:mainnet",
  GRAPHQL_URL: "https://graphql.mainnet.sui.io/graphql",
  EXPLORER_TX: "https://suiscan.xyz/mainnet/tx/",
  EXPLORER_ACCOUNT: "https://suiscan.xyz/mainnet/account/",
};

// Values in window.QSUI_CONFIG (set in the HTML) override the defaults above.
if (typeof window !== "undefined" && window.QSUI_CONFIG) Object.assign(CONFIG, window.QSUI_CONFIG);
CONFIG.FEE_QSUI = BigInt(CONFIG.FEE_QSUI);
CONFIG.FORGE_PRICE_QSUI = BigInt(CONFIG.FORGE_PRICE_QSUI);
CONFIG.FORGE_TAG = BigInt(CONFIG.FORGE_TAG);
CONFIG.FORGE_PRICE_ONE = BigInt(CONFIG.FORGE_PRICE_ONE || 0);

export const VAULT_READY = !/^0x0+$/.test(CONFIG.VAULT_ADDRESS);

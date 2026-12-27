/// Entangled Pairs.
///
/// A mint gives ONE sealed piece. Pieces are entangled two by two, at random: a new piece
/// either joins the waiting pool or is matched to a random piece already waiting there.
/// Two pieces, two owners, one image. The first time either holder observes, on-chain
/// randomness deals one artwork to the pair, which decides both pieces at once.
/// When both halves have shown a pass from the quantum-safe checker, the pair is secured
/// and both pieces take their final form.
///
/// A piece sitting in someone's wallet cannot be edited by anyone else, so the truth about
/// a piece (its pair, its half, its partner) lives in the collection. `sync` copies it onto the piece.
///
/// Mint payments are split the moment they arrive: 50% to the QSUI buy-and-burn wallet,
/// 50% to the QSUI team wallet. Anyone can push the collected SUI out with `payout`.
module entangled::pairs;

use std::string::{Self, String};
use sui::balance::{Self, Balance};
use sui::bcs;
use sui::coin::{Self, Coin};
use sui::display_registry::{Self, DisplayRegistry};
use sui::ed25519;
use sui::event;
use sui::package::{Self, Publisher};
use sui::random::{Self, Random};
use sui::sui::SUI;
use sui::table::{Self, Table};
use sui::transfer_policy;
use sui::vec_map::{Self, VecMap};

// ---- errors ----

const ESaleClosed: u64 = 1;

const EBadCount: u64 = 2;

const ESoldOut: u64 = 3;

const EWrongPayment: u64 = 4;

const ETraitsLocked: u64 = 5;

const ETraitsNotLocked: u64 = 6;

const EBadTraits: u64 = 7;

const ENotOpened: u64 = 8;

const EBadPass: u64 = 9;

const ENoChecker: u64 = 10;

const EWrongCollection: u64 = 11;

const EBadKey: u64 = 12;

const EUnpaired: u64 = 13;

const ESaleOpen: u64 = 14;

const EBadPool: u64 = 15;

// ---- settings ----
const MAX_PAIRS: u64 = 1111;
const MAX_PIECES: u64 = 2222;
const START_PRICE: u64 = 5_000_000_000; // 5 SUI for one half
const START_MAX_PER_TX: u64 = 10;
const START_POOL: u64 = 20; // how many unpaired pieces wait before matching starts
const MAX_POOL: u64 = 100;
const TRAIT_BYTES: u64 = 4; // structure, core, scene, colours

const UNPAIRED: u8 = 0;
const SEALED: u8 = 1;
const OBSERVED: u8 = 2;
const SAFE: u8 = 3;

const PASS_TAG: vector<u8> = b"ENTANGLED_PAIRS_SAFE_V1";

public struct PAIRS has drop {}

public struct AdminCap has key, store { id: UID }

public struct Collection has key {
    id: UID,
    price: u64,
    max_per_tx: u64,
    sale_open: bool,
    /// Pieces minted.
    minted: u64,
    /// Pairs made.
    paired: u64,
    opened: u64,
    secured: u64,
    /// Pieces waiting for a partner.
    pool: vector<ID>,
    /// Who minted each waiting piece, same order as `pool`. Used to avoid pairing a wallet with itself.
    pool_minters: vector<address>,
    pool_target: u64,
    /// Where each paired piece sits: which pair, which half.
    seats: Table<ID, Seat>,
    /// Four bytes for each artwork: structure, core, scene, colours.
    traits: vector<u8>,
    traits_locked: bool,
    /// Artworks nobody has been dealt yet.
    remaining: vector<u16>,
    pairs: Table<u64, Pair>,
    /// Ed25519 public key of the quantum-safe checker. Empty until the admin sets it.
    checker: vector<u8>,
    base_url: String,
    for_qsui: Balance<SUI>,
    for_team: Balance<SUI>,
    qsui_wallet: address,
    team_wallet: address,
}

public struct Pair has store {
    a: ID,
    b: ID,
    opened: bool,
    art: u16,
    opened_by: address,
    safe_a: bool,
    safe_b: bool,
}

public struct Seat has copy, drop, store { pair: u64, half: u8 }

/// One half of a pair. `pair`, `half` and `partner` are a copy of what the collection holds,
/// brought up to date by every call that touches the piece.
public struct Particle has key, store {
    id: UID,
    collection: ID,
    /// 0 while unpaired.
    pair: u64,
    /// 0 is A, 1 is B.
    half: u8,
    partner: Option<ID>,
    state: u8,
    art: u16,
    name: String,
    image_url: String,
    attributes: VecMap<String, String>,
}

// ---- events ----
public struct Minted has copy, drop { piece: ID, minter: address, paid: u64 }
public struct Entangled has copy, drop { pair: u64, a: ID, b: ID }
public struct Observed has copy, drop { pair: u64, art: u16, by: address, half: u8 }
public struct PassShown has copy, drop { pair: u64, half: u8, holder: address }
public struct Secured has copy, drop { pair: u64 }
public struct PaidOut has copy, drop { qsui: u64, team: u64 }

fun init(otw: PAIRS, ctx: &mut TxContext) {
    let publisher = package::claim(otw, ctx);

    let (policy, policy_cap) = transfer_policy::new<Particle>(&publisher, ctx);

    let mut remaining = vector[];
    let mut i = 0u16;
    while ((i as u64) < MAX_PAIRS) { remaining.push_back(i); i = i + 1; };

    let me = ctx.sender();
    transfer::share_object(Collection {
        id: object::new(ctx),
        price: START_PRICE,
        max_per_tx: START_MAX_PER_TX,
        sale_open: false,
        minted: 0,
        paired: 0,
        opened: 0,
        secured: 0,
        pool: vector[],
        pool_minters: vector[],
        pool_target: START_POOL,
        seats: table::new(ctx),
        traits: vector[],
        traits_locked: false,
        remaining,
        pairs: table::new(ctx),
        checker: vector[],
        base_url: string::utf8(b""),
        for_qsui: balance::zero(),
        for_team: balance::zero(),
        qsui_wallet: me,
        team_wallet: me,
    });
    transfer::public_share_object(policy);
    transfer::public_transfer(policy_cap, me);
    transfer::public_transfer(publisher, me);
    transfer::public_transfer(AdminCap { id: object::new(ctx) }, me);
}

// ---- mint ----

/// Mint `count` pieces. The payment must be exactly `price * count`.
/// Each new piece either waits in the pool or is entangled with a random piece waiting there.
/// Matching starts once the pool is full, and near the end of the mint every new piece is
/// matched so that nobody is left without a partner.
/// `entry` and not `public` on purpose: nothing can be composed after the random draw.
entry fun mint(c: &mut Collection, payment: Coin<SUI>, count: u64, r: &Random, ctx: &mut TxContext) {
    assert!(c.sale_open, ESaleClosed);
    assert!(c.traits_locked, ETraitsNotLocked);
    assert!(count > 0 && count <= c.max_per_tx, EBadCount);
    assert!(c.minted + count <= MAX_PIECES, ESoldOut);
    assert!(payment.value() == c.price * count, EWrongPayment);

    let mut paid = payment.into_balance();
    let half = paid.value() / 2;
    c.for_team.join(paid.split(half));
    c.for_qsui.join(paid);

    let me = ctx.sender();
    let collection = object::id(c);
    let mut g = random::new_generator(r, ctx);
    let mut n = 0;
    while (n < count) {
        c.minted = c.minted + 1;
        let uid = object::new(ctx);
        let piece = uid.to_inner();
        let waiting = c.pool.length();
        let left = MAX_PIECES - c.minted; // pieces still to be minted after this one
        if (waiting > 0 && (waiting >= c.pool_target || waiting > left)) {
            // Start at a random spot and take the first piece minted by someone else.
            // Only if every waiting piece is the minter's own does it pair with one of them,
            // so the pool never grows past its target and nobody is left over at the end.
            let start = g.generate_u64_in_range(0, waiting - 1);
            let mut at = start;
            let mut k = 0;
            while (k < waiting) {
                let i = (start + k) % waiting;
                if (c.pool_minters[i] != me) { at = i; break };
                k = k + 1;
            };
            let other = c.pool.swap_remove(at);
            c.pool_minters.swap_remove(at);
            entangle(c, other, piece);
        } else {
            c.pool.push_back(piece);
            c.pool_minters.push_back(me);
        };
        let mut p = Particle {
            id: uid, collection, pair: 0, half: 0, partner: option::none(), state: UNPAIRED, art: 0,
            name: string::utf8(b""), image_url: string::utf8(b""), attributes: vec_map::empty(),
        };
        dress(c, &mut p);
        event::emit(Minted { piece, minter: me, paid: c.price });
        transfer::public_transfer(p, me);
        n = n + 1;
    };
}

fun entangle(c: &mut Collection, a: ID, b: ID) {
    c.paired = c.paired + 1;
    let pair = c.paired;
    c.pairs.add(pair, Pair { a, b, opened: false, art: 0, opened_by: @0x0, safe_a: false, safe_b: false });
    c.seats.add(a, Seat { pair, half: 0 });
    c.seats.add(b, Seat { pair, half: 1 });
    event::emit(Entangled { pair, a, b });
}

/// Pair up whoever is still waiting, at random. Only while the sale is closed.
/// If an odd number is waiting, one piece stays in the pool.
entry fun settle(_: &AdminCap, c: &mut Collection, r: &Random, ctx: &mut TxContext) {
    assert!(!c.sale_open, ESaleOpen);
    let mut g = random::new_generator(r, ctx);
    while (c.pool.length() >= 2) {
        let i = g.generate_u64_in_range(0, c.pool.length() - 1);
        let a = c.pool.swap_remove(i);
        c.pool_minters.swap_remove(i);
        let j = g.generate_u64_in_range(0, c.pool.length() - 1);
        let b = c.pool.swap_remove(j);
        c.pool_minters.swap_remove(j);
        entangle(c, a, b);
    };
}

// ---- open ----

/// Observe a piece. If its pair is still undecided, randomness deals the pair an artwork now,
/// for both halves. If the partner already observed, this just shows what was decided.
/// `entry` and not `public` on purpose: nothing can be composed after the random draw.
entry fun open(c: &mut Collection, p: &mut Particle, r: &Random, ctx: &mut TxContext) {
    assert!(p.collection == object::id(c), EWrongCollection);
    let me = object::id(p);
    assert!(c.seats.contains(me), EUnpaired);
    let seat = c.seats[me];
    let pair = &mut c.pairs[seat.pair];
    if (!pair.opened) {
        let mut g = random::new_generator(r, ctx);
        let left = c.remaining.length();
        let at = g.generate_u64_in_range(0, left - 1);
        let art = c.remaining.swap_remove(at);
        pair.opened = true;
        pair.art = art;
        pair.opened_by = ctx.sender();
        c.opened = c.opened + 1;
        event::emit(Observed { pair: seat.pair, art, by: ctx.sender(), half: seat.half });
    };
    dress(c, p);
}

/// Bring a piece's name, picture and traits up to date with its pair. Free to call any time.
public fun sync(c: &Collection, p: &mut Particle) {
    assert!(p.collection == object::id(c), EWrongCollection);
    dress(c, p);
}

// ---- quantum safe ----

/// Show a pass from the checker. The pass is the checker's signature over this collection,
/// this piece and the sender, so it cannot be reused by another wallet or on another piece.
/// The checker only gives a pass to a wallet that has ADDED a quantum-safe key.
public fun show_pass(c: &mut Collection, p: &mut Particle, pass: vector<u8>, ctx: &TxContext) {
    assert!(p.collection == object::id(c), EWrongCollection);
    assert!(c.checker.length() == 32, ENoChecker);
    let msg = pass_message(object::id(c), object::id(p), ctx.sender());
    assert!(ed25519::ed25519_verify(&pass, &c.checker, &msg), EBadPass);
    mark_safe(c, p, ctx.sender());
}

fun mark_safe(c: &mut Collection, p: &mut Particle, holder: address) {
    let me = object::id(p);
    assert!(c.seats.contains(me), EUnpaired);
    let seat = c.seats[me];
    let pair = &mut c.pairs[seat.pair];
    assert!(pair.opened, ENotOpened);
    let was = pair.safe_a && pair.safe_b;
    if (seat.half == 0) pair.safe_a = true else pair.safe_b = true;
    event::emit(PassShown { pair: seat.pair, half: seat.half, holder });
    if (!was && pair.safe_a && pair.safe_b) {
        c.secured = c.secured + 1;
        event::emit(Secured { pair: seat.pair });
    };
    dress(c, p);
}

/// The exact bytes the checker signs.
public fun pass_message(collection: ID, piece: ID, holder: address): vector<u8> {
    let mut m = PASS_TAG;
    m.append(bcs::to_bytes(&collection));
    m.append(bcs::to_bytes(&piece));
    m.append(bcs::to_bytes(&holder));
    m
}

// ---- money ----

/// Send everything collected so far to the two wallets. Anyone can call it.
public fun payout(c: &mut Collection, ctx: &mut TxContext) {
    let q = c.for_qsui.value();
    let t = c.for_team.value();
    if (q > 0) transfer::public_transfer(coin::from_balance(c.for_qsui.withdraw_all(), ctx), c.qsui_wallet);
    if (t > 0) transfer::public_transfer(coin::from_balance(c.for_team.withdraw_all(), ctx), c.team_wallet);
    event::emit(PaidOut { qsui: q, team: t });
}

// ---- admin ----

/// Register how wallets and markets show a piece. Run once, right after publishing.
/// The display registry is the system object at 0xd.
public fun create_display(_: &AdminCap, registry: &mut DisplayRegistry, publisher: &mut Publisher, ctx: &mut TxContext) {
    let (mut d, cap) = display_registry::new_with_publisher<Particle>(registry, publisher, ctx);
    d.set(&cap, b"name".to_string(), b"{name}".to_string());
    d.set(&cap, b"image_url".to_string(), b"{image_url}".to_string());
    d.set(
        &cap,
        b"description".to_string(),
        b"One half of an entangled pair. Two pieces, two owners, one image.".to_string(),
    );
    d.set(&cap, b"project_url".to_string(), b"https://www.qsui.space/pairs".to_string());
    d.share();
    transfer::public_transfer(cap, ctx.sender());
}

/// Load the trait table, in one call or several. Closed for good by `lock_traits`.
public fun add_traits(_: &AdminCap, c: &mut Collection, bytes: vector<u8>) {
    assert!(!c.traits_locked, ETraitsLocked);
    c.traits.append(bytes);
    assert!(c.traits.length() <= MAX_PAIRS * TRAIT_BYTES, EBadTraits);
}

public fun lock_traits(_: &AdminCap, c: &mut Collection) {
    assert!(!c.traits_locked, ETraitsLocked);
    assert!(c.traits.length() == MAX_PAIRS * TRAIT_BYTES, EBadTraits);
    let mut i = 0;
    while (i < MAX_PAIRS) {
        let s = c.traits[i * 4] as u64;
        let co = c.traits[i * 4 + 1] as u64;
        let sc = c.traits[i * 4 + 2] as u64;
        let cl = c.traits[i * 4 + 3] as u64;
        assert!(s < 10 && co < 5 && sc < 6 && cl < 12, EBadTraits);
        i = i + 1;
    };
    c.traits_locked = true;
}

public fun set_sale(_: &AdminCap, c: &mut Collection, open: bool) { c.sale_open = open }

public fun set_price(_: &AdminCap, c: &mut Collection, price: u64) { c.price = price }

public fun set_max_per_tx(_: &AdminCap, c: &mut Collection, n: u64) { c.max_per_tx = n }

public fun set_base_url(_: &AdminCap, c: &mut Collection, url: String) { c.base_url = url }

public fun set_pool_target(_: &AdminCap, c: &mut Collection, n: u64) {
    assert!(n >= 1 && n <= MAX_POOL, EBadPool);
    c.pool_target = n;
}

public fun set_checker(_: &AdminCap, c: &mut Collection, key: vector<u8>) {
    assert!(key.length() == 32, EBadKey);
    c.checker = key;
}

public fun set_wallets(_: &AdminCap, c: &mut Collection, qsui: address, team: address) {
    c.qsui_wallet = qsui;
    c.team_wallet = team;
}

// ---- reads ----
public fun price(c: &Collection): u64 { c.price }
public fun minted(c: &Collection): u64 { c.minted }
public fun paired(c: &Collection): u64 { c.paired }
public fun waiting(c: &Collection): u64 { c.pool.length() }
public fun is_paired(c: &Collection, piece: ID): bool { c.seats.contains(piece) }
public fun seat_of(c: &Collection, piece: ID): (u64, u8) { let s = c.seats[piece]; (s.pair, s.half) }
public fun opened(c: &Collection): u64 { c.opened }
public fun secured(c: &Collection): u64 { c.secured }
public fun held(c: &Collection): (u64, u64) { (c.for_qsui.value(), c.for_team.value()) }
public fun pair_of(p: &Particle): u64 { p.pair }
public fun half(p: &Particle): u8 { p.half }
public fun partner(p: &Particle): Option<ID> { p.partner }
public fun state(p: &Particle): u8 { p.state }
public fun art(p: &Particle): u16 { p.art }
public fun image_url(p: &Particle): String { p.image_url }
public fun attributes(p: &Particle): &VecMap<String, String> { &p.attributes }
public fun pair_opened(c: &Collection, pair: u64): bool { c.pairs[pair].opened }
public fun pair_art(c: &Collection, pair: u64): u16 { c.pairs[pair].art }
public fun pair_secured(c: &Collection, pair: u64): bool { c.pairs[pair].safe_a && c.pairs[pair].safe_b }

// ---- look ----

/// Write a piece's pair, state, name, picture and traits from what the collection holds.
fun dress(c: &Collection, p: &mut Particle) {
    let me = object::id(p);
    let mut at = vec_map::empty<String, String>();
    let mut url = c.base_url;

    if (!c.seats.contains(me)) {
        p.pair = 0;
        p.half = 0;
        p.partner = option::none();
        p.state = UNPAIRED;
        p.art = 0;
        p.name = b"Entangled Particle (unpaired)".to_string();
        url.append_utf8(b"/unpaired.png");
        at.insert(b"State".to_string(), b"Unpaired".to_string());
        p.image_url = url;
        p.attributes = at;
        return
    };

    let seat = c.seats[me];
    let pair = &c.pairs[seat.pair];
    p.pair = seat.pair;
    p.half = seat.half;
    p.partner = option::some(if (seat.half == 0) pair.b else pair.a);

    let letter = if (seat.half == 0) b"A" else b"B";
    let mut name = b"Entangled Pair #".to_string();
    name.append(seat.pair.to_string());
    name.append_utf8(b" ");
    name.append_utf8(letter);
    p.name = name;
    at.insert(b"Pair".to_string(), seat.pair.to_string());
    at.insert(b"Half".to_string(), letter.to_string());

    if (!pair.opened) {
        p.state = SEALED;
        p.art = 0;
        url.append_utf8(b"/sealed.png");
        at.insert(b"State".to_string(), b"Superposition".to_string());
    } else {
        let mine = if (seat.half == 0) pair.safe_a else pair.safe_b;
        let safe = pair.safe_a && pair.safe_b;
        p.state = if (safe) SAFE else OBSERVED;
        p.art = pair.art;
        // One image for the pair. Before the final form each half shows it with its own side lit:
        // {art}a.png / {art}b.png, with a "p" once that half has its pass. Final form: {art}s.png.
        url.append_utf8(b"/");
        url.append((pair.art as u64).to_string());
        if (safe) {
            url.append_utf8(b"s");
        } else {
            url.append_utf8(if (seat.half == 0) b"a" else b"b");
            if (mine) url.append_utf8(b"p");
        };
        url.append_utf8(b".png");

        let i = (pair.art as u64) * TRAIT_BYTES;
        let s = c.traits[i];
        let colours = c.traits[i + 3];
        at.insert(b"State".to_string(), (if (safe) b"Quantum Safe" else b"Observed").to_string());
        at.insert(b"Pass".to_string(), (if (mine) b"Yes" else b"No").to_string());
        at.insert(b"Structure".to_string(), structure_name(s).to_string());
        at.insert(b"Core".to_string(), core_name(c.traits[i + 1]).to_string());
        at.insert(b"Scene".to_string(), scene_name(c.traits[i + 2]).to_string());
        at.insert(b"Colour".to_string(), colour_name(colours, seat.half).to_string());
        at.insert(b"Partner Colour".to_string(), colour_name(colours, 1 - seat.half).to_string());
        at.insert(b"Form".to_string(), form_name(s, seat.half).to_string());
        at.insert(b"Rare".to_string(), (if (s >= 8) b"Yes" else b"No").to_string());
    };
    p.image_url = url;
    p.attributes = at;
}

// The name tables below must stay in the same order as the art generator (art.py).

fun structure_name(i: u8): vector<u8> {
    if (i == 0) b"Atom" else if (i == 1) b"Cage" else if (i == 2) b"Crowned Rings"
    else if (i == 3) b"Tesseract" else if (i == 4) b"Helix" else if (i == 5) b"Pulsar"
    else if (i == 6) b"Broken Orbit" else if (i == 7) b"Partner Core" else if (i == 8) b"The Hole"
    else b"The Box"
}

fun core_name(i: u8): vector<u8> {
    if (i == 0) b"Sphere" else if (i == 1) b"Diamond" else if (i == 2) b"Cube"
    else if (i == 3) b"Ring" else b"None"
}

fun scene_name(i: u8): vector<u8> {
    if (i == 0) b"Grid" else if (i == 1) b"Skyline" else if (i == 2) b"Range"
    else if (i == 3) b"Sea" else if (i == 4) b"Deep Space" else b"Void"
}

fun form_name(structure: u8, half: u8): vector<u8> {
    if (structure == 8) { if (half == 0) b"Black Hole" else b"White Hole" }
    else if (structure == 9) { if (half == 0) b"Alive" else b"Not Alive" }
    else if (half == 0) b"Spin Up" else b"Spin Down"
}

fun colour(i: u8): vector<u8> {
    if (i == 0) b"Cyan" else if (i == 1) b"Magenta" else if (i == 2) b"Green" else if (i == 3) b"Orange"
    else if (i == 4) b"Violet" else if (i == 5) b"Lime" else if (i == 6) b"Ice" else b"Red"
}

/// The twelve colour pairings: (A, B).
fun colour_name(pairing: u8, half: u8): vector<u8> {
    let a = vector[0u8, 2, 4, 6, 0, 1, 4, 7, 5, 2, 3, 7];
    let b = vector[1u8, 3, 5, 7, 3, 2, 6, 0, 1, 4, 6, 5];
    colour(if (half == 0) a[pairing as u64] else b[pairing as u64])
}

// ---- tests ----
#[test_only]
public fun init_for_testing(ctx: &mut TxContext) { init(PAIRS {}, ctx) }

#[test_only]
public fun mark_safe_for_testing(c: &mut Collection, p: &mut Particle, holder: address) { mark_safe(c, p, holder) }

#[test_only]
public fun mint_for_testing(c: &mut Collection, payment: Coin<SUI>, count: u64, r: &Random, ctx: &mut TxContext) { mint(c, payment, count, r, ctx) }

#[test_only]
public fun settle_for_testing(cap: &AdminCap, c: &mut Collection, r: &Random, ctx: &mut TxContext) { settle(cap, c, r, ctx) }

#[test_only]
public fun open_for_testing(c: &mut Collection, p: &mut Particle, r: &Random, ctx: &mut TxContext) { open(c, p, r, ctx) }

#[test_only]
public fun remaining_for_testing(c: &Collection): u64 { c.remaining.length() }

/// Jump the mint counter forward, as if that many more pieces had been minted and paired.
#[test_only]
public fun skip_ahead_for_testing(c: &mut Collection, minted: u64) {
    assert!(minted >= c.minted && (minted - c.minted) % 2 == 0);
    c.minted = minted;
}

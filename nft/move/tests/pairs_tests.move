#[test_only]
module entangled::pairs_tests;

use entangled::pairs::{Self, Collection, AdminCap, Particle};
use sui::coin;
use sui::random::{Self, Random};
use sui::sui::SUI;
use sui::test_scenario::{Self as ts, Scenario};

const ADMIN: address = @0xAD;
const ALICE: address = @0xA1;
const BOB: address = @0xB0;
const Q: address = @0x51;
const T: address = @0x52;
const PRICE: u64 = 5_000_000_000;

/// Every artwork gets the same plain traits except the last, which is a rare.
fun traits(): vector<u8> {
    let mut v = vector[];
    let mut i = 0;
    while (i < 1110) { v.append(vector[(i % 8) as u8, (i % 4) as u8, (i % 6) as u8, (i % 12) as u8]); i = i + 1; };
    v.append(vector[8u8, 4, 4, 10]);
    v
}

fun setup(): Scenario {
    let mut s = ts::begin(@0x0);
    random::create_for_testing(s.ctx());
    s.next_tx(@0x0);
    let mut r = s.take_shared<Random>();
    r.update_randomness_state_for_testing(0, x"1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F", s.ctx());
    ts::return_shared(r);
    s.next_tx(ADMIN);
    pairs::init_for_testing(s.ctx());
    s.next_tx(ADMIN);
    let cap = s.take_from_sender<AdminCap>();
    let mut c = s.take_shared<Collection>();
    cap.add_traits(&mut c, traits());
    cap.lock_traits(&mut c);
    cap.set_base_url(&mut c, b"https://x.test/art".to_string());
    cap.set_wallets(&mut c, Q, T);
    cap.set_sale(&mut c, true);
    cap.set_max_per_tx(&mut c, 50);
    ts::return_shared(c);
    s.return_to_sender(cap);
    s
}

fun pool(s: &mut Scenario, n: u64) {
    s.next_tx(ADMIN);
    let cap = s.take_from_sender<AdminCap>();
    let mut c = s.take_shared<Collection>();
    cap.set_pool_target(&mut c, n);
    ts::return_shared(c);
    s.return_to_sender(cap);
}

fun close_and_settle(s: &mut Scenario) {
    s.next_tx(ADMIN);
    let cap = s.take_from_sender<AdminCap>();
    let mut c = s.take_shared<Collection>();
    let r = s.take_shared<Random>();
    cap.set_sale(&mut c, false);
    pairs::settle_for_testing(&cap, &mut c, &r, s.ctx());
    ts::return_shared(c);
    ts::return_shared(r);
    s.return_to_sender(cap);
}

/// One pair, half A with Alice and half B with Bob.
fun alice_and_bob(): Scenario {
    let mut s = setup();
    pool(&mut s, 1);
    mint(&mut s, ALICE, 1);
    mint(&mut s, BOB, 1);
    s
}

fun url(art: u16, tail: vector<u8>): std::string::String {
    let mut u = b"https://x.test/art/".to_string();
    u.append((art as u64).to_string());
    u.append_utf8(tail);
    u
}

fun mint(s: &mut Scenario, who: address, count: u64) {
    s.next_tx(who);
    let mut c = s.take_shared<Collection>();
    let pay = coin::mint_for_testing<SUI>(PRICE * count, s.ctx());
    let r = s.take_shared<Random>();
    pairs::mint_for_testing(&mut c, pay, count, &r, s.ctx());
    ts::return_shared(c);
    ts::return_shared(r);
}

#[test]
fun a_piece_waits_unpaired_then_gets_a_random_partner() {
    let mut s = setup();
    pool(&mut s, 3);
    mint(&mut s, ALICE, 3);
    s.next_tx(ALICE);
    let c = s.take_shared<Collection>();
    assert!(c.minted() == 3 && c.waiting() == 3 && c.paired() == 0);
    let ids = s.ids_for_sender<Particle>();
    assert!(ids.length() == 3);
    let x = s.take_from_sender_by_id<Particle>(ids[0]);
    assert!(x.state() == 0 && x.pair_of() == 0 && x.partner().is_none());
    assert!(x.image_url() == b"https://x.test/art/unpaired.png".to_string());
    s.return_to_sender(x);
    ts::return_shared(c);

    // the pool is full, so Bob's piece is entangled with one of Alice's
    mint(&mut s, BOB, 1);
    s.next_tx(BOB);
    let c = s.take_shared<Collection>();
    assert!(c.minted() == 4 && c.waiting() == 2 && c.paired() == 1);
    let his = s.take_from_sender<Particle>();
    assert!(his.state() == 1 && his.pair_of() == 1 && his.half() == 1);
    assert!(his.image_url() == b"https://x.test/art/sealed.png".to_string());
    let partner = *his.partner().borrow();
    assert!(ids.contains(&partner) && c.is_paired(partner));

    // her piece still shows unpaired until it is synced: nobody can edit it in her wallet
    s.next_tx(ALICE);
    let mut hers = s.take_from_sender_by_id<Particle>(partner);
    assert!(hers.state() == 0);
    c.sync(&mut hers);
    assert!(hers.state() == 1 && hers.pair_of() == 1 && hers.half() == 0);
    assert!(*hers.partner().borrow() == object::id(&his));
    let mut still = 0;
    let mut i = 0;
    while (i < 3) { if (!c.is_paired(ids[i])) still = still + 1; i = i + 1; };
    assert!(still == 2);
    s.return_to_sender(hers);
    ts::return_to_address(BOB, his);
    ts::return_shared(c);
    s.end();
}

#[test]
fun observing_one_decides_both() {
    let mut s = alice_and_bob();
    s.next_tx(ALICE);
    let mut c = s.take_shared<Collection>();
    let r = s.take_shared<Random>();
    let mut hers = s.take_from_sender<Particle>();
    assert!(hers.state() == 0); // minted first, so it went into the pool
    pairs::open_for_testing(&mut c, &mut hers, &r, s.ctx());
    assert!(hers.state() == 2 && hers.half() == 0);
    assert!(c.pair_opened(1) && c.opened() == 1 && c.remaining_for_testing() == 1110);
    let art = hers.art();
    assert!(c.pair_art(1) == art);
    s.return_to_sender(hers);

    // Bob's half is already decided on chain; observing it changes nothing and deals no new art
    s.next_tx(BOB);
    let mut his = s.take_from_sender<Particle>();
    assert!(his.state() == 1);
    pairs::open_for_testing(&mut c, &mut his, &r, s.ctx());
    assert!(his.state() == 2 && his.art() == art && his.half() == 1);
    assert!(c.opened() == 1 && c.remaining_for_testing() == 1110);
    assert!(his.attributes().get(&b"State".to_string()) == &b"Observed".to_string());
    assert!(his.attributes().get(&b"Pass".to_string()) == &b"No".to_string());
    s.return_to_sender(his);
    ts::return_shared(c);
    ts::return_shared(r);
    s.end();
}

#[test, expected_failure(abort_code = pairs::EUnpaired)]
fun an_unpaired_piece_cannot_be_observed() {
    let mut s = setup();
    mint(&mut s, ALICE, 1);
    s.next_tx(ALICE);
    let mut c = s.take_shared<Collection>();
    let r = s.take_shared<Random>();
    let mut x = s.take_from_sender<Particle>();
    pairs::open_for_testing(&mut c, &mut x, &r, s.ctx());
    abort 0
}

#[test]
fun every_pair_gets_a_different_artwork() {
    let mut s = setup();
    let mut n = 0;
    while (n < 8) { mint(&mut s, ALICE, 50); n = n + 1; };
    close_and_settle(&mut s);
    s.next_tx(ALICE);
    let mut c = s.take_shared<Collection>();
    let r = s.take_shared<Random>();
    assert!(c.minted() == 400 && c.paired() == 200 && c.waiting() == 0);
    let ids = s.ids_for_sender<Particle>();
    let mut seen = vector<u16>[];
    let mut pairs_seen = vector<u64>[];
    let mut i = 0;
    while (i < ids.length()) {
        let mut p = s.take_from_sender_by_id<Particle>(ids[i]);
        pairs::open_for_testing(&mut c, &mut p, &r, s.ctx());
        if (p.half() == 0) {
            assert!(!seen.contains(&p.art()) && !pairs_seen.contains(&p.pair_of()));
            seen.push_back(p.art());
            pairs_seen.push_back(p.pair_of());
        };
        assert!(p.art() == c.pair_art(p.pair_of()));
        s.return_to_sender(p);
        i = i + 1;
    };
    assert!(seen.length() == 200 && c.opened() == 200 && c.remaining_for_testing() == 911);
    ts::return_shared(c);
    ts::return_shared(r);
    s.end();
}

fun skip_to(s: &mut Scenario, minted: u64) {
    s.next_tx(ADMIN);
    let mut c = s.take_shared<Collection>();
    c.skip_ahead_for_testing(minted);
    ts::return_shared(c);
}

#[test]
fun the_end_of_the_mint_leaves_nobody_without_a_partner() {
    let mut s = setup();
    mint(&mut s, ALICE, 50); // 20 wait, then the pool cycles: 15 matched, 20 still waiting
    s.next_tx(ALICE);
    let c = s.take_shared<Collection>();
    let w = c.waiting();
    assert!(w == 20 && c.paired() == 15);
    ts::return_shared(c);
    // 30 pieces from the end, with 20 still waiting
    skip_to(&mut s, 2192);
    mint(&mut s, BOB, 5);
    s.next_tx(BOB);
    let c = s.take_shared<Collection>();
    // 25 left to mint. The pool keeps cycling 19/20 until it must drain.
    assert!(c.minted() == 2197 && c.waiting() <= 21);
    ts::return_shared(c);
    mint(&mut s, BOB, 24);
    s.next_tx(BOB);
    let c = s.take_shared<Collection>();
    assert!(c.minted() == 2221 && c.waiting() == 1);
    ts::return_shared(c);
    mint(&mut s, BOB, 1);
    s.next_tx(BOB);
    let c = s.take_shared<Collection>();
    assert!(c.minted() == 2222 && c.waiting() == 0);
    ts::return_shared(c);
    s.end();
}

#[test]
fun a_small_pool_also_drains_at_the_end() {
    let mut s = setup();
    pool(&mut s, 100);
    mint(&mut s, ALICE, 50);
    mint(&mut s, ALICE, 50); // 100 waiting, nothing matched yet
    skip_to(&mut s, 2100);
    // 122 left and 100 waiting: 11 more join (111 waiting, 111 left), then every mint is matched
    mint(&mut s, BOB, 50);
    mint(&mut s, BOB, 50);
    mint(&mut s, BOB, 22);
    s.next_tx(BOB);
    let c = s.take_shared<Collection>();
    assert!(c.minted() == 2222 && c.waiting() == 0 && c.paired() == 111);
    ts::return_shared(c);
    s.end();
}

#[test, expected_failure(abort_code = pairs::ESoldOut)]
fun cannot_mint_past_2222() {
    let mut s = setup();
    skip_to(&mut s, 2220);
    mint(&mut s, ALICE, 2);
    mint(&mut s, ALICE, 1);
    abort 0
}

#[test]
fun settle_pairs_the_pool_and_leaves_an_odd_one_waiting() {
    let mut s = setup();
    mint(&mut s, ALICE, 7);
    close_and_settle(&mut s);
    s.next_tx(ALICE);
    let c = s.take_shared<Collection>();
    assert!(c.paired() == 3 && c.waiting() == 1);
    ts::return_shared(c);
    s.end();
}

#[test, expected_failure(abort_code = pairs::ESaleOpen)]
fun settle_is_refused_while_the_sale_is_open() {
    let mut s = setup();
    mint(&mut s, ALICE, 4);
    s.next_tx(ADMIN);
    let cap = s.take_from_sender<AdminCap>();
    let mut c = s.take_shared<Collection>();
    let r = s.take_shared<Random>();
    pairs::settle_for_testing(&cap, &mut c, &r, s.ctx());
    abort 0
}

#[test]
fun money_splits_half_qsui_half_team() {
    let mut s = setup();
    mint(&mut s, ALICE, 3);
    mint(&mut s, BOB, 2);
    s.next_tx(BOB);
    let mut c = s.take_shared<Collection>();
    let (q, t) = c.held();
    assert!(q == 5 * PRICE / 2 && t == 5 * PRICE / 2);
    c.payout(s.ctx());
    let (q, t) = c.held();
    assert!(q == 0 && t == 0);
    ts::return_shared(c);
    s.next_tx(BOB);
    let cq = s.take_from_address<coin::Coin<SUI>>(Q);
    let ct = s.take_from_address<coin::Coin<SUI>>(T);
    assert!(cq.value() == 5 * PRICE / 2 && ct.value() == 5 * PRICE / 2);
    ts::return_to_address(Q, cq);
    ts::return_to_address(T, ct);
    s.end();
}

#[test]
fun a_wallet_is_paired_with_someone_else_when_it_can_be() {
    let mut s = setup();
    pool(&mut s, 5);
    mint(&mut s, BOB, 4);
    mint(&mut s, ALICE, 1); // pool: four of Bob's, one of Alice's
    s.next_tx(ALICE);
    let alices = s.ids_for_sender<Particle>();
    mint(&mut s, BOB, 1);   // pool is full: Bob's new piece must go to Alice's, not his own
    s.next_tx(BOB);
    let c = s.take_shared<Collection>();
    assert!(c.paired() == 1 && c.waiting() == 4);
    assert!(c.is_paired(alices[0]));
    ts::return_shared(c);
    s.end();
}

#[test]
fun one_image_your_side_lit_then_gold_when_both_pass() {
    let mut s = alice_and_bob();
    s.next_tx(ALICE);
    let mut c = s.take_shared<Collection>();
    let r = s.take_shared<Random>();
    let mut x = s.take_from_sender<Particle>();
    let mut y = s.take_from_address<Particle>(BOB);
    pairs::open_for_testing(&mut c, &mut x, &r, s.ctx());
    c.sync(&mut y);
    let art = x.art();
    assert!(x.image_url() == url(art, b"a.png") && y.image_url() == url(art, b"b.png"));

    pairs::mark_safe_for_testing(&mut c, &mut x, ALICE);
    assert!(x.state() == 2 && !c.pair_secured(1) && c.secured() == 0);
    assert!(x.image_url() == url(art, b"ap.png"));
    assert!(x.attributes().get(&b"Pass".to_string()) == &b"Yes".to_string());
    c.sync(&mut y);
    assert!(y.image_url() == url(art, b"b.png")); // her pass does not change his picture
    pairs::mark_safe_for_testing(&mut c, &mut x, ALICE); // same half twice does not count as two
    assert!(!c.pair_secured(1));

    pairs::mark_safe_for_testing(&mut c, &mut y, BOB);
    assert!(y.state() == 3 && c.pair_secured(1) && c.secured() == 1);
    assert!(y.image_url() == url(art, b"s.png"));
    assert!(x.state() == 2); // the first half shows the final form after a sync
    c.sync(&mut x);
    assert!(x.state() == 3 && x.image_url() == url(art, b"s.png"));
    s.return_to_sender(x);
    ts::return_to_address(BOB, y);
    ts::return_shared(c);
    ts::return_shared(r);
    s.end();
}

#[test, expected_failure(abort_code = pairs::ENotOpened)]
fun no_pass_before_the_pair_is_observed() {
    let mut s = alice_and_bob();
    s.next_tx(ALICE);
    let mut c = s.take_shared<Collection>();
    let mut x = s.take_from_sender<Particle>();
    pairs::mark_safe_for_testing(&mut c, &mut x, ALICE);
    abort 0
}

#[test, expected_failure(abort_code = pairs::EBadPass)]
fun a_made_up_pass_is_refused() {
    let mut s = alice_and_bob();
    s.next_tx(ADMIN);
    let cap = s.take_from_sender<AdminCap>();
    let mut c = s.take_shared<Collection>();
    cap.set_checker(&mut c, x"d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a");
    s.return_to_sender(cap);
    let r = s.take_shared<Random>();
    s.next_tx(ALICE);
    let mut x = s.take_from_sender<Particle>();
    pairs::open_for_testing(&mut c, &mut x, &r, s.ctx());
    let mut fake = vector[];
    let mut i = 0;
    while (i < 64) { fake.push_back(7u8); i = i + 1; };
    c.show_pass(&mut x, fake, s.ctx());
    abort 0
}

#[test, expected_failure(abort_code = pairs::ENoChecker)]
fun no_pass_before_a_checker_is_set() {
    let mut s = alice_and_bob();
    s.next_tx(ALICE);
    let mut c = s.take_shared<Collection>();
    let mut x = s.take_from_sender<Particle>();
    c.show_pass(&mut x, vector[], s.ctx());
    abort 0
}

#[test, expected_failure(abort_code = pairs::EWrongPayment)]
fun wrong_payment_is_refused() {
    let mut s = setup();
    s.next_tx(ALICE);
    let mut c = s.take_shared<Collection>();
    let r = s.take_shared<Random>();
    pairs::mint_for_testing(&mut c, coin::mint_for_testing<SUI>(PRICE - 1, s.ctx()), 1, &r, s.ctx());
    abort 0
}

#[test, expected_failure(abort_code = pairs::ESaleClosed)]
fun closed_sale_is_refused() {
    let mut s = setup();
    s.next_tx(ADMIN);
    let cap = s.take_from_sender<AdminCap>();
    let mut c = s.take_shared<Collection>();
    let r = s.take_shared<Random>();
    cap.set_sale(&mut c, false);
    pairs::mint_for_testing(&mut c, coin::mint_for_testing<SUI>(PRICE, s.ctx()), 1, &r, s.ctx());
    abort 0
}

#[test, expected_failure(abort_code = pairs::ETraitsLocked)]
fun traits_cannot_change_after_lock() {
    let mut s = setup();
    s.next_tx(ADMIN);
    let cap = s.take_from_sender<AdminCap>();
    let mut c = s.take_shared<Collection>();
    cap.add_traits(&mut c, vector[0, 0, 0, 0]);
    abort 0
}

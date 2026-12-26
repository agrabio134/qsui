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
const PRICE: u64 = 10_000_000_000;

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

fun mint(s: &mut Scenario, who: address, count: u64) {
    s.next_tx(who);
    let mut c = s.take_shared<Collection>();
    let pay = coin::mint_for_testing<SUI>(PRICE * count, s.ctx());
    c.mint(pay, count, s.ctx());
    ts::return_shared(c);
}

#[test]
fun mint_gives_two_sealed_linked_halves() {
    let mut s = setup();
    mint(&mut s, ALICE, 1);
    s.next_tx(ALICE);
    let ids = s.ids_for_sender<Particle>();
    assert!(ids.length() == 2);
    let x = s.take_from_sender_by_id<Particle>(ids[0]);
    let y = s.take_from_sender_by_id<Particle>(ids[1]);
    assert!(x.twin() == object::id(&y) && y.twin() == object::id(&x));
    assert!(x.pair_of() == 1 && y.pair_of() == 1 && x.half() != y.half());
    assert!(x.state() == 0 && y.state() == 0);
    assert!(x.image_url() == b"https://x.test/art/sealed.png".to_string());
    s.return_to_sender(x);
    s.return_to_sender(y);
    s.end();
}

#[test]
fun opening_one_decides_both() {
    let mut s = setup();
    mint(&mut s, ALICE, 1);
    s.next_tx(ALICE);
    let ids = s.ids_for_sender<Particle>();
    let gift = s.take_from_sender_by_id<Particle>(ids[1]);
    transfer::public_transfer(gift, BOB);

    // Alice opens hers
    s.next_tx(ALICE);
    let mut c = s.take_shared<Collection>();
    let r = s.take_shared<Random>();
    let mut mine = s.take_from_sender<Particle>();
    pairs::open_for_testing(&mut c, &mut mine, &r, s.ctx());
    assert!(mine.state() == 1);
    assert!(c.pair_opened(1) && c.opened() == 1 && c.remaining_for_testing() == 1110);
    let art = mine.art();
    assert!(c.pair_art(1) == art);
    s.return_to_sender(mine);

    // Bob's half is already decided on chain; opening it changes nothing and deals no new art
    s.next_tx(BOB);
    let mut his = s.take_from_sender<Particle>();
    assert!(his.state() == 0);
    pairs::open_for_testing(&mut c, &mut his, &r, s.ctx());
    assert!(his.state() == 1 && his.art() == art);
    assert!(c.opened() == 1 && c.remaining_for_testing() == 1110);
    let form = *his.attributes().get(&b"Form".to_string());
    assert!(form == b"Spin Up".to_string() || form == b"Spin Down".to_string() || form == b"Black Hole".to_string() || form == b"White Hole".to_string());
    assert!(his.attributes().get(&b"State".to_string()) == &b"Observed".to_string());
    s.return_to_sender(his);
    ts::return_shared(c);
    ts::return_shared(r);
    s.end();
}

#[test]
fun every_pair_gets_a_different_artwork() {
    let mut s = setup();
    let mut n = 0;
    while (n < 300) { mint(&mut s, ALICE, 1); n = n + 1; };
    s.next_tx(ALICE);
    let mut c = s.take_shared<Collection>();
    let r = s.take_shared<Random>();
    let ids = s.ids_for_sender<Particle>();
    let mut seen = vector<u16>[];
    let mut i = 0;
    while (i < ids.length()) {
        let mut p = s.take_from_sender_by_id<Particle>(ids[i]);
        pairs::open_for_testing(&mut c, &mut p, &r, s.ctx());
        if (p.half() == 0) {
            assert!(!seen.contains(&p.art()));
            seen.push_back(p.art());
        };
        assert!(p.art() == c.pair_art(p.pair_of()));
        s.return_to_sender(p);
        i = i + 1;
    };
    assert!(seen.length() == 300 && c.opened() == 300 && c.remaining_for_testing() == 811);
    ts::return_shared(c);
    ts::return_shared(r);
    s.end();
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
fun pair_is_secured_only_when_both_halves_pass() {
    let mut s = setup();
    mint(&mut s, ALICE, 1);
    s.next_tx(ALICE);
    let mut c = s.take_shared<Collection>();
    let r = s.take_shared<Random>();
    let ids = s.ids_for_sender<Particle>();
    let mut x = s.take_from_sender_by_id<Particle>(ids[0]);
    let mut y = s.take_from_sender_by_id<Particle>(ids[1]);
    pairs::open_for_testing(&mut c, &mut x, &r, s.ctx());
    pairs::mark_safe_for_testing(&mut c, &mut x, ALICE);
    assert!(x.state() == 1 && !c.pair_secured(1) && c.secured() == 0);
    pairs::mark_safe_for_testing(&mut c, &mut x, ALICE); // same half twice does not count as two
    assert!(!c.pair_secured(1));
    pairs::mark_safe_for_testing(&mut c, &mut y, ALICE);
    assert!(y.state() == 2 && c.pair_secured(1) && c.secured() == 1);
    assert!(x.state() == 1); // the first half shows the final form after a sync
    c.sync(&mut x);
    assert!(x.state() == 2);
    s.return_to_sender(x);
    s.return_to_sender(y);
    ts::return_shared(c);
    ts::return_shared(r);
    s.end();
}

#[test, expected_failure(abort_code = pairs::EBadPass)]
fun a_made_up_pass_is_refused() {
    let mut s = setup();
    mint(&mut s, ALICE, 1);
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
    let mut s = setup();
    mint(&mut s, ALICE, 1);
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
    c.mint(coin::mint_for_testing<SUI>(PRICE - 1, s.ctx()), 1, s.ctx());
    abort 0
}

#[test, expected_failure(abort_code = pairs::ESaleClosed)]
fun closed_sale_is_refused() {
    let mut s = setup();
    s.next_tx(ADMIN);
    let cap = s.take_from_sender<AdminCap>();
    let mut c = s.take_shared<Collection>();
    cap.set_sale(&mut c, false);
    c.mint(coin::mint_for_testing<SUI>(PRICE, s.ctx()), 1, s.ctx());
    abort 0
}

#[test, expected_failure(abort_code = pairs::ESoldOut)]
fun cannot_mint_past_1111() {
    let mut s = setup();
    let mut n = 0;
    while (n < 22) { mint(&mut s, ALICE, 50); n = n + 1; };
    mint(&mut s, ALICE, 11);
    s.next_tx(ALICE);
    let c = s.take_shared<Collection>();
    assert!(c.minted() == 1111);
    ts::return_shared(c);
    mint(&mut s, ALICE, 1);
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

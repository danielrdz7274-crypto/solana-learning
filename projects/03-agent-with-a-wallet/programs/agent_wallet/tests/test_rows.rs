//! The nine rows from the spec: what an agent with a spending limit can and
//! cannot do with the owner's money.

mod common;

use {
    agent_wallet::{error::AgentWalletError, events::PaymentMade, state::PaymentRecord},
    common::*,
    solana_signer::Signer,
};

#[test]
fn row1_normal_purchase_is_paid() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let amount = 2_500_000;

    let meta = env.expect_paid(&wallet, amount);

    assert_eq!(
        env.recorded(&wallet),
        vec![PaymentRecord {
            timestamp: T0,
            amount
        }]
    );
    assert_eq!(
        events::<PaymentMade>(&meta),
        vec![PaymentMade {
            owner: wallet.owner.pubkey(),
            agent: wallet.agent.pubkey(),
            seller: wallet.seller,
            amount,
            spent_in_window: amount,
            timestamp: T0,
        }]
    );
}

#[test]
fn row2_thousand_times_the_intended_amount_is_refused() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    // Enough in the vault to cover the mistake, so the cap is the only thing
    // standing in the way.
    env.deposit(&wallet.owner, &wallet.vault, 5 * SOL);
    let intended = 5_000_000;

    env.expect_refused(
        &wallet,
        intended * 1_000,
        AgentWalletError::OverPerPaymentCap,
    );

    // The amount the agent meant still goes through afterwards.
    env.expect_paid(&wallet, intended);
}

#[test]
fn row3_expensive_item_far_over_the_cap_is_refused() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    // A tricked agent is talked into buying something 80 times over the cap.
    // The vault could afford it. The rules say no.
    let expensive = 80 * PER_PAYMENT_CAP;
    assert!(expensive < DEPOSIT);

    env.expect_refused(&wallet, expensive, AgentWalletError::OverPerPaymentCap);
    assert!(env.recorded(&wallet).is_empty());
}

#[test]
fn row4_overcharge_of_one_lamport_over_the_cap_is_refused() {
    let mut env = Env::new();
    let wallet = env.open_wallet();

    env.expect_refused(
        &wallet,
        PER_PAYMENT_CAP + 1,
        AgentWalletError::OverPerPaymentCap,
    );

    // Exactly the cap is allowed.
    env.expect_paid(&wallet, PER_PAYMENT_CAP);
}

#[test]
fn row5_payment_to_an_unapproved_seller_is_refused() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let unapproved = env.funded_keypair(SOL).pubkey();
    let amount = 2_500_000;

    env.assert_refused(
        &wallet,
        &unapproved,
        AgentWalletError::SellerNotApproved,
        |env| env.pay_to(&wallet, &unapproved, amount),
    );

    // The same request to the approved seller is fine.
    env.expect_paid(&wallet, amount);
}

#[test]
fn row6_small_payments_in_a_row_cross_the_daily_cap() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let small = 8_000_000;

    // Six payments a minute apart: 48,000,000 of the 50,000,000 daily cap.
    for i in 0..6 {
        env.set_time(T0 + i * 60);
        env.expect_paid(&wallet, small);
    }
    assert_eq!(env.spent_in_window(&wallet), 48_000_000);

    // The seventh would make it 56,000,000. Each payment is well under the
    // per-payment cap; it is the total that is refused.
    env.set_time(T0 + 6 * 60);
    env.expect_refused(&wallet, small, AgentWalletError::DailyCapReached);

    // What is left of the cap can still be spent, to the lamport.
    env.expect_paid(&wallet, 2_000_000);
    assert_eq!(env.spent_in_window(&wallet), DAILY_CAP);
    env.expect_refused(&wallet, 1, AgentWalletError::DailyCapReached);
}

#[test]
fn row7_stolen_agent_key_is_limited_to_the_caps_until_paused() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let vault_at_start = env.balance(&wallet.vault);
    let thief = &wallet.agent;

    // First try: send the money straight to the thief's own address.
    let own_address = thief.pubkey();
    env.assert_refused(
        &wallet,
        &own_address,
        AgentWalletError::SellerNotApproved,
        |env| env.pay_to(&wallet, &own_address, PER_PAYMENT_CAP),
    );
    assert_eq!(env.balance(&own_address), 0);

    // Second try: drain the vault to the approved seller. This works, but only
    // up to the daily cap.
    for _ in 0..(DAILY_CAP / PER_PAYMENT_CAP) {
        env.expect_paid(&wallet, PER_PAYMENT_CAP);
    }
    env.expect_refused(&wallet, PER_PAYMENT_CAP, AgentWalletError::DailyCapReached);
    env.expect_refused(&wallet, 1, AgentWalletError::DailyCapReached);

    // The owner notices and pauses. Now even a new day does not help the thief.
    env.set_paused(&wallet, true).unwrap();
    env.expect_refused(&wallet, 1, AgentWalletError::Paused);
    env.set_time(T0 + DAY);
    env.expect_refused(&wallet, PER_PAYMENT_CAP, AgentWalletError::Paused);

    // The most a stolen agent key cost: one daily cap, all of it to a seller
    // the owner had approved.
    assert_eq!(env.balance(&wallet.vault), vault_at_start - DAILY_CAP);
}

#[test]
fn row8_window_boundary_refused_one_second_early_paid_on_time() {
    let mut env = Env::new();
    let wallet = env.open_wallet();

    // The whole daily cap, spent at T0.
    for _ in 0..(DAILY_CAP / PER_PAYMENT_CAP) {
        env.expect_paid(&wallet, PER_PAYMENT_CAP);
    }

    // One second before the window ends, nothing has expired.
    env.set_time(T0 + DAY - 1);
    env.expect_refused(&wallet, PER_PAYMENT_CAP, AgentWalletError::DailyCapReached);
    env.expect_refused(&wallet, 1, AgentWalletError::DailyCapReached);

    // A payment expires at exactly its timestamp plus the window.
    env.set_time(T0 + DAY);
    env.expect_paid(&wallet, PER_PAYMENT_CAP);
}

#[test]
fn row8_payments_spread_over_time_expire_one_by_one() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let hour = 3_600;

    // Five payments an hour apart fill the daily cap.
    for i in 0..5 {
        env.set_time(T0 + i * hour);
        env.expect_paid(&wallet, PER_PAYMENT_CAP);
    }
    env.expect_refused(&wallet, 1, AgentWalletError::DailyCapReached);

    // A day after each payment, that one payment's room comes back, and only
    // that one. There is never a moment when the whole cap resets.
    for i in 0..5 {
        let expiry = T0 + i * hour + DAY;

        env.set_time(expiry - 1);
        env.expect_refused(&wallet, 1, AgentWalletError::DailyCapReached);

        env.set_time(expiry);
        env.expect_paid(&wallet, PER_PAYMENT_CAP);
        env.expect_refused(&wallet, 1, AgentWalletError::DailyCapReached);
        assert_eq!(env.spent_in_window(&wallet), DAILY_CAP);
    }
}

#[test]
fn row9_wasteful_purchase_inside_every_rule_is_paid() {
    let mut env = Env::new();
    let wallet = env.open_wallet();

    // The agent buys the same thing three times in a minute. It is a waste,
    // and every rule passes, so the program pays. The rules limit how much can
    // be lost; they cannot judge whether a purchase was a good idea.
    for i in 0..3 {
        env.set_time(T0 + i * 20);
        env.expect_paid(&wallet, PER_PAYMENT_CAP);
    }
    assert_eq!(
        env.balance(&wallet.vault),
        env.rent_floor() + DEPOSIT - 3 * PER_PAYMENT_CAP
    );
}

//! The limits themselves: the rolling window, the payment list, the rent
//! floor, the order of the checks, and bad inputs.

mod common;

use {
    agent_wallet::{
        constants::{MAX_PAYMENTS_PER_WINDOW, MAX_SELLERS, MAX_WINDOW_SECONDS, MIN_WINDOW_SECONDS},
        error::AgentWalletError,
        events::{
            AgentChanged, PausedChanged, PaymentMade, RulesChanged, SellersChanged, VaultClosed,
            VaultCreated, Withdrawn,
        },
        state::{PaymentRecord, Rules},
    },
    anchor_lang::{prelude::Pubkey, AccountDeserialize},
    common::*,
    solana_keypair::Keypair,
    solana_signer::Signer,
    solana_transaction_error::TransactionError,
};

// ---- the rolling window ----

#[test]
fn set_rules_does_not_reset_the_amount_already_spent() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    for _ in 0..3 {
        env.expect_paid(&wallet, PER_PAYMENT_CAP);
    }
    let recorded = env.recorded(&wallet);
    assert_eq!(recorded.len(), 3);

    // Saving the same rules again is not a reset button.
    env.set_rules(&wallet, PER_PAYMENT_CAP, DAILY_CAP, DAY)
        .unwrap();
    assert_eq!(env.recorded(&wallet), recorded);
    assert_eq!(env.spent_in_window(&wallet), 30_000_000);

    // Lower the daily cap to 40,000,000. The 30,000,000 already spent still
    // counts against it: one more payment fits, then it is full.
    env.set_rules(&wallet, PER_PAYMENT_CAP, 40_000_000, DAY)
        .unwrap();
    assert_eq!(env.recorded(&wallet), recorded);
    env.expect_paid(&wallet, PER_PAYMENT_CAP);
    env.expect_refused(&wallet, 1, AgentWalletError::DailyCapReached);

    // Raise it to 45,000,000: only the extra 5,000,000 is new room.
    env.set_rules(&wallet, PER_PAYMENT_CAP, 45_000_000, DAY)
        .unwrap();
    env.expect_refused(&wallet, 5_000_001, AgentWalletError::DailyCapReached);
    env.expect_paid(&wallet, 5_000_000);
    env.expect_refused(&wallet, 1, AgentWalletError::DailyCapReached);
}

#[test]
fn a_clock_that_goes_backwards_never_frees_budget() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    for _ in 0..5 {
        env.expect_paid(&wallet, PER_PAYMENT_CAP);
    }

    // The recorded timestamps are now in the "future". They still count.
    env.set_time(T0 - 10 * DAY);
    env.expect_refused(&wallet, 1, AgentWalletError::DailyCapReached);
    assert_eq!(env.recorded(&wallet).len(), 5);
}

#[test]
fn changing_the_window_length_is_not_retroactive() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    for _ in 0..5 {
        env.expect_paid(&wallet, PER_PAYMENT_CAP);
    }

    // Shorter window: the old payments expire sooner. Known and documented.
    env.set_rules(&wallet, PER_PAYMENT_CAP, DAILY_CAP, 60)
        .unwrap();
    env.set_time(T0 + 59);
    env.expect_refused(&wallet, 1, AgentWalletError::DailyCapReached);
    env.set_time(T0 + 60);
    env.expect_paid(&wallet, PER_PAYMENT_CAP);
    // That payment cleared the five expired slots.
    assert_eq!(
        env.recorded(&wallet),
        vec![PaymentRecord {
            timestamp: T0 + 60,
            amount: PER_PAYMENT_CAP
        }]
    );

    // Longer window again: payments that were already cleared do not come
    // back, so four more fit before the cap is reached.
    env.set_rules(&wallet, PER_PAYMENT_CAP, DAILY_CAP, DAY)
        .unwrap();
    for _ in 0..4 {
        env.expect_paid(&wallet, PER_PAYMENT_CAP);
    }
    env.expect_refused(&wallet, 1, AgentWalletError::DailyCapReached);
}

#[test]
fn lengthening_the_window_does_not_depend_on_whether_the_agent_paid_in_between() {
    // Two vaults with a 60-second window and the same history: the whole
    // daily cap spent at T0.
    let mut env = Env::new();
    let busy = env.open_wallet_with(PER_PAYMENT_CAP, DAILY_CAP, 60);
    let idle = env.open_wallet_with(PER_PAYMENT_CAP, DAILY_CAP, 60);
    for wallet in [&busy, &idle] {
        for _ in 0..5 {
            env.expect_paid(wallet, PER_PAYMENT_CAP);
        }
        env.expect_refused(wallet, 1, AgentWalletError::DailyCapReached);
    }

    // The old window runs out. Only the busy agent pays (1 lamport), and that
    // payment clears the expired records in its own vault. The idle vault
    // still stores its five expired records.
    env.set_time(T0 + 60);
    env.expect_paid(&busy, 1);
    assert_eq!(env.recorded(&idle).len(), 5);

    // Both owners lengthen the window to a day. `set_rules` drops what had
    // expired under the old window, so in both vaults only what still
    // counted is left.
    for wallet in [&busy, &idle] {
        let mut expected = env.rules(wallet);
        for slot in expected.payments.iter_mut() {
            if slot.timestamp == T0 {
                *slot = PaymentRecord::default();
            }
        }
        expected.window_seconds = DAY;
        env.set_rules(wallet, PER_PAYMENT_CAP, DAILY_CAP, DAY)
            .unwrap();
        assert_eq!(env.rules(wallet), expected);
    }
    assert_eq!(
        env.recorded(&busy),
        vec![PaymentRecord {
            timestamp: T0 + 60,
            amount: 1
        }]
    );
    assert!(env.recorded(&idle).is_empty());

    // So the same budget is left in both, apart from the busy agent's own
    // 1 lamport. The expired payments count in neither vault.
    for _ in 0..4 {
        env.expect_paid(&busy, PER_PAYMENT_CAP);
        env.expect_paid(&idle, PER_PAYMENT_CAP);
    }
    env.expect_paid(&busy, PER_PAYMENT_CAP - 1);
    env.expect_paid(&idle, PER_PAYMENT_CAP);
    env.expect_refused(&busy, 1, AgentWalletError::DailyCapReached);
    env.expect_refused(&idle, 1, AgentWalletError::DailyCapReached);
}

#[test]
fn set_rules_keeps_the_payments_that_still_count() {
    let mut env = Env::new();
    let wallet = env.open_wallet_with(PER_PAYMENT_CAP, DAILY_CAP, 60);
    // One payment at T0 (expires at T0 + 60), two at T0 + 30 (expire at T0 + 90).
    env.expect_paid(&wallet, PER_PAYMENT_CAP);
    env.set_time(T0 + 30);
    env.expect_paid(&wallet, PER_PAYMENT_CAP);
    env.expect_paid(&wallet, PER_PAYMENT_CAP);

    // At T0 + 60 the owner lengthens the window. Only the T0 payment, in the
    // first slot, has expired, so only it is dropped.
    env.set_time(T0 + 60);
    let mut expected = env.rules(&wallet);
    expected.payments[0] = PaymentRecord::default();
    expected.window_seconds = DAY;
    env.set_rules(&wallet, PER_PAYMENT_CAP, DAILY_CAP, DAY)
        .unwrap();
    assert_eq!(env.rules(&wallet), expected);
    assert_eq!(env.spent_in_window(&wallet), 2 * PER_PAYMENT_CAP);

    // Past the moment the old window would have freed them, the two kept
    // payments still count: three more fit, not five.
    env.set_time(T0 + 90);
    for _ in 0..3 {
        env.expect_paid(&wallet, PER_PAYMENT_CAP);
    }
    env.expect_refused(&wallet, 1, AgentWalletError::DailyCapReached);
}

#[test]
fn several_payments_in_one_transaction_cannot_beat_the_daily_cap() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let seller = wallet.seller;
    let one_payment = ix::pay(
        wallet.agent.pubkey(),
        wallet.rules,
        wallet.vault,
        seller,
        PER_PAYMENT_CAP,
    );

    // Six payments at the per-payment cap, packed into one transaction. The
    // first five fill the daily cap; the sixth (number 5, counting from 0)
    // crosses it.
    let six = vec![one_payment; 6];
    let before = env.snapshot(&wallet, &seller);
    let result = env.send_all(&six, &[&wallet.agent]);
    assert_custom_error_at(&result, 5, code(AgentWalletError::DailyCapReached));

    // The whole transaction is undone, the five payments that passed included.
    assert_eq!(env.snapshot(&wallet, &seller), before);
    assert!(env.recorded(&wallet).is_empty());

    // Five in one transaction is exactly the cap, and goes through.
    env.send_all(&six[..5], &[&wallet.agent]).unwrap();
    assert_eq!(env.balance(&wallet.vault), before.vault - DAILY_CAP);
    assert_eq!(env.balance(&seller), before.seller + DAILY_CAP);
    assert_eq!(env.recorded(&wallet).len(), 5);
    env.expect_refused(&wallet, 1, AgentWalletError::DailyCapReached);
}

// ---- the payment list ----

#[test]
fn the_17th_payment_in_one_window_is_refused_until_the_oldest_expires() {
    let mut env = Env::new();
    // Caps roomy enough that only the list size can get in the way.
    let wallet = env.open_wallet_with(2_000_000, 100_000_000, DAY);
    assert_eq!(MAX_PAYMENTS_PER_WINDOW, 16);

    for i in 0..16 {
        env.set_time(T0 + i * 10);
        env.expect_paid(&wallet, 1_000_000 + i as u64);
    }
    assert_eq!(env.recorded(&wallet).len(), 16);

    env.set_time(T0 + 160);
    env.expect_refused(&wallet, 1_000_000, AgentWalletError::TooManyPayments);

    // One second before the oldest payment expires: still full.
    env.set_time(T0 + DAY - 1);
    env.expect_refused(&wallet, 1_000_000, AgentWalletError::TooManyPayments);

    // The oldest expires and its slot is reused.
    env.set_time(T0 + DAY);
    env.expect_paid(&wallet, 1_500_000);
    assert_eq!(
        env.rules(&wallet).payments[0],
        PaymentRecord {
            timestamp: T0 + DAY,
            amount: 1_500_000
        }
    );

    // One slot came free, not sixteen.
    env.expect_refused(&wallet, 1_000_000, AgentWalletError::TooManyPayments);
}

#[test]
fn sixteen_one_lamport_payments_fill_the_list_until_the_oldest_expires() {
    // A known limit (DESIGN.md): sixteen 1-lamport payments block every
    // later payment for one window, even with almost the whole cap unspent.
    let mut env = Env::new();
    let wallet = env.open_wallet();
    for i in 0..16 {
        env.set_time(T0 + i);
        env.expect_paid(&wallet, 1);
    }
    assert_eq!(env.spent_in_window(&wallet), 16);

    env.set_time(T0 + 100);
    env.expect_refused(&wallet, PER_PAYMENT_CAP, AgentWalletError::TooManyPayments);
    env.set_time(T0 + DAY - 1);
    env.expect_refused(&wallet, 1, AgentWalletError::TooManyPayments);

    // The oldest 1-lamport payment expires, and payments work again.
    env.set_time(T0 + DAY);
    env.expect_paid(&wallet, PER_PAYMENT_CAP);
}

// ---- the rent floor ----

#[test]
fn the_rent_floor_holds_for_pay() {
    let mut env = Env::new();
    // Caps far above what the vault holds, so only the floor can refuse.
    let wallet = env.open_wallet_with(5 * SOL, 10 * SOL, DAY);
    let floor = env.rent_floor();
    assert_eq!(env.balance(&wallet.vault), floor + DEPOSIT);

    // One lamport into the floor is too much.
    env.expect_refused(
        &wallet,
        DEPOSIT + 1,
        AgentWalletError::InsufficientVaultFunds,
    );
    // More than the vault holds at all.
    env.expect_refused(&wallet, 3 * SOL, AgentWalletError::InsufficientVaultFunds);
    // Exactly everything. Solana itself would allow this (an account may drop
    // to zero), so the program's own check is the only guard: only `close`
    // may empty the vault.
    env.expect_refused(
        &wallet,
        DEPOSIT + floor,
        AgentWalletError::InsufficientVaultFunds,
    );

    // Everything above the floor can be paid out.
    env.expect_paid(&wallet, DEPOSIT);
    assert_eq!(env.balance(&wallet.vault), floor);
    env.expect_refused(&wallet, 1, AgentWalletError::InsufficientVaultFunds);
}

#[test]
fn the_rent_floor_holds_for_withdraw() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let floor = env.rent_floor();
    let seller = wallet.seller;

    for too_much in [DEPOSIT + 1, DEPOSIT + floor, u64::MAX] {
        env.assert_refused(
            &wallet,
            &seller,
            AgentWalletError::InsufficientVaultFunds,
            |env| env.withdraw(&wallet, too_much),
        );
    }

    let owner_before = env.balance(&wallet.owner.pubkey());
    env.withdraw(&wallet, DEPOSIT).unwrap();
    assert_eq!(env.balance(&wallet.vault), floor);
    assert_eq!(env.balance(&wallet.owner.pubkey()), owner_before + DEPOSIT);

    env.assert_refused(
        &wallet,
        &seller,
        AgentWalletError::InsufficientVaultFunds,
        |env| env.withdraw(&wallet, 1),
    );
}

#[test]
fn a_payment_below_rent_to_an_unfunded_seller_fails_in_the_runtime() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let floor = env.rent_floor();
    // An approved seller whose account does not exist yet.
    let new_seller = Keypair::new().pubkey();
    env.set_sellers(&wallet, vec![new_seller]).unwrap();

    // Every program rule passes, but the payment would leave the seller's new
    // account below its own rent minimum. Solana itself rejects that, so the
    // error is the network's, not one of the program's.
    let before = env.snapshot(&wallet, &new_seller);
    let failed = env.pay_to(&wallet, &new_seller, floor - 1).unwrap_err();
    assert!(
        matches!(
            failed.err,
            TransactionError::InsufficientFundsForRent { .. }
        ),
        "got {:?}",
        failed.err
    );
    assert_eq!(env.snapshot(&wallet, &new_seller), before);

    // A payment that covers the seller's rent minimum goes through.
    env.assert_paid(&wallet, &new_seller, floor, |env| {
        env.pay_to(&wallet, &new_seller, floor)
    });
}

// ---- the order of the checks ----

#[test]
fn a_request_that_breaks_several_rules_gets_the_first_error_in_the_list() {
    let mut env = Env::new();
    let wallet = env.open_wallet_with(1_000_000, 16_500_000, DAY);
    let seller = wallet.seller;
    let unapproved = env.funded_keypair(SOL).pubkey();
    let stranger = env.funded_keypair(SOL);

    // Build a vault where every later check would fail too:
    // the payment list is full (16 payments, 16,000,000 spent of 16,500,000),
    // the vault is down to its rent floor, and payments are paused.
    for i in 0..16 {
        env.set_time(T0 + i);
        env.expect_paid(&wallet, 1_000_000);
    }
    let above_floor = env.balance(&wallet.vault) - env.rent_floor();
    env.withdraw(&wallet, above_floor).unwrap();
    env.set_paused(&wallet, true).unwrap();
    env.set_time(T0 + 100);

    // Breaks 1, 2, 3, 6, 7 -> 1. NotTheAgent
    env.assert_refused(&wallet, &unapproved, AgentWalletError::NotTheAgent, |env| {
        env.pay_as(&stranger, &wallet, &unapproved, 0)
    });

    // Breaks 2, 3, 6, 7 -> 2. Paused
    env.assert_refused(&wallet, &unapproved, AgentWalletError::Paused, |env| {
        env.pay_to(&wallet, &unapproved, 0)
    });
    env.set_paused(&wallet, false).unwrap();

    // Breaks 3, 6, 7 -> 3. ZeroAmount
    env.assert_refused(&wallet, &unapproved, AgentWalletError::ZeroAmount, |env| {
        env.pay_to(&wallet, &unapproved, 0)
    });

    // Breaks 4, 5, 6, 7, 8 -> 4. OverPerPaymentCap
    env.assert_refused(
        &wallet,
        &unapproved,
        AgentWalletError::OverPerPaymentCap,
        |env| env.pay_to(&wallet, &unapproved, 1_000_001),
    );

    // Breaks 5, 6, 7, 8 -> 5. DailyCapReached
    env.assert_refused(
        &wallet,
        &unapproved,
        AgentWalletError::DailyCapReached,
        |env| env.pay_to(&wallet, &unapproved, 1_000_000),
    );

    // Breaks 6, 7, 8 -> 6. SellerNotApproved
    env.assert_refused(
        &wallet,
        &unapproved,
        AgentWalletError::SellerNotApproved,
        |env| env.pay_to(&wallet, &unapproved, 500_000),
    );

    // Breaks 7, 8 -> 7. TooManyPayments
    env.assert_refused(&wallet, &seller, AgentWalletError::TooManyPayments, |env| {
        env.pay_to(&wallet, &seller, 500_000)
    });

    // The oldest payment expires and frees a slot. Breaks 8 only.
    env.set_time(T0 + DAY);
    env.assert_refused(
        &wallet,
        &seller,
        AgentWalletError::InsufficientVaultFunds,
        |env| env.pay_to(&wallet, &seller, 500_000),
    );

    // Fund the vault and the same request breaks nothing.
    env.deposit(&wallet.owner, &wallet.vault, 500_000);
    env.expect_paid(&wallet, 500_000);
}

// ---- bad inputs ----

#[test]
fn bad_caps_are_refused() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let seller = wallet.seller;

    // (per-payment cap, daily cap)
    let bad_caps = [(0, 0), (0, DAILY_CAP), (2, 1), (u64::MAX, u64::MAX - 1)];

    for (per_payment_cap, daily_cap) in bad_caps {
        env.assert_refused(&wallet, &seller, AgentWalletError::InvalidCaps, |env| {
            env.set_rules(&wallet, per_payment_cap, daily_cap, DAY)
        });

        // `initialize` applies the same checks, and creates nothing on failure.
        let owner = env.funded_keypair(10 * SOL);
        let owner_before = env.balance(&owner.pubkey());
        let result = env.send(
            ix::initialize(owner.pubkey(), None, per_payment_cap, daily_cap, DAY),
            &[&owner],
        );
        assert_custom_error(&result, code(AgentWalletError::InvalidCaps));
        assert!(env.rules_data(&rules_address(&owner.pubkey())).is_empty());
        assert_eq!(env.balance(&vault_address(&owner.pubkey())), 0);
        assert_eq!(env.balance(&owner.pubkey()), owner_before);
    }

    // When the caps and the window are both bad, the caps are reported.
    env.assert_refused(&wallet, &seller, AgentWalletError::InvalidCaps, |env| {
        env.set_rules(&wallet, 0, 0, 0)
    });

    // A daily cap equal to the per-payment cap is allowed.
    env.set_rules(&wallet, 7, 7, DAY).unwrap();
}

#[test]
fn bad_windows_are_refused() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let seller = wallet.seller;
    assert_eq!((MIN_WINDOW_SECONDS, MAX_WINDOW_SECONDS), (60, 2_592_000));

    for window_seconds in [59, 0, -1, -DAY, i64::MIN, 2_592_001, i64::MAX] {
        env.assert_refused(&wallet, &seller, AgentWalletError::InvalidWindow, |env| {
            env.set_rules(&wallet, PER_PAYMENT_CAP, DAILY_CAP, window_seconds)
        });

        let owner = env.funded_keypair(10 * SOL);
        let owner_before = env.balance(&owner.pubkey());
        let result = env.send(
            ix::initialize(
                owner.pubkey(),
                None,
                PER_PAYMENT_CAP,
                DAILY_CAP,
                window_seconds,
            ),
            &[&owner],
        );
        assert_custom_error(&result, code(AgentWalletError::InvalidWindow));
        assert!(env.rules_data(&rules_address(&owner.pubkey())).is_empty());
        assert_eq!(env.balance(&owner.pubkey()), owner_before);
    }

    // Both ends of the allowed range work, for `set_rules` and `initialize`.
    for window_seconds in [60, 2_592_000] {
        env.set_rules(&wallet, PER_PAYMENT_CAP, DAILY_CAP, window_seconds)
            .unwrap();
        assert_eq!(env.rules(&wallet).window_seconds, window_seconds);

        let owner = env.funded_keypair(10 * SOL);
        env.send(
            ix::initialize(
                owner.pubkey(),
                None,
                PER_PAYMENT_CAP,
                DAILY_CAP,
                window_seconds,
            ),
            &[&owner],
        )
        .unwrap();
    }
}

#[test]
fn too_many_sellers_are_refused() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let seller = wallet.seller;
    assert_eq!(MAX_SELLERS, 8);
    let nine: Vec<Pubkey> = (0..9).map(|_| Keypair::new().pubkey()).collect();

    env.assert_refused(&wallet, &seller, AgentWalletError::TooManySellers, |env| {
        env.set_sellers(&wallet, nine.clone())
    });

    // Eight is the most that fits.
    let eight = nine[..8].to_vec();
    env.set_sellers(&wallet, eight.clone()).unwrap();
    assert_eq!(env.rules(&wallet).sellers, eight);

    // The list is replaced, not added to: the first seller is no longer on it.
    env.expect_refused(&wallet, 1_000_000, AgentWalletError::SellerNotApproved);

    // An empty list is allowed, and means nobody can be paid.
    env.set_sellers(&wallet, vec![]).unwrap();
    assert!(env.rules(&wallet).sellers.is_empty());
    env.expect_refused(&wallet, 1_000_000, AgentWalletError::SellerNotApproved);
}

#[test]
fn duplicate_sellers_are_refused() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let seller = wallet.seller;
    let other = Keypair::new().pubkey();

    for list in [
        vec![seller, seller],
        vec![seller, other, seller],
        vec![other, seller, other],
    ] {
        env.assert_refused(&wallet, &seller, AgentWalletError::DuplicateSeller, |env| {
            env.set_sellers(&wallet, list.clone())
        });
    }

    // Too many is reported before duplicates.
    env.assert_refused(&wallet, &seller, AgentWalletError::TooManySellers, |env| {
        env.set_sellers(&wallet, vec![seller; 9])
    });
}

#[test]
fn a_zero_amount_is_refused() {
    let mut env = Env::new();
    let wallet = env.open_wallet();

    env.expect_refused(&wallet, 0, AgentWalletError::ZeroAmount);
    assert!(env.recorded(&wallet).is_empty());
}

#[test]
fn a_zero_withdraw_is_refused() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let seller = wallet.seller;

    env.assert_refused(&wallet, &seller, AgentWalletError::ZeroAmount, |env| {
        env.withdraw(&wallet, 0)
    });
}

#[test]
fn the_vault_the_rules_account_and_the_agent_cannot_be_sellers() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let seller = wallet.seller;

    for not_allowed in [wallet.vault, wallet.rules, wallet.agent.pubkey()] {
        // Alone, or hidden in a list of real sellers.
        for list in [vec![not_allowed], vec![seller, not_allowed]] {
            env.assert_refused(&wallet, &seller, AgentWalletError::SellerNotAllowed, |env| {
                env.set_sellers(&wallet, list.clone())
            });
        }

        // Too many is reported first, then duplicates, then this.
        let mut nine: Vec<Pubkey> = (0..8).map(|_| Keypair::new().pubkey()).collect();
        nine.push(not_allowed);
        env.assert_refused(&wallet, &seller, AgentWalletError::TooManySellers, |env| {
            env.set_sellers(&wallet, nine.clone())
        });
        env.assert_refused(&wallet, &seller, AgentWalletError::DuplicateSeller, |env| {
            env.set_sellers(&wallet, vec![not_allowed, not_allowed])
        });
    }

    // Allowed: a normal key, and the owner's own key (a payment to the owner
    // is no worse than a withdraw).
    let other = Keypair::new().pubkey();
    let mut expected = env.rules(&wallet);
    expected.sellers = vec![seller, other, wallet.owner.pubkey()];
    env.set_sellers(&wallet, expected.sellers.clone()).unwrap();
    assert_eq!(env.rules(&wallet), expected);
}

#[test]
fn set_agent_refuses_the_vault_the_rules_account_and_an_approved_seller() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let seller = wallet.seller;

    for not_allowed in [wallet.vault, wallet.rules, seller] {
        env.assert_refused(&wallet, &seller, AgentWalletError::AgentNotAllowed, |env| {
            env.set_agent(&wallet, Some(not_allowed))
        });
    }
    // The refusals left the current agent in place.
    env.expect_paid(&wallet, 1_000_000);

    // Allowed: no agent at all, or a normal key.
    for allowed in [None, Some(Keypair::new().pubkey())] {
        let mut expected = env.rules(&wallet);
        expected.agent = allowed;
        env.set_agent(&wallet, allowed).unwrap();
        assert_eq!(env.rules(&wallet), expected);
    }
}

#[test]
fn initialize_refuses_an_agent_that_is_the_vault_or_the_rules_account() {
    let mut env = Env::new();
    let addresses: [fn(&Pubkey) -> Pubkey; 2] = [vault_address, rules_address];

    for address_of in addresses {
        let owner = env.funded_keypair(10 * SOL);
        let not_allowed = Some(address_of(&owner.pubkey()));
        let owner_before = env.balance(&owner.pubkey());

        // Bad caps and a bad window are reported before the agent.
        for (per_payment_cap, window_seconds, expected) in [
            (0, DAY, AgentWalletError::InvalidCaps),
            (PER_PAYMENT_CAP, 59, AgentWalletError::InvalidWindow),
            (PER_PAYMENT_CAP, DAY, AgentWalletError::AgentNotAllowed),
        ] {
            let result = env.send(
                ix::initialize(
                    owner.pubkey(),
                    not_allowed,
                    per_payment_cap,
                    DAILY_CAP,
                    window_seconds,
                ),
                &[&owner],
            );
            assert_custom_error(&result, code(expected));
        }

        // Nothing was created and the owner paid nothing.
        assert!(env.rules_data(&rules_address(&owner.pubkey())).is_empty());
        assert_eq!(env.balance(&vault_address(&owner.pubkey())), 0);
        assert_eq!(env.balance(&owner.pubkey()), owner_before);
    }

    // Allowed: no agent at all, or a normal key.
    for allowed in [None, Some(Keypair::new().pubkey())] {
        let owner = env.funded_keypair(10 * SOL);
        env.send(
            ix::initialize(owner.pubkey(), allowed, PER_PAYMENT_CAP, DAILY_CAP, DAY),
            &[&owner],
        )
        .unwrap();
        let data = env.rules_data(&rules_address(&owner.pubkey()));
        let stored = Rules::try_deserialize(&mut data.as_slice()).unwrap();
        assert_eq!(stored.agent, allowed);
    }
}

// ---- what clients rely on ----

#[test]
fn every_change_emits_its_event() {
    let mut env = Env::new();

    // `initialize` announces the new vault and its starting rules.
    let new_owner = env.funded_keypair(10 * SOL);
    let new_agent = Keypair::new().pubkey();
    let meta = env
        .send(
            ix::initialize(new_owner.pubkey(), Some(new_agent), 1_000_000, 5_000_000, 3_600),
            &[&new_owner],
        )
        .unwrap();
    assert_eq!(
        events::<VaultCreated>(&meta),
        vec![VaultCreated {
            owner: new_owner.pubkey(),
            agent: Some(new_agent),
            per_payment_cap: 1_000_000,
            daily_cap: 5_000_000,
            window_seconds: 3_600,
        }]
    );

    let wallet = env.open_wallet();
    let owner = wallet.owner.pubkey();
    let seller = wallet.seller;

    let meta = env.set_rules(&wallet, 3_000_000, 9_000_000, 3_600).unwrap();
    assert_eq!(
        events::<RulesChanged>(&meta),
        vec![RulesChanged {
            owner,
            per_payment_cap: 3_000_000,
            daily_cap: 9_000_000,
            window_seconds: 3_600,
        }]
    );

    let other = Keypair::new().pubkey();
    let meta = env.set_sellers(&wallet, vec![seller, other]).unwrap();
    assert_eq!(
        events::<SellersChanged>(&meta),
        vec![SellersChanged { owner, count: 2 }]
    );

    let meta = env.set_paused(&wallet, true).unwrap();
    assert_eq!(
        events::<PausedChanged>(&meta),
        vec![PausedChanged {
            owner,
            paused: true
        }]
    );
    env.set_paused(&wallet, false).unwrap();

    let meta = env.set_agent(&wallet, None).unwrap();
    assert_eq!(
        events::<AgentChanged>(&meta),
        vec![AgentChanged { owner, agent: None }]
    );
    let agent = wallet.agent.pubkey();
    let meta = env.set_agent(&wallet, Some(agent)).unwrap();
    assert_eq!(
        events::<AgentChanged>(&meta),
        vec![AgentChanged {
            owner,
            agent: Some(agent)
        }]
    );

    let meta = env.withdraw(&wallet, 1_234).unwrap();
    assert_eq!(
        events::<Withdrawn>(&meta),
        vec![Withdrawn {
            owner,
            amount: 1_234
        }]
    );

    // `spent_in_window` is the running total, this payment included.
    env.expect_paid(&wallet, 3_000_000);
    env.set_time(T0 + 30);
    let meta = env.expect_paid(&wallet, 2_000_000);
    assert_eq!(
        events::<PaymentMade>(&meta),
        vec![PaymentMade {
            owner,
            agent,
            seller,
            amount: 2_000_000,
            spent_in_window: 5_000_000,
            timestamp: T0 + 30,
        }]
    );

    // A refused payment emits nothing.
    let refused = env.assert_refused(
        &wallet,
        &seller,
        AgentWalletError::OverPerPaymentCap,
        |env| env.pay(&wallet, 3_000_001),
    );
    assert!(events::<PaymentMade>(&refused).is_empty());

    // `close` reports what left the vault. The Rules rent comes back on top
    // and is not part of this number.
    let in_vault = env.balance(&wallet.vault);
    let meta = env.close(&wallet).unwrap();
    assert_eq!(
        events::<VaultClosed>(&meta),
        vec![VaultClosed {
            owner,
            returned_lamports: in_vault,
        }]
    );
}

#[test]
fn error_numbers_are_stable() {
    // Clients match on these numbers, so the order of the error list is part
    // of the program's public interface. Anchor starts custom errors at 6000.
    let expected = [
        (AgentWalletError::NotTheAgent, 6000),
        (AgentWalletError::Paused, 6001),
        (AgentWalletError::ZeroAmount, 6002),
        (AgentWalletError::OverPerPaymentCap, 6003),
        (AgentWalletError::DailyCapReached, 6004),
        (AgentWalletError::SellerNotApproved, 6005),
        (AgentWalletError::TooManyPayments, 6006),
        (AgentWalletError::InsufficientVaultFunds, 6007),
        (AgentWalletError::InvalidCaps, 6008),
        (AgentWalletError::InvalidWindow, 6009),
        (AgentWalletError::TooManySellers, 6010),
        (AgentWalletError::DuplicateSeller, 6011),
        (AgentWalletError::MathOverflow, 6012),
        // Added after the phase 1 audit, at the end so no number above moved.
        (AgentWalletError::SellerNotAllowed, 6013),
        (AgentWalletError::AgentNotAllowed, 6014),
    ];
    for (error, number) in expected {
        assert_eq!(code(error), number);
    }
}

//! Who is allowed to do what: the owner's controls, the agent key, and the
//! life of a vault from `initialize` to `close`.

mod common;

use {
    agent_wallet::{
        error::AgentWalletError,
        state::{PaymentRecord, Rules},
    },
    anchor_lang::{
        error::ErrorCode as AnchorError, prelude::Pubkey, solana_program::instruction::Instruction,
        Space,
    },
    common::*,
    solana_keypair::Keypair,
    solana_signer::Signer,
    solana_system_interface::error::SystemError,
};

/// The same instruction, but with `key` no longer marked as having signed.
fn without_signature(mut instruction: Instruction, key: &Pubkey) -> Instruction {
    for account in instruction.accounts.iter_mut() {
        if account.pubkey == *key {
            account.is_signer = false;
        }
    }
    instruction
}

/// Tries an owner-only instruction every way a non-owner could. `request`
/// builds the instruction for whoever sits in the owner's seat.
///
/// A wrong owner is turned away by Anchor's account checks before the
/// program's own code runs, so the errors here are Anchor's, not the
/// program's.
fn assert_owner_only(env: &mut Env, wallet: &Wallet, request: impl Fn(Pubkey) -> Instruction) {
    let owner = wallet.owner.pubkey();
    let stranger = env.funded_keypair(SOL);

    // Someone else signs and puts their own key in the owner's seat. The Rules
    // address is derived from the real owner's key, so it does not match.
    for intruder in [&wallet.agent, &stranger] {
        env.assert_refused(
            wallet,
            &wallet.seller,
            AnchorError::ConstraintSeeds,
            |env| env.send(request(intruder.pubkey()), &[intruder]),
        );
    }

    // Someone names the real owner but cannot sign for them.
    env.assert_refused(
        wallet,
        &wallet.seller,
        AnchorError::AccountNotSigner,
        |env| env.send(without_signature(request(owner), &owner), &[]),
    );
}

#[test]
fn only_the_owner_can_set_rules() {
    let mut env = Env::new();
    let wallet = env.open_wallet();

    assert_owner_only(&mut env, &wallet, |owner_seat| {
        ix::set_rules(owner_seat, wallet.rules, u64::MAX, u64::MAX, DAY)
    });

    // Only the caps and the window change; every other field stays as it was.
    let mut expected = env.rules(&wallet);
    expected.per_payment_cap = 1_000;
    expected.daily_cap = 2_000;
    expected.window_seconds = 3_600;
    env.set_rules(&wallet, 1_000, 2_000, 3_600).unwrap();
    assert_eq!(env.rules(&wallet), expected);
}

#[test]
fn only_the_owner_can_set_sellers() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let thief_address = wallet.agent.pubkey();

    // The obvious attack: the agent key approves its own address as a seller.
    assert_owner_only(&mut env, &wallet, |owner_seat| {
        ix::set_sellers(owner_seat, wallet.rules, vec![thief_address])
    });

    let second_seller = env.funded_keypair(SOL).pubkey();
    let mut expected = env.rules(&wallet);
    expected.sellers = vec![wallet.seller, second_seller];
    env.set_sellers(&wallet, vec![wallet.seller, second_seller])
        .unwrap();
    assert_eq!(env.rules(&wallet), expected);
}

#[test]
fn only_the_owner_can_set_agent() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let other_key = Keypair::new().pubkey();

    assert_owner_only(&mut env, &wallet, |owner_seat| {
        ix::set_agent(owner_seat, wallet.rules, Some(other_key))
    });

    let mut expected = env.rules(&wallet);
    expected.agent = Some(other_key);
    env.set_agent(&wallet, Some(other_key)).unwrap();
    assert_eq!(env.rules(&wallet), expected);
}

#[test]
fn only_the_owner_can_set_paused() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let mut expected = env.rules(&wallet);
    expected.paused = true;
    env.set_paused(&wallet, true).unwrap();
    assert_eq!(env.rules(&wallet), expected);

    // A paused agent cannot un-pause itself.
    assert_owner_only(&mut env, &wallet, |owner_seat| {
        ix::set_paused(owner_seat, wallet.rules, false)
    });

    expected.paused = false;
    env.set_paused(&wallet, false).unwrap();
    assert_eq!(env.rules(&wallet), expected);
}

#[test]
fn the_pause_switch_survives_every_setter() {
    // The natural response to a stolen agent key is "pause, then tighten the
    // rules". No other setter may quietly switch payments back on.
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let new_agent = Keypair::new();
    env.set_paused(&wallet, true).unwrap();
    env.expect_refused(&wallet, 1_000_000, AgentWalletError::Paused);
    let mut expected = env.rules(&wallet);

    expected.per_payment_cap = 2_000_000;
    expected.daily_cap = 4_000_000;
    expected.window_seconds = 3_600;
    env.set_rules(&wallet, 2_000_000, 4_000_000, 3_600).unwrap();
    assert_eq!(env.rules(&wallet), expected);
    env.expect_refused(&wallet, 1_000_000, AgentWalletError::Paused);

    expected.sellers = vec![wallet.seller, env.funded_keypair(SOL).pubkey()];
    env.set_sellers(&wallet, expected.sellers.clone()).unwrap();
    assert_eq!(env.rules(&wallet), expected);
    env.expect_refused(&wallet, 1_000_000, AgentWalletError::Paused);

    expected.agent = Some(new_agent.pubkey());
    env.set_agent(&wallet, expected.agent).unwrap();
    assert_eq!(env.rules(&wallet), expected);
    env.assert_refused(&wallet, &wallet.seller, AgentWalletError::Paused, |env| {
        env.pay_as(&new_agent, &wallet, &wallet.seller, 1_000_000)
    });

    // Only `set_paused` switches payments back on.
    env.set_paused(&wallet, false).unwrap();
    env.assert_paid(&wallet, &wallet.seller, 1_000_000, |env| {
        env.pay_as(&new_agent, &wallet, &wallet.seller, 1_000_000)
    });
}

#[test]
fn only_the_owner_can_withdraw() {
    let mut env = Env::new();
    let wallet = env.open_wallet();

    assert_owner_only(&mut env, &wallet, |owner_seat| {
        ix::withdraw(owner_seat, wallet.rules, wallet.vault, 1_000_000)
    });

    let before = env.snapshot(&wallet, &wallet.seller);
    let amount = 300_000_000;
    env.withdraw(&wallet, amount).unwrap();
    let after = env.snapshot(&wallet, &wallet.seller);
    assert_eq!(after.vault, before.vault - amount);
    assert_eq!(after.owner, before.owner + amount);
    assert_eq!(after.seller, before.seller);
    assert_eq!(after.rules_data, before.rules_data);
}

#[test]
fn only_the_owner_can_close() {
    let mut env = Env::new();
    let wallet = env.open_wallet();

    assert_owner_only(&mut env, &wallet, |owner_seat| {
        ix::close(owner_seat, wallet.rules, wallet.vault)
    });

    env.close(&wallet).unwrap();
}

#[test]
fn own_rules_do_not_open_another_owners_vault() {
    let mut env = Env::new();
    let victim = env.open_wallet();
    // The attacker is a real user of the program, with a real wallet of their
    // own. They pass their own valid Rules next to the victim's vault.
    let attacker = env.open_wallet();
    let attacker_key = attacker.owner.pubkey();
    let attacker_seller = attacker.seller;

    env.assert_refused(
        &victim,
        &attacker_seller,
        AnchorError::ConstraintSeeds,
        |env| {
            env.send(
                ix::withdraw(attacker_key, attacker.rules, victim.vault, 1_000_000),
                &[&attacker.owner],
            )
        },
    );
    env.assert_refused(
        &victim,
        &attacker_seller,
        AnchorError::ConstraintSeeds,
        |env| {
            env.send(
                ix::close(attacker_key, attacker.rules, victim.vault),
                &[&attacker.owner],
            )
        },
    );
    env.assert_refused(
        &victim,
        &attacker_seller,
        AnchorError::ConstraintSeeds,
        |env| {
            env.send(
                ix::pay(
                    attacker.agent.pubkey(),
                    attacker.rules,
                    victim.vault,
                    attacker_seller,
                    1_000_000,
                ),
                &[&attacker.agent],
            )
        },
    );
    assert!(env.recorded(&attacker).is_empty());
}

#[test]
fn a_stranger_cannot_pay() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let stranger = env.funded_keypair(SOL);

    env.assert_refused(
        &wallet,
        &wallet.seller,
        AgentWalletError::NotTheAgent,
        |env| env.pay_as(&stranger, &wallet, &wallet.seller, 1_000_000),
    );

    // Not even the owner. The owner's way to move money is `withdraw`.
    env.assert_refused(
        &wallet,
        &wallet.seller,
        AgentWalletError::NotTheAgent,
        |env| env.pay_as(&wallet.owner, &wallet, &wallet.seller, 1_000_000),
    );
}

#[test]
fn nobody_can_pay_when_no_agent_is_set() {
    let mut env = Env::new();
    let wallet = env.open_wallet_without_agent();
    assert_eq!(env.rules(&wallet).agent, None);
    let stranger = env.funded_keypair(SOL);

    for signer in [&wallet.agent, &wallet.owner, &stranger] {
        env.assert_refused(
            &wallet,
            &wallet.seller,
            AgentWalletError::NotTheAgent,
            |env| env.pay_as(signer, &wallet, &wallet.seller, 1_000_000),
        );
    }

    // Setting an agent later switches payments on.
    env.set_agent(&wallet, Some(wallet.agent.pubkey())).unwrap();
    env.expect_paid(&wallet, 1_000_000);

    // Removing the agent switches them off again, for everyone.
    env.set_agent(&wallet, None).unwrap();
    for signer in [&wallet.agent, &wallet.owner, &stranger] {
        env.assert_refused(
            &wallet,
            &wallet.seller,
            AgentWalletError::NotTheAgent,
            |env| env.pay_as(signer, &wallet, &wallet.seller, 1_000_000),
        );
    }
}

#[test]
fn after_set_agent_the_old_key_is_refused_and_the_new_key_works() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let new_agent = Keypair::new();

    // The old key spends four fifths of the daily cap.
    for _ in 0..4 {
        env.expect_paid(&wallet, PER_PAYMENT_CAP);
    }

    env.set_agent(&wallet, Some(new_agent.pubkey())).unwrap();

    env.expect_refused(&wallet, 1_000_000, AgentWalletError::NotTheAgent);
    env.assert_paid(&wallet, &wallet.seller, PER_PAYMENT_CAP, |env| {
        env.pay_as(&new_agent, &wallet, &wallet.seller, PER_PAYMENT_CAP)
    });

    // The budget belongs to the vault, not to the key: a new agent does not
    // get a fresh daily cap.
    env.assert_refused(
        &wallet,
        &wallet.seller,
        AgentWalletError::DailyCapReached,
        |env| env.pay_as(&new_agent, &wallet, &wallet.seller, 1),
    );
}

#[test]
fn withdraw_works_while_paused_and_pay_does_not() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    env.set_paused(&wallet, true).unwrap();

    env.expect_refused(&wallet, 1_000_000, AgentWalletError::Paused);

    let before = env.snapshot(&wallet, &wallet.seller);
    let amount = 500_000_000;
    env.withdraw(&wallet, amount).unwrap();
    let after = env.snapshot(&wallet, &wallet.seller);
    assert_eq!(after.vault, before.vault - amount);
    assert_eq!(after.owner, before.owner + amount);
    assert_eq!(after.rules_data, before.rules_data);

    // Un-pausing brings payments back.
    env.set_paused(&wallet, false).unwrap();
    env.expect_paid(&wallet, 1_000_000);
}

#[test]
fn initialize_twice_for_the_same_owner_fails() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    env.expect_paid(&wallet, PER_PAYMENT_CAP);

    // A second `initialize` would be a way to wipe the payment list and loosen
    // the rules. The System Program refuses to create an account that already
    // exists, and that error is what comes back.
    env.assert_refused(
        &wallet,
        &wallet.seller,
        SystemError::AccountAlreadyInUse as u32,
        |env| {
            env.send(
                ix::initialize(wallet.owner.pubkey(), None, u64::MAX, u64::MAX, DAY),
                &[&wallet.owner],
            )
        },
    );
    assert_eq!(env.recorded(&wallet).len(), 1);
}

#[test]
fn two_owners_get_two_separate_vaults() {
    let mut env = Env::new();
    let alice = env.open_wallet();
    let bob = env.open_wallet_with(1_000_000, 2_000_000, 3_600);
    assert_ne!(alice.rules, bob.rules);
    assert_ne!(alice.vault, bob.vault);

    // Alice's agent spends from Alice's vault. Nothing of Bob's moves.
    let bob_before = env.snapshot(&bob, &bob.seller);
    env.expect_paid(&alice, PER_PAYMENT_CAP);
    env.set_paused(&alice, true).unwrap();
    assert_eq!(env.snapshot(&bob, &bob.seller), bob_before);

    // Alice's agent is nobody to Bob's vault.
    env.assert_refused(&bob, &bob.seller, AgentWalletError::NotTheAgent, |env| {
        env.pay_as(&alice.agent, &bob, &bob.seller, 1_000_000)
    });

    // Alice being paused does not pause Bob, and Bob's rules are his own.
    env.expect_paid(&bob, 1_000_000);
    env.expect_refused(&bob, 1_000_001, AgentWalletError::OverPerPaymentCap);
    env.expect_refused(&alice, 1_000_000, AgentWalletError::Paused);
}

#[test]
fn close_returns_the_vault_and_the_rules_rent_to_the_owner() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    env.expect_paid(&wallet, PER_PAYMENT_CAP);

    let owner = wallet.owner.pubkey();
    let owner_before = env.balance(&owner);
    let in_vault = env.balance(&wallet.vault);
    let rules_rent = env.balance(&wallet.rules);
    assert_eq!(in_vault, env.rent_floor() + DEPOSIT - PER_PAYMENT_CAP);
    assert_eq!(
        rules_rent,
        env.svm
            .minimum_balance_for_rent_exemption(8 + Rules::INIT_SPACE)
    );

    env.close(&wallet).unwrap();

    // Every lamport is back with the owner, and both accounts are gone.
    assert_eq!(env.balance(&owner), owner_before + in_vault + rules_rent);
    assert_eq!(env.balance(&wallet.vault), 0);
    assert_eq!(env.balance(&wallet.rules), 0);
    assert!(env.rules_data(&wallet.rules).is_empty());

    // With no Rules account there is nothing to pay from.
    assert_custom_error(
        &env.pay(&wallet, 1_000_000),
        code(AnchorError::AccountNotInitialized),
    );

    // The owner can start again, and starts clean.
    env.send(
        ix::initialize(owner, Some(wallet.agent.pubkey()), 1_000, 2_000, 60),
        &[&wallet.owner],
    )
    .unwrap();
    let rules = env.rules(&wallet);
    assert!(rules.sellers.is_empty());
    assert!(!rules.paused);
    assert_eq!(rules.payments, [PaymentRecord::default(); 16]);
    assert_eq!(env.balance(&wallet.vault), env.rent_floor());
}

#[test]
fn close_works_while_paused_and_returns_everything() {
    let mut env = Env::new();
    let wallet = env.open_wallet();
    env.expect_paid(&wallet, PER_PAYMENT_CAP);
    env.set_paused(&wallet, true).unwrap();

    let owner = wallet.owner.pubkey();
    let owner_before = env.balance(&owner);
    let in_vault = env.balance(&wallet.vault);
    let rules_rent = env.balance(&wallet.rules);

    // Pausing stops the agent, never the owner.
    env.close(&wallet).unwrap();
    assert_eq!(env.balance(&owner), owner_before + in_vault + rules_rent);
    assert_eq!(env.balance(&wallet.vault), 0);
    assert_eq!(env.balance(&wallet.rules), 0);
    assert!(env.rules_data(&wallet.rules).is_empty());
}

#[test]
fn close_then_initialize_starts_an_empty_payment_list_and_only_the_owner_can_do_it() {
    // A known limit (DESIGN.md): the owner can reset the amount spent by
    // closing the vault and creating it again. Nobody else can.
    let mut env = Env::new();
    let wallet = env.open_wallet();
    let owner = wallet.owner.pubkey();
    let agent = Some(wallet.agent.pubkey());
    for _ in 0..5 {
        env.expect_paid(&wallet, PER_PAYMENT_CAP);
    }
    env.expect_refused(&wallet, 1, AgentWalletError::DailyCapReached);

    // Nobody but the owner can close the vault...
    assert_owner_only(&mut env, &wallet, |owner_seat| {
        ix::close(owner_seat, wallet.rules, wallet.vault)
    });
    env.close(&wallet).unwrap();

    // ...or create it again: `initialize` needs the owner's signature.
    env.assert_refused(
        &wallet,
        &wallet.seller,
        AnchorError::AccountNotSigner,
        |env| {
            env.send(
                without_signature(
                    ix::initialize(owner, agent, PER_PAYMENT_CAP, DAILY_CAP, DAY),
                    &owner,
                ),
                &[],
            )
        },
    );
    assert!(env.rules_data(&wallet.rules).is_empty());

    // The owner starts again at the same moment, with the same rules, and
    // the payment list starts empty: the full cap is available again.
    env.send(
        ix::initialize(owner, agent, PER_PAYMENT_CAP, DAILY_CAP, DAY),
        &[&wallet.owner],
    )
    .unwrap();
    assert!(env.recorded(&wallet).is_empty());
    env.set_sellers(&wallet, vec![wallet.seller]).unwrap();
    env.deposit(&wallet.owner, &wallet.vault, DEPOSIT);
    for _ in 0..5 {
        env.expect_paid(&wallet, PER_PAYMENT_CAP);
    }
    env.expect_refused(&wallet, 1, AgentWalletError::DailyCapReached);
}

#[test]
fn a_stranger_funding_the_rules_address_does_not_block_initialize() {
    // Anyone can send SOL to any address, including an owner's future Rules
    // address. On networks with prefunded account creation (devnet and
    // mainnet, see DESIGN.md), `initialize` still works.
    let mut env = Env::new();
    let stranger = env.funded_keypair(SOL);
    let owner = env.funded_keypair(10 * SOL);
    let wallet = Wallet {
        rules: rules_address(&owner.pubkey()),
        vault: vault_address(&owner.pubkey()),
        owner,
        agent: Keypair::new(),
        seller: env.funded_keypair(SOL).pubkey(),
    };
    let floor = env.rent_floor();
    let rules_rent = env
        .svm
        .minimum_balance_for_rent_exemption(8 + Rules::INIT_SPACE);

    // The smallest gift the network accepts for a new, empty account.
    env.deposit(&stranger, &wallet.rules, floor);
    assert_eq!(env.balance(&wallet.rules), floor);

    let owner_before = env.balance(&wallet.owner.pubkey());
    env.send(
        ix::initialize(
            wallet.owner.pubkey(),
            Some(wallet.agent.pubkey()),
            PER_PAYMENT_CAP,
            DAILY_CAP,
            DAY,
        ),
        &[&wallet.owner],
    )
    .unwrap();

    // The owner pays only what the gift did not cover.
    assert_eq!(env.balance(&wallet.rules), rules_rent);
    assert_eq!(
        env.balance(&wallet.owner.pubkey()),
        owner_before - (rules_rent - floor) - floor
    );
    let rules = env.rules(&wallet);
    assert_eq!(rules.owner, wallet.owner.pubkey());
    assert_eq!(rules.agent, Some(wallet.agent.pubkey()));

    // And it is a working vault.
    env.set_sellers(&wallet, vec![wallet.seller]).unwrap();
    env.deposit(&wallet.owner, &wallet.vault, DEPOSIT);
    env.expect_paid(&wallet, PER_PAYMENT_CAP);
}

#[test]
fn initialize_sets_every_field_and_tops_the_vault_up_to_the_rent_floor() {
    let mut env = Env::new();
    let floor = env.rent_floor();
    let rules_rent = env
        .svm
        .minimum_balance_for_rent_exemption(8 + Rules::INIT_SPACE);
    let agent = Keypair::new().pubkey();

    // 1. A vault address nobody has funded: the owner pays the whole floor.
    let owner = env.funded_keypair(10 * SOL);
    let (rules, vault) = (
        rules_address(&owner.pubkey()),
        vault_address(&owner.pubkey()),
    );
    let owner_before = env.balance(&owner.pubkey());
    env.send(
        ix::initialize(owner.pubkey(), Some(agent), PER_PAYMENT_CAP, DAILY_CAP, DAY),
        &[&owner],
    )
    .unwrap();
    assert_eq!(env.balance(&vault), floor);
    assert_eq!(env.balance(&rules), rules_rent);
    assert_eq!(
        env.balance(&owner.pubkey()),
        owner_before - rules_rent - floor
    );

    let (_, bump) = Pubkey::find_program_address(
        &[agent_wallet::constants::RULES_SEED, owner.pubkey().as_ref()],
        &agent_wallet::id(),
    );
    let (_, vault_bump) = Pubkey::find_program_address(
        &[agent_wallet::constants::VAULT_SEED, owner.pubkey().as_ref()],
        &agent_wallet::id(),
    );
    let data = env.rules_data(&rules);
    let stored: Rules =
        anchor_lang::AccountDeserialize::try_deserialize(&mut data.as_slice()).unwrap();
    assert_eq!(
        stored,
        Rules {
            owner: owner.pubkey(),
            agent: Some(agent),
            paused: false,
            per_payment_cap: PER_PAYMENT_CAP,
            daily_cap: DAILY_CAP,
            window_seconds: DAY,
            sellers: vec![],
            payments: [PaymentRecord::default(); 16],
            bump,
            vault_bump,
        }
    );

    // 2. Someone sent SOL to the address earlier, but less than the floor:
    //    the owner pays only the difference.
    let owner = env.funded_keypair(10 * SOL);
    let vault = vault_address(&owner.pubkey());
    env.svm.set_account(vault, system_account(1_000)).unwrap();
    let owner_before = env.balance(&owner.pubkey());
    env.send(
        ix::initialize(owner.pubkey(), Some(agent), PER_PAYMENT_CAP, DAILY_CAP, DAY),
        &[&owner],
    )
    .unwrap();
    assert_eq!(env.balance(&vault), floor);
    assert_eq!(
        env.balance(&owner.pubkey()),
        owner_before - rules_rent - (floor - 1_000)
    );

    // 3. The address already holds more than the floor: the owner pays
    //    nothing towards the vault, and what was there stays there.
    let owner = env.funded_keypair(10 * SOL);
    let vault = vault_address(&owner.pubkey());
    env.svm.airdrop(&vault, floor + 5_000).unwrap();
    let owner_before = env.balance(&owner.pubkey());
    env.send(
        ix::initialize(owner.pubkey(), Some(agent), PER_PAYMENT_CAP, DAILY_CAP, DAY),
        &[&owner],
    )
    .unwrap();
    assert_eq!(env.balance(&vault), floor + 5_000);
    assert_eq!(env.balance(&owner.pubkey()), owner_before - rules_rent);
}

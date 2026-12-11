//! Shared setup for the tests.
//!
//! The tests run the compiled program inside LiteSVM, a small Solana that
//! lives in the test process. No network, no wallet file, no real SOL: every
//! key here is a throwaway made in memory.

// Each test file uses a different part of this module.
#![allow(dead_code)]

use {
    agent_wallet::{
        constants::{RULES_SEED, VAULT_SEED},
        state::{PaymentRecord, Rules},
    },
    anchor_lang::{
        prelude::{Clock, Pubkey},
        solana_program::{instruction::Instruction, system_instruction, system_program},
        AccountDeserialize, Event,
    },
    base64::Engine,
    litesvm::{
        types::{TransactionMetadata, TransactionResult},
        LiteSVM,
    },
    solana_instruction_error::InstructionError,
    solana_keypair::Keypair,
    solana_message::{Message, VersionedMessage},
    solana_signer::Signer,
    solana_transaction::versioned::VersionedTransaction,
    solana_transaction_error::TransactionError,
};

pub const SOL: u64 = 1_000_000_000;

/// The clock every test starts at. Any fixed moment works; tests move the
/// clock from here with `set_time`, they never wait.
pub const T0: i64 = 1_800_000_000;
pub const DAY: i64 = 86_400;

/// The default rules: at most 0.01 SOL per payment, 0.05 SOL per day.
pub const PER_PAYMENT_CAP: u64 = 10_000_000;
pub const DAILY_CAP: u64 = 50_000_000;

/// What `open_wallet` deposits into the vault, on top of its rent minimum.
pub const DEPOSIT: u64 = SOL;

/// Turns one of the program's errors, or one of Anchor's own, into the number
/// a failed transaction reports. Tests name the error; they never write the
/// number.
pub fn code(error: impl Into<u32>) -> u32 {
    error.into()
}

/// One owner's setup: the keys and the two program-derived addresses.
pub struct Wallet {
    pub owner: Keypair,
    pub agent: Keypair,
    /// The one seller `open_wallet` approves.
    pub seller: Pubkey,
    pub rules: Pubkey,
    pub vault: Pubkey,
}

pub fn rules_address(owner: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[RULES_SEED, owner.as_ref()], &agent_wallet::id()).0
}

pub fn vault_address(owner: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[VAULT_SEED, owner.as_ref()], &agent_wallet::id()).0
}

/// Builders for the program's instructions. They take plain addresses, so a
/// test can also build a dishonest request (a stranger in the owner's seat,
/// one owner's rules with another owner's vault).
pub mod ix {
    use {
        agent_wallet::{accounts, instruction},
        anchor_lang::{
            prelude::Pubkey,
            solana_program::{instruction::Instruction, system_program},
            InstructionData, ToAccountMetas,
        },
    };

    fn build(data: impl InstructionData, accounts: impl ToAccountMetas) -> Instruction {
        Instruction::new_with_bytes(
            agent_wallet::id(),
            &data.data(),
            accounts.to_account_metas(None),
        )
    }

    pub fn initialize(
        owner: Pubkey,
        agent: Option<Pubkey>,
        per_payment_cap: u64,
        daily_cap: u64,
        window_seconds: i64,
    ) -> Instruction {
        build(
            instruction::Initialize {
                agent,
                per_payment_cap,
                daily_cap,
                window_seconds,
            },
            accounts::Initialize {
                owner,
                rules: super::rules_address(&owner),
                vault: super::vault_address(&owner),
                system_program: system_program::ID,
            },
        )
    }

    pub fn set_rules(
        owner: Pubkey,
        rules: Pubkey,
        per_payment_cap: u64,
        daily_cap: u64,
        window_seconds: i64,
    ) -> Instruction {
        build(
            instruction::SetRules {
                per_payment_cap,
                daily_cap,
                window_seconds,
            },
            accounts::SetRules { owner, rules },
        )
    }

    pub fn set_sellers(owner: Pubkey, rules: Pubkey, sellers: Vec<Pubkey>) -> Instruction {
        build(
            instruction::SetSellers { sellers },
            accounts::SetSellers { owner, rules },
        )
    }

    pub fn set_agent(owner: Pubkey, rules: Pubkey, agent: Option<Pubkey>) -> Instruction {
        build(
            instruction::SetAgent { agent },
            accounts::SetAgent { owner, rules },
        )
    }

    pub fn set_paused(owner: Pubkey, rules: Pubkey, paused: bool) -> Instruction {
        build(
            instruction::SetPaused { paused },
            accounts::SetPaused { owner, rules },
        )
    }

    pub fn pay(
        agent: Pubkey,
        rules: Pubkey,
        vault: Pubkey,
        seller: Pubkey,
        amount: u64,
    ) -> Instruction {
        build(
            instruction::Pay { amount },
            accounts::Pay {
                agent,
                rules,
                vault,
                seller,
                system_program: system_program::ID,
            },
        )
    }

    pub fn withdraw(owner: Pubkey, rules: Pubkey, vault: Pubkey, amount: u64) -> Instruction {
        build(
            instruction::Withdraw { amount },
            accounts::Withdraw {
                owner,
                rules,
                vault,
                system_program: system_program::ID,
            },
        )
    }

    pub fn close(owner: Pubkey, rules: Pubkey, vault: Pubkey) -> Instruction {
        build(
            instruction::Close {},
            accounts::Close {
                owner,
                rules,
                vault,
                system_program: system_program::ID,
            },
        )
    }
}

/// What a refused request must leave exactly as it was.
#[derive(Debug, PartialEq)]
pub struct Snapshot {
    pub vault: u64,
    pub seller: u64,
    pub owner: u64,
    /// The raw bytes of the `Rules` account.
    pub rules_data: Vec<u8>,
}

pub struct Env {
    pub svm: LiteSVM,
    /// Pays the fee of every transaction. A separate key, so that the balances
    /// the tests look at (vault, seller, owner, agent) change only by what the
    /// program moved.
    pub fee_payer: Keypair,
}

impl Env {
    pub fn new() -> Self {
        let mut svm = LiteSVM::new();
        // The program `anchor build` just compiled.
        let bytes = include_bytes!(concat!(
            env!("CARGO_TARGET_TMPDIR"),
            "/../deploy/agent_wallet.so"
        ));
        svm.add_program(agent_wallet::id(), bytes).unwrap();

        let fee_payer = Keypair::new();
        svm.airdrop(&fee_payer.pubkey(), 100 * SOL).unwrap();

        let mut env = Self { svm, fee_payer };
        env.set_time(T0);
        env
    }

    // ---- the clock ----

    /// Sets the time the program sees in `Clock::get()?.unix_timestamp`.
    pub fn set_time(&mut self, unix_timestamp: i64) {
        let mut clock: Clock = self.svm.get_sysvar();
        clock.unix_timestamp = unix_timestamp;
        self.svm.set_sysvar(&clock);
    }

    pub fn now(&self) -> i64 {
        self.svm.get_sysvar::<Clock>().unix_timestamp
    }

    // ---- reading state ----

    pub fn balance(&self, address: &Pubkey) -> u64 {
        self.svm.get_balance(address).unwrap_or(0)
    }

    /// The least a data-less account like the vault may hold.
    pub fn rent_floor(&self) -> u64 {
        self.svm.minimum_balance_for_rent_exemption(0)
    }

    pub fn rules_data(&self, rules: &Pubkey) -> Vec<u8> {
        self.svm
            .get_account(rules)
            .map(|account| account.data)
            .unwrap_or_default()
    }

    pub fn rules(&self, wallet: &Wallet) -> Rules {
        let data = self.rules_data(&wallet.rules);
        Rules::try_deserialize(&mut data.as_slice()).expect("the Rules account should exist")
    }

    /// The payments currently stored, empty slots left out.
    pub fn recorded(&self, wallet: &Wallet) -> Vec<PaymentRecord> {
        self.rules(wallet)
            .payments
            .into_iter()
            .filter(|slot| slot.amount != 0)
            .collect()
    }

    pub fn snapshot(&self, wallet: &Wallet, seller: &Pubkey) -> Snapshot {
        Snapshot {
            vault: self.balance(&wallet.vault),
            seller: self.balance(seller),
            owner: self.balance(&wallet.owner.pubkey()),
            rules_data: self.rules_data(&wallet.rules),
        }
    }

    // ---- sending ----

    /// A funded throwaway key.
    pub fn funded_keypair(&mut self, lamports: u64) -> Keypair {
        let keypair = Keypair::new();
        self.svm.airdrop(&keypair.pubkey(), lamports).unwrap();
        keypair
    }

    /// Sends one instruction. `signers` are the keys that sign besides the fee
    /// payer.
    pub fn send(&mut self, instruction: Instruction, signers: &[&Keypair]) -> TransactionResult {
        self.send_all(&[instruction], signers)
    }

    /// Sends several instructions in ONE transaction. They succeed or fail
    /// together: if one fails, the whole transaction is undone.
    pub fn send_all(
        &mut self,
        instructions: &[Instruction],
        signers: &[&Keypair],
    ) -> TransactionResult {
        // A fresh blockhash each time. Without it, two identical requests
        // would be the same transaction, and the second would be dropped as a
        // duplicate instead of being run.
        self.svm.expire_blockhash();
        let message = Message::new_with_blockhash(
            instructions,
            Some(&self.fee_payer.pubkey()),
            &self.svm.latest_blockhash(),
        );
        let mut keypairs: Vec<&Keypair> = vec![&self.fee_payer];
        keypairs.extend_from_slice(signers);
        let transaction =
            VersionedTransaction::try_new(VersionedMessage::Legacy(message), &keypairs).unwrap();
        self.svm.send_transaction(transaction)
    }

    /// Anyone can fund a vault with a plain transfer. No program call needed.
    pub fn deposit(&mut self, from: &Keypair, vault: &Pubkey, lamports: u64) {
        let transfer = system_instruction::transfer(&from.pubkey(), vault, lamports);
        self.send(transfer, &[from]).expect("deposit");
    }

    // ---- setting up a wallet ----

    /// A wallet with the default rules, ready to pay.
    pub fn open_wallet(&mut self) -> Wallet {
        self.open_wallet_with(PER_PAYMENT_CAP, DAILY_CAP, DAY)
    }

    /// A funded owner, an agent key, one approved and funded seller, and
    /// `DEPOSIT` in the vault on top of its rent minimum.
    pub fn open_wallet_with(
        &mut self,
        per_payment_cap: u64,
        daily_cap: u64,
        window_seconds: i64,
    ) -> Wallet {
        let agent = Keypair::new();
        let stored_agent = Some(agent.pubkey());
        self.open_wallet_custom(
            agent,
            stored_agent,
            per_payment_cap,
            daily_cap,
            window_seconds,
        )
    }

    /// A wallet created with no agent at all. `wallet.agent` is a key the
    /// program has never been told about.
    pub fn open_wallet_without_agent(&mut self) -> Wallet {
        self.open_wallet_custom(Keypair::new(), None, PER_PAYMENT_CAP, DAILY_CAP, DAY)
    }

    fn open_wallet_custom(
        &mut self,
        agent: Keypair,
        stored_agent: Option<Pubkey>,
        per_payment_cap: u64,
        daily_cap: u64,
        window_seconds: i64,
    ) -> Wallet {
        let owner = self.funded_keypair(10 * SOL);
        let seller = self.funded_keypair(SOL).pubkey();
        let wallet = Wallet {
            rules: rules_address(&owner.pubkey()),
            vault: vault_address(&owner.pubkey()),
            owner,
            agent,
            seller,
        };

        self.send(
            ix::initialize(
                wallet.owner.pubkey(),
                stored_agent,
                per_payment_cap,
                daily_cap,
                window_seconds,
            ),
            &[&wallet.owner],
        )
        .expect("initialize");
        self.set_sellers(&wallet, vec![wallet.seller])
            .expect("set_sellers");
        self.deposit(&wallet.owner, &wallet.vault, DEPOSIT);
        assert_eq!(self.balance(&wallet.vault), self.rent_floor() + DEPOSIT);
        wallet
    }

    // ---- honest requests: the right key in the right seat ----

    pub fn pay(&mut self, wallet: &Wallet, amount: u64) -> TransactionResult {
        self.pay_as(&wallet.agent, wallet, &wallet.seller, amount)
    }

    pub fn pay_to(&mut self, wallet: &Wallet, seller: &Pubkey, amount: u64) -> TransactionResult {
        self.pay_as(&wallet.agent, wallet, seller, amount)
    }

    /// `signer` asks to be treated as the agent.
    pub fn pay_as(
        &mut self,
        signer: &Keypair,
        wallet: &Wallet,
        seller: &Pubkey,
        amount: u64,
    ) -> TransactionResult {
        self.send(
            ix::pay(signer.pubkey(), wallet.rules, wallet.vault, *seller, amount),
            &[signer],
        )
    }

    pub fn set_rules(
        &mut self,
        wallet: &Wallet,
        per_payment_cap: u64,
        daily_cap: u64,
        window_seconds: i64,
    ) -> TransactionResult {
        self.send(
            ix::set_rules(
                wallet.owner.pubkey(),
                wallet.rules,
                per_payment_cap,
                daily_cap,
                window_seconds,
            ),
            &[&wallet.owner],
        )
    }

    pub fn set_sellers(&mut self, wallet: &Wallet, sellers: Vec<Pubkey>) -> TransactionResult {
        self.send(
            ix::set_sellers(wallet.owner.pubkey(), wallet.rules, sellers),
            &[&wallet.owner],
        )
    }

    pub fn set_agent(&mut self, wallet: &Wallet, agent: Option<Pubkey>) -> TransactionResult {
        self.send(
            ix::set_agent(wallet.owner.pubkey(), wallet.rules, agent),
            &[&wallet.owner],
        )
    }

    pub fn set_paused(&mut self, wallet: &Wallet, paused: bool) -> TransactionResult {
        self.send(
            ix::set_paused(wallet.owner.pubkey(), wallet.rules, paused),
            &[&wallet.owner],
        )
    }

    pub fn withdraw(&mut self, wallet: &Wallet, amount: u64) -> TransactionResult {
        self.send(
            ix::withdraw(wallet.owner.pubkey(), wallet.rules, wallet.vault, amount),
            &[&wallet.owner],
        )
    }

    pub fn close(&mut self, wallet: &Wallet) -> TransactionResult {
        self.send(
            ix::close(wallet.owner.pubkey(), wallet.rules, wallet.vault),
            &[&wallet.owner],
        )
    }

    // ---- assertions ----

    /// Runs `request` and checks that it was refused with exactly `expected`,
    /// and that the vault, the seller, the owner and `Rules` are untouched.
    /// Returns the failed transaction's details, logs included.
    pub fn assert_refused(
        &mut self,
        wallet: &Wallet,
        seller: &Pubkey,
        expected: impl Into<u32>,
        request: impl FnOnce(&mut Env) -> TransactionResult,
    ) -> TransactionMetadata {
        let before = self.snapshot(wallet, seller);
        let result = request(self);
        assert_custom_error(&result, expected.into());
        let after = self.snapshot(wallet, seller);
        assert_eq!(after, before, "a refused request must change nothing");
        result.unwrap_err().meta
    }

    /// Runs `request` and checks that it paid: exactly `amount` left the vault,
    /// exactly `amount` reached the seller, and `Rules` changed in one way
    /// only, by recording this payment.
    pub fn assert_paid(
        &mut self,
        wallet: &Wallet,
        seller: &Pubkey,
        amount: u64,
        request: impl FnOnce(&mut Env) -> TransactionResult,
    ) -> TransactionMetadata {
        let before = self.snapshot(wallet, seller);
        let mut expected_rules = self.rules(wallet);
        let now = self.now();

        let meta = match request(self) {
            Ok(meta) => meta,
            Err(failed) => panic!(
                "expected the payment to go through, got {:?}\n{}",
                failed.err,
                failed.meta.pretty_logs()
            ),
        };

        let after = self.snapshot(wallet, seller);
        assert_eq!(after.vault, before.vault - amount, "vault balance");
        assert_eq!(after.seller, before.seller + amount, "seller balance");
        assert_eq!(after.owner, before.owner, "owner balance");

        // Work out what the payment list should look like, independently of
        // the program: drop what has expired, then fill the first free slot.
        for slot in expected_rules.payments.iter_mut() {
            if slot.amount != 0 && now - slot.timestamp >= expected_rules.window_seconds {
                *slot = PaymentRecord::default();
            }
        }
        let free = expected_rules
            .payments
            .iter()
            .position(|slot| slot.amount == 0)
            .expect("a paid request needs a free slot");
        expected_rules.payments[free] = PaymentRecord {
            timestamp: now,
            amount,
        };
        assert_eq!(self.rules(wallet), expected_rules, "the Rules account");

        meta
    }

    /// The agent pays the approved seller, and it works.
    pub fn expect_paid(&mut self, wallet: &Wallet, amount: u64) -> TransactionMetadata {
        self.assert_paid(wallet, &wallet.seller, amount, |env| {
            env.pay(wallet, amount)
        })
    }

    /// The agent tries to pay the approved seller, and is refused.
    pub fn expect_refused(&mut self, wallet: &Wallet, amount: u64, expected: impl Into<u32>) {
        self.assert_refused(wallet, &wallet.seller, expected, |env| {
            env.pay(wallet, amount)
        });
    }

    /// Total of the payments that still count at the current time, worked out
    /// from the stored list.
    pub fn spent_in_window(&self, wallet: &Wallet) -> u64 {
        let rules = self.rules(wallet);
        let now = self.now();
        rules
            .payments
            .iter()
            .filter(|slot| slot.amount != 0 && now - slot.timestamp < rules.window_seconds)
            .map(|slot| slot.amount)
            .sum()
    }
}

/// The transaction must have failed in its only instruction with exactly this
/// custom error code.
pub fn assert_custom_error(result: &TransactionResult, expected: u32) {
    assert_custom_error_at(result, 0, expected);
}

/// The transaction must have failed in instruction number `index` (counting
/// from 0) with exactly this custom error code.
pub fn assert_custom_error_at(result: &TransactionResult, index: u8, expected: u32) {
    match result {
        Ok(meta) => panic!(
            "expected error {expected}, but the transaction went through\n{}",
            meta.pretty_logs()
        ),
        Err(failed) => assert_eq!(
            failed.err,
            TransactionError::InstructionError(index, InstructionError::Custom(expected)),
            "wrong error\n{}",
            failed.meta.pretty_logs()
        ),
    }
}

/// The events of type `E` that a transaction wrote to its log.
///
/// `emit!` logs a line `Program data: <base64>`, where the bytes are an
/// 8-byte tag naming the event type followed by its fields.
pub fn events<E: Event>(meta: &TransactionMetadata) -> Vec<E> {
    meta.logs
        .iter()
        .filter_map(|line| line.strip_prefix("Program data: "))
        .filter_map(|encoded| {
            base64::engine::general_purpose::STANDARD
                .decode(encoded)
                .ok()
        })
        .filter_map(|bytes| {
            let fields = bytes.strip_prefix(E::DISCRIMINATOR)?;
            E::deserialize(&mut &fields[..]).ok()
        })
        .collect()
}

/// An account that holds SOL and nothing else, as the System Program sees it.
pub fn system_account(lamports: u64) -> solana_account::Account {
    solana_account::Account {
        lamports,
        owner: system_program::ID,
        ..Default::default()
    }
}

use anchor_lang::prelude::*;

// Events are written to the transaction's log. They cost no account space and
// let a client or indexer follow what happened without diffing account data.

#[event]
#[derive(Debug, PartialEq)]
pub struct VaultCreated {
    pub owner: Pubkey,
    pub agent: Option<Pubkey>,
    pub per_payment_cap: u64,
    pub daily_cap: u64,
    pub window_seconds: i64,
}

#[event]
#[derive(Debug, PartialEq)]
pub struct VaultClosed {
    pub owner: Pubkey,
    /// What left the vault. The `Rules` account's rent is returned on top.
    pub returned_lamports: u64,
}

#[event]
#[derive(Debug, PartialEq)]
pub struct PaymentMade {
    pub owner: Pubkey,
    pub agent: Pubkey,
    pub seller: Pubkey,
    pub amount: u64,
    /// Total spent in the rolling window, this payment included.
    pub spent_in_window: u64,
    pub timestamp: i64,
}

#[event]
#[derive(Debug, PartialEq)]
pub struct RulesChanged {
    pub owner: Pubkey,
    pub per_payment_cap: u64,
    pub daily_cap: u64,
    pub window_seconds: i64,
}

#[event]
#[derive(Debug, PartialEq)]
pub struct SellersChanged {
    pub owner: Pubkey,
    pub count: u8,
}

#[event]
#[derive(Debug, PartialEq)]
pub struct AgentChanged {
    pub owner: Pubkey,
    pub agent: Option<Pubkey>,
}

#[event]
#[derive(Debug, PartialEq)]
pub struct PausedChanged {
    pub owner: Pubkey,
    pub paused: bool,
}

#[event]
#[derive(Debug, PartialEq)]
pub struct Withdrawn {
    pub owner: Pubkey,
    pub amount: u64,
}

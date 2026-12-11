use anchor_lang::prelude::*;

use crate::{constants::*, error::AgentWalletError};

/// Everything the program knows about one owner's vault: the settings and the
/// recent payments. One per owner, at the address derived from
/// `["rules", owner]`.
///
/// All amounts are in lamports (1 SOL = 1,000,000,000 lamports).
#[account]
#[derive(InitSpace, Debug, PartialEq)]
pub struct Rules {
    /// The only key that can change anything.
    pub owner: Pubkey,
    /// The only key that can call `pay`. `None` means nobody can.
    pub agent: Option<Pubkey>,
    pub paused: bool,
    pub per_payment_cap: u64,
    /// Most lamports across the rolling window.
    pub daily_cap: u64,
    /// Length of the rolling window. 86,400 is a real day.
    pub window_seconds: i64,
    #[max_len(MAX_SELLERS)]
    pub sellers: Vec<Pubkey>,
    /// Recent payments. A slot with `amount == 0` is empty.
    pub payments: [PaymentRecord; MAX_PAYMENTS_PER_WINDOW],
    // Finding a PDA's bump costs compute every time. The program finds each
    // one once, in `initialize`, stores it here, and reuses it.
    pub bump: u8,
    pub vault_bump: u8,
}

#[derive(
    AnchorSerialize, AnchorDeserialize, InitSpace, Clone, Copy, Debug, Default, PartialEq, Eq,
)]
pub struct PaymentRecord {
    pub timestamp: i64,
    pub amount: u64,
}

impl Rules {
    /// The checks shared by `initialize` and `set_rules`.
    pub fn validate_limits(
        per_payment_cap: u64,
        daily_cap: u64,
        window_seconds: i64,
    ) -> Result<()> {
        require!(per_payment_cap > 0, AgentWalletError::InvalidCaps);
        require!(daily_cap >= per_payment_cap, AgentWalletError::InvalidCaps);
        require!(
            (MIN_WINDOW_SECONDS..=MAX_WINDOW_SECONDS).contains(&window_seconds),
            AgentWalletError::InvalidWindow
        );
        Ok(())
    }

    /// The agent check shared by `initialize` and `set_agent`. `None` (no
    /// agent) is always allowed.
    ///
    /// The vault and `Rules` are program addresses with no private key, so
    /// neither could ever sign a payment: naming one is always a mistake. An
    /// approved seller is refused because an agent that is also a seller could
    /// pay itself.
    pub fn validate_agent(
        agent: Option<Pubkey>,
        vault: &Pubkey,
        rules: &Pubkey,
        sellers: &[Pubkey],
    ) -> Result<()> {
        if let Some(agent) = agent {
            require!(
                agent != *vault && agent != *rules && !sellers.contains(&agent),
                AgentWalletError::AgentNotAllowed
            );
        }
        Ok(())
    }

    /// Empties the slots of payments that have left the rolling window and
    /// returns the total of the ones that still count.
    ///
    /// A payment counts while `now - timestamp < window_seconds`, so it expires
    /// at exactly `timestamp + window_seconds`. If the clock went backwards and
    /// a timestamp is in the future, the difference is negative and the payment
    /// still counts: a confused clock must never free up budget.
    pub fn clear_expired_and_sum(&mut self, now: i64) -> Result<u64> {
        let window_seconds = self.window_seconds;
        let mut spent: u64 = 0;
        for slot in self.payments.iter_mut() {
            if slot.amount == 0 {
                continue;
            }
            let age = now
                .checked_sub(slot.timestamp)
                .ok_or(AgentWalletError::MathOverflow)?;
            if age < window_seconds {
                spent = spent
                    .checked_add(slot.amount)
                    .ok_or(AgentWalletError::MathOverflow)?;
            } else {
                *slot = PaymentRecord::default();
            }
        }
        Ok(spent)
    }
}

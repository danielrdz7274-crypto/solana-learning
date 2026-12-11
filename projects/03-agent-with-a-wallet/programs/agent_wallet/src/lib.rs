//! agent_wallet: a vault that pays approved sellers on behalf of an agent key,
//! inside spending rules that only the owner can set.
//!
//! Two accounts per owner, both at addresses the program derives (PDAs):
//! - `Rules` holds the settings and the recent payments.
//! - the vault holds the SOL and nothing else.
//!
//! Unaudited learning project. Devnet only.

pub mod constants;
pub mod error;
pub mod events;
pub mod instructions;
pub mod state;
pub mod vault;

use anchor_lang::prelude::*;

pub use constants::*;
pub use events::*;
pub use instructions::*;
pub use state::*;

declare_id!("BqyQWvBAbvSD2JLsQ7iegfrXM1PZmjw8Qqxwbq1H7Urg");

#[program]
pub mod agent_wallet {
    use super::*;

    /// Creates the owner's `Rules` and tops the vault up to its rent minimum.
    /// Starts unpaused with no approved sellers.
    pub fn initialize(
        ctx: Context<Initialize>,
        agent: Option<Pubkey>,
        per_payment_cap: u64,
        daily_cap: u64,
        window_seconds: i64,
    ) -> Result<()> {
        crate::instructions::initialize::handle_initialize(
            ctx,
            agent,
            per_payment_cap,
            daily_cap,
            window_seconds,
        )
    }

    /// Owner only. Drops the payments that expired under the old window, then
    /// changes the caps and the window. Never clears a payment that still counts.
    pub fn set_rules(
        ctx: Context<SetRules>,
        per_payment_cap: u64,
        daily_cap: u64,
        window_seconds: i64,
    ) -> Result<()> {
        crate::instructions::set_rules::handle_set_rules(
            ctx,
            per_payment_cap,
            daily_cap,
            window_seconds,
        )
    }

    /// Owner only. Replaces the approved seller list.
    pub fn set_sellers(ctx: Context<SetSellers>, sellers: Vec<Pubkey>) -> Result<()> {
        crate::instructions::set_sellers::handle_set_sellers(ctx, sellers)
    }

    /// Owner only. Replaces the agent key, or removes it with `None`.
    pub fn set_agent(ctx: Context<SetAgent>, agent: Option<Pubkey>) -> Result<()> {
        crate::instructions::set_agent::handle_set_agent(ctx, agent)
    }

    /// Owner only. Turns payments off or on.
    pub fn set_paused(ctx: Context<SetPaused>, paused: bool) -> Result<()> {
        crate::instructions::set_paused::handle_set_paused(ctx, paused)
    }

    /// Agent only. Pays `amount` lamports from the vault to the seller, if
    /// every rule passes.
    pub fn pay(ctx: Context<Pay>, amount: u64) -> Result<()> {
        crate::instructions::pay::handle_pay(ctx, amount)
    }

    /// Owner only. Takes `amount` lamports back from the vault. Works while paused.
    pub fn withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
        crate::instructions::withdraw::handle_withdraw(ctx, amount)
    }

    /// Owner only. Sends everything in the vault to the owner and closes
    /// `Rules`, returning its rent.
    pub fn close(ctx: Context<Close>) -> Result<()> {
        crate::instructions::close::handle_close(ctx)
    }
}

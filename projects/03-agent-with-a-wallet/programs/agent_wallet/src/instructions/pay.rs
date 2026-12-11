use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::AgentWalletError,
    events::PaymentMade,
    state::{PaymentRecord, Rules},
    vault::{rent_floor, transfer_out},
};

#[derive(Accounts)]
pub struct Pay<'info> {
    // Anyone can sign a transaction and put their key here. Whether this key
    // is the agent is decided in the handler, as check 1.
    pub agent: Signer<'info>,
    // The caller chooses which accounts to pass in, so each one is re-derived:
    // Rules from the owner stored inside it, and the vault from that same
    // owner. That makes it impossible to pair one owner's rules with another
    // owner's vault.
    #[account(
        mut,
        seeds = [RULES_SEED, rules.owner.as_ref()],
        bump = rules.bump
    )]
    pub rules: Account<'info, Rules>,
    #[account(
        mut,
        seeds = [VAULT_SEED, rules.owner.as_ref()],
        bump = rules.vault_bump
    )]
    pub vault: SystemAccount<'info>,
    /// CHECK: Only receives SOL; its data is never read. The handler requires
    /// its address to be on the owner's approved list (check 6).
    #[account(mut)]
    pub seller: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

pub fn handle_pay(ctx: Context<Pay>, amount: u64) -> Result<()> {
    let agent = ctx.accounts.agent.key();
    let seller = ctx.accounts.seller.key();
    let rules = &mut ctx.accounts.rules;

    // The order of these checks is part of the design: a request that breaks
    // several rules always gets the first error in this list.

    // 1. The signer is the stored agent. With no agent set, nobody passes.
    require!(rules.agent == Some(agent), AgentWalletError::NotTheAgent);

    // 2. Not paused.
    require!(!rules.paused, AgentWalletError::Paused);

    // 3. A real amount. Zero also marks an empty slot in the payment list, so
    //    a zero payment could never be recorded.
    require!(amount > 0, AgentWalletError::ZeroAmount);

    // 4. Inside the per-payment cap.
    require!(
        amount <= rules.per_payment_cap,
        AgentWalletError::OverPerPaymentCap
    );

    // 5. Inside the daily cap, counting what was spent in the rolling window.
    //    Expired payments are dropped here, which also frees their slots.
    let now = Clock::get()?.unix_timestamp;
    let spent_before = rules.clear_expired_and_sum(now)?;
    let spent_in_window = spent_before
        .checked_add(amount)
        .ok_or(AgentWalletError::MathOverflow)?;
    require!(
        spent_in_window <= rules.daily_cap,
        AgentWalletError::DailyCapReached
    );

    // 6. The seller is on the approved list.
    require!(
        rules.sellers.contains(&seller),
        AgentWalletError::SellerNotApproved
    );

    // 7. There is a free slot to record the payment in.
    let free_slot = rules
        .payments
        .iter()
        .position(|slot| slot.amount == 0)
        .ok_or(AgentWalletError::TooManyPayments)?;

    // 8. The vault keeps at least its rent minimum afterwards.
    let vault_after = ctx
        .accounts
        .vault
        .lamports()
        .checked_sub(amount)
        .ok_or(AgentWalletError::InsufficientVaultFunds)?;
    require!(
        vault_after >= rent_floor()?,
        AgentWalletError::InsufficientVaultFunds
    );

    // Every check passed. Record first, then move the SOL. If the transfer
    // fails, the whole transaction is undone, the record included.
    rules.payments[free_slot] = PaymentRecord {
        timestamp: now,
        amount,
    };

    transfer_out(
        &ctx.accounts.vault,
        ctx.accounts.seller.to_account_info(),
        &rules.owner,
        rules.vault_bump,
        amount,
    )?;

    emit!(PaymentMade {
        owner: rules.owner,
        agent,
        seller,
        amount,
        spent_in_window,
        timestamp: now,
    });
    Ok(())
}

use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::AgentWalletError,
    events::Withdrawn,
    state::Rules,
    vault::{rent_floor, transfer_out},
};

#[derive(Accounts)]
pub struct Withdraw<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(
        seeds = [RULES_SEED, owner.key().as_ref()],
        bump = rules.bump,
        has_one = owner
    )]
    pub rules: Account<'info, Rules>,
    #[account(
        mut,
        seeds = [VAULT_SEED, owner.key().as_ref()],
        bump = rules.vault_bump
    )]
    pub vault: SystemAccount<'info>,
    pub system_program: Program<'info, System>,
}

// There is no pause check here on purpose. Pausing stops the agent; it must
// never lock the owner out of their own money.
pub fn handle_withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
    // Same rule as `pay`: a zero amount is a mistake, not a request.
    require!(amount > 0, AgentWalletError::ZeroAmount);

    // The vault stays open, so it has to keep its rent minimum. `close` is the
    // way to take everything.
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

    let rules = &ctx.accounts.rules;
    transfer_out(
        &ctx.accounts.vault,
        ctx.accounts.owner.to_account_info(),
        &rules.owner,
        rules.vault_bump,
        amount,
    )?;

    emit!(Withdrawn {
        owner: rules.owner,
        amount,
    });
    Ok(())
}

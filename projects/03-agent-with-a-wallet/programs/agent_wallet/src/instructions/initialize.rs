use anchor_lang::{
    prelude::*,
    system_program::{self, Transfer},
};

use crate::{
    constants::*,
    events::VaultCreated,
    state::{PaymentRecord, Rules},
    vault::rent_floor,
};

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    // `init` fails if this account already exists, and the owner's address is
    // part of the seeds. Together that means one vault per owner, created once.
    #[account(
        init,
        payer = owner,
        space = 8 + Rules::INIT_SPACE,
        seeds = [RULES_SEED, owner.key().as_ref()],
        bump
    )]
    pub rules: Account<'info, Rules>,
    // Not created here. A plain SOL-holding account exists as soon as it holds
    // SOL, so funding it is all it takes.
    #[account(
        mut,
        seeds = [VAULT_SEED, owner.key().as_ref()],
        bump
    )]
    pub vault: SystemAccount<'info>,
    pub system_program: Program<'info, System>,
}

pub fn handle_initialize(
    ctx: Context<Initialize>,
    agent: Option<Pubkey>,
    per_payment_cap: u64,
    daily_cap: u64,
    window_seconds: i64,
) -> Result<()> {
    Rules::validate_limits(per_payment_cap, daily_cap, window_seconds)?;
    // A new vault has no sellers yet, so only the vault and Rules addresses
    // can make the agent key unacceptable here.
    Rules::validate_agent(
        agent,
        &ctx.accounts.vault.key(),
        &ctx.accounts.rules.key(),
        &[],
    )?;

    let rules = &mut ctx.accounts.rules;
    rules.owner = ctx.accounts.owner.key();
    rules.agent = agent;
    rules.paused = false;
    rules.per_payment_cap = per_payment_cap;
    rules.daily_cap = daily_cap;
    rules.window_seconds = window_seconds;
    rules.sellers = Vec::new();
    rules.payments = [PaymentRecord::default(); MAX_PAYMENTS_PER_WINDOW];
    rules.bump = ctx.bumps.rules;
    rules.vault_bump = ctx.bumps.vault;

    // Top the vault up to its rent minimum. Anyone could have sent SOL to this
    // address before today, so only the shortfall is moved.
    let shortfall = rent_floor()?.saturating_sub(ctx.accounts.vault.lamports());
    if shortfall > 0 {
        system_program::transfer(
            CpiContext::new(
                system_program::ID,
                Transfer {
                    from: ctx.accounts.owner.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                },
            ),
            shortfall,
        )?;
    }

    emit!(VaultCreated {
        owner: ctx.accounts.owner.key(),
        agent,
        per_payment_cap,
        daily_cap,
        window_seconds,
    });
    Ok(())
}

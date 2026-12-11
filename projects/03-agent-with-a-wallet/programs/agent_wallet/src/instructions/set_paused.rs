use anchor_lang::prelude::*;

use crate::{constants::*, events::PausedChanged, state::Rules};

#[derive(Accounts)]
pub struct SetPaused<'info> {
    pub owner: Signer<'info>,
    #[account(
        mut,
        seeds = [RULES_SEED, owner.key().as_ref()],
        bump = rules.bump,
        has_one = owner
    )]
    pub rules: Account<'info, Rules>,
}

pub fn handle_set_paused(ctx: Context<SetPaused>, paused: bool) -> Result<()> {
    let rules = &mut ctx.accounts.rules;
    rules.paused = paused;

    emit!(PausedChanged {
        owner: rules.owner,
        paused,
    });
    Ok(())
}

use anchor_lang::prelude::*;

use crate::{constants::*, events::VaultClosed, state::Rules, vault::transfer_out};

#[derive(Accounts)]
pub struct Close<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    // `close = owner` makes Anchor send this account's rent to the owner and
    // erase the account once the handler has finished.
    #[account(
        mut,
        close = owner,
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

pub fn handle_close(ctx: Context<Close>) -> Result<()> {
    // The one place the vault may go below its rent minimum: all the way to
    // zero, which the network treats as "this account no longer exists".
    let everything = ctx.accounts.vault.lamports();
    let rules = &ctx.accounts.rules;
    if everything > 0 {
        transfer_out(
            &ctx.accounts.vault,
            ctx.accounts.owner.to_account_info(),
            &rules.owner,
            rules.vault_bump,
            everything,
        )?;
    }

    emit!(VaultClosed {
        owner: rules.owner,
        returned_lamports: everything,
    });
    Ok(())
}

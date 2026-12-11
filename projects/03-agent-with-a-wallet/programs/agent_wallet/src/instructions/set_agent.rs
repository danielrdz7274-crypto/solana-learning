use anchor_lang::prelude::*;

use crate::{constants::*, events::AgentChanged, state::Rules, vault::vault_address};

#[derive(Accounts)]
pub struct SetAgent<'info> {
    pub owner: Signer<'info>,
    #[account(
        mut,
        seeds = [RULES_SEED, owner.key().as_ref()],
        bump = rules.bump,
        has_one = owner
    )]
    pub rules: Account<'info, Rules>,
}

pub fn handle_set_agent(ctx: Context<SetAgent>, agent: Option<Pubkey>) -> Result<()> {
    let rules = &mut ctx.accounts.rules;
    let vault = vault_address(&rules.owner, rules.vault_bump)?;
    Rules::validate_agent(agent, &vault, &rules.key(), &rules.sellers)?;

    // Takes effect at once: the old key is refused from the next transaction.
    rules.agent = agent;

    emit!(AgentChanged {
        owner: rules.owner,
        agent,
    });
    Ok(())
}

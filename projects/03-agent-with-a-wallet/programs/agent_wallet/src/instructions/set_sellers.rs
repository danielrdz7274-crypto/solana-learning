use anchor_lang::prelude::*;

use crate::{
    constants::*, error::AgentWalletError, events::SellersChanged, state::Rules,
    vault::vault_address,
};

#[derive(Accounts)]
pub struct SetSellers<'info> {
    pub owner: Signer<'info>,
    #[account(
        mut,
        seeds = [RULES_SEED, owner.key().as_ref()],
        bump = rules.bump,
        has_one = owner
    )]
    pub rules: Account<'info, Rules>,
}

pub fn handle_set_sellers(ctx: Context<SetSellers>, sellers: Vec<Pubkey>) -> Result<()> {
    require!(
        sellers.len() <= MAX_SELLERS,
        AgentWalletError::TooManySellers
    );
    for (i, seller) in sellers.iter().enumerate() {
        require!(
            !sellers[..i].contains(seller),
            AgentWalletError::DuplicateSeller
        );
    }
    let count = u8::try_from(sellers.len()).map_err(|_| AgentWalletError::MathOverflow)?;

    // Three addresses can never be sellers. A payment to the vault moves
    // nothing but still uses up budget. A payment to Rules puts SOL where only
    // `close` can get it back. And if the agent key were a seller, a stolen
    // agent key could pay itself.
    let rules = &mut ctx.accounts.rules;
    let vault = vault_address(&rules.owner, rules.vault_bump)?;
    let rules_key = rules.key();
    for seller in sellers.iter() {
        require!(
            *seller != vault && *seller != rules_key && Some(*seller) != rules.agent,
            AgentWalletError::SellerNotAllowed
        );
    }

    rules.sellers = sellers;

    emit!(SellersChanged {
        owner: rules.owner,
        count,
    });
    Ok(())
}

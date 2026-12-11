use anchor_lang::prelude::*;

use crate::{constants::*, events::RulesChanged, state::Rules};

#[derive(Accounts)]
pub struct SetRules<'info> {
    pub owner: Signer<'info>,
    // The owner check, used by every owner-only instruction: the Rules address
    // must be the one derived from the signer's own address, and the owner
    // stored inside it must be the signer.
    #[account(
        mut,
        seeds = [RULES_SEED, owner.key().as_ref()],
        bump = rules.bump,
        has_one = owner
    )]
    pub rules: Account<'info, Rules>,
}

pub fn handle_set_rules(
    ctx: Context<SetRules>,
    per_payment_cap: u64,
    daily_cap: u64,
    window_seconds: i64,
) -> Result<()> {
    Rules::validate_limits(per_payment_cap, daily_cap, window_seconds)?;

    // First drop the payments that have already expired under the OLD window.
    // Expiry is otherwise applied only inside `pay`, so without this step a
    // longer window would bring back payments that had expired but were not
    // yet cleared, and the result would depend on whether the agent happened
    // to pay in between. Payments that still count are kept: if a rule change
    // wiped them, it would hand the agent a fresh budget.
    let rules = &mut ctx.accounts.rules;
    let now = Clock::get()?.unix_timestamp;
    rules.clear_expired_and_sum(now)?;

    rules.per_payment_cap = per_payment_cap;
    rules.daily_cap = daily_cap;
    rules.window_seconds = window_seconds;

    emit!(RulesChanged {
        owner: rules.owner,
        per_payment_cap,
        daily_cap,
        window_seconds,
    });
    Ok(())
}

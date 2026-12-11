use anchor_lang::prelude::*;

// Seeds are the fixed words the program mixes with the owner's address to
// derive its two accounts. Same owner in, same addresses out, every time.
#[constant]
pub const RULES_SEED: &[u8] = b"rules";

#[constant]
pub const VAULT_SEED: &[u8] = b"vault";

// Both lists live inside the Rules account, and an account's size is fixed
// when it is created, so both need a hard maximum.
// (No #[constant] here: these are `usize` because Rust sizes arrays with it,
// and the IDL that #[constant] exports to has no such type.)
pub const MAX_SELLERS: usize = 8;

pub const MAX_PAYMENTS_PER_WINDOW: usize = 16;

// A window shorter than a minute would make the daily cap meaningless.
#[constant]
pub const MIN_WINDOW_SECONDS: i64 = 60;

// 30 days. A sanity limit, not a business rule.
#[constant]
pub const MAX_WINDOW_SECONDS: i64 = 2_592_000;

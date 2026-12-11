use anchor_lang::prelude::*;

// Anchor numbers these from 6000 in the order written here, and clients match
// on the number. Add new errors at the end; never reorder.
#[error_code]
pub enum AgentWalletError {
    #[msg("Only the agent key set by the owner can pay")]
    NotTheAgent,
    #[msg("Payments are paused")]
    Paused,
    #[msg("The amount must be greater than zero")]
    ZeroAmount,
    #[msg("The amount is over the per-payment cap")]
    OverPerPaymentCap,
    #[msg("This payment would go over the daily cap")]
    DailyCapReached,
    #[msg("The seller is not on the approved list")]
    SellerNotApproved,
    #[msg("Too many payments inside one window")]
    TooManyPayments,
    #[msg("The vault must keep its rent minimum")]
    InsufficientVaultFunds,
    #[msg("Caps must be above zero, and the daily cap cannot be below the per-payment cap")]
    InvalidCaps,
    #[msg("The window must be between 60 seconds and 30 days")]
    InvalidWindow,
    #[msg("At most 8 sellers can be approved")]
    TooManySellers,
    #[msg("The same seller is listed twice")]
    DuplicateSeller,
    #[msg("Arithmetic overflow")]
    MathOverflow,
    #[msg("The vault, the Rules account and the agent key cannot be approved sellers")]
    SellerNotAllowed,
    #[msg("The agent key cannot be the vault, the Rules account or an approved seller")]
    AgentNotAllowed,
}

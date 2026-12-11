use anchor_lang::{
    prelude::*,
    system_program::{self, Transfer},
};

use crate::constants::VAULT_SEED;

/// The least the vault may hold. Solana requires every account to keep a
/// minimum balance ("rent") or be exactly empty, so a payment that left the
/// vault in between would be rejected by the network anyway. Checking here
/// gives a clear error instead.
pub fn rent_floor() -> Result<u64> {
    Ok(Rent::get()?.minimum_balance(0))
}

/// The vault's address, re-derived from the owner and the bump stored in
/// `Rules`. For instructions that need to compare an address with the vault
/// without asking the caller to pass the vault account in.
pub fn vault_address(owner: &Pubkey, vault_bump: u8) -> Result<Pubkey> {
    Pubkey::create_program_address(&[VAULT_SEED, owner.as_ref(), &[vault_bump]], &crate::ID)
        .map_err(|_| error!(anchor_lang::error::ErrorCode::ConstraintSeeds))
}

/// Moves SOL out of the vault with a normal System Program transfer.
///
/// The vault has no private key, so nobody can sign for it. Instead the
/// program hands the System Program the vault's seeds, which proves the
/// request comes from the program that derived the address. This is also why
/// the vault stores no data: the System Program refuses to transfer out of an
/// account that does.
pub fn transfer_out<'info>(
    vault: &SystemAccount<'info>,
    to: AccountInfo<'info>,
    owner: &Pubkey,
    vault_bump: u8,
    lamports: u64,
) -> Result<()> {
    let bump = [vault_bump];
    let seeds: &[&[u8]] = &[VAULT_SEED, owner.as_ref(), &bump];
    system_program::transfer(
        CpiContext::new_with_signer(
            system_program::ID,
            Transfer {
                from: vault.to_account_info(),
                to,
            },
            &[seeds],
        ),
        lamports,
    )
}

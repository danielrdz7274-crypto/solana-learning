# Build log
_One line per meaningful step, including what broke. Newest at the bottom. Format: `YYYY-MM-DD · stage · what happened`._

- 2026-12-06 · A·01 · Set up a dev wallet: separate browser profile, Phantom in devnet mode, Accounts 1 and 2.
- 2026-12-06 · A·01 · No devnet SOL yet: the official faucet requires GitHub sign-in and rejected the account for "too few public repos" (had 0); solfaucet.com is closed (error 410). See `references/devnet-sol.md`.
- 2026-12-06 · A·02 · Wrote code-wallet, balance and send scripts with `@solana/kit` 8.6. Balance works; a signed send was dry-run on devnet and rejected only for no SOL. Fixed a Windows crash in the no-funds path.
- 2026-12-06 · — · Made the repo public (repo #1), then restructured it as an ICM workspace: stages, references, one folder per project.
- 2026-12-07 · A·01 · Retried faucet.solana.com with a public repo and it worked. Request 1 funded Phantom Account 1; request 2 funded the code wallet, which shows 1 SOL on-chain. The live page now calls GitHub sign-in optional; on 2026-12-06 it was required.
- 2026-12-07 · — · Public-repo hardening: the first commits showed a personal email, so history was rewritten to the GitHub noreply address (dates and files unchanged) and force-pushed. Added a pre-commit check that blocks key files and real Solana private keys, tested with a throwaway key: it blocked the key and let a signature through.
- 2026-12-07 · A·01 · First transaction: 0.5 SOL from Phantom Account 1 to Account 2, success, finalized (signature in `setup-notes.md`). The fee was 0.000079934 SOL because Phantom adds a priority fee on its own. Solscan shows a dollar value from the mainnet price; devnet SOL has none.
- 2026-12-07 · A·02 · First real send from code: 0.1 SOL from the code wallet to Phantom Account 2, success, fee 0.000005 SOL (16× less than Phantom's send, which adds a priority fee). The balance was 0.899995, as predicted. Slip: the first try ran from the repo root and npm couldn't find `package.json`. Also fixed this stage's key check, which always flagged `new-wallet.js`.
- 2026-12-07 · B·02 · First post, on X: the starting post plus the fee comparison (Phantom 0.00008 vs script 0.000005), with 2 screenshots. Link in `posted.md`. Dropped the old "ask for SOL" draft as no longer needed.
- 2026-12-07 · B·02 · Same post on LinkedIn, framed as "AI and blockchain". New standing rule in `_config/voice.md`: say "crypto" on X and "blockchain" on LinkedIn.

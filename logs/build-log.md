# Build log
_One line per meaningful step, including what broke. Newest at the bottom. Format: `YYYY-MM-DD · stage · what happened`._

- 2026-12-06 · A·01 · Set up a dev wallet: separate browser profile, Phantom in devnet mode, Accounts 1 and 2.
- 2026-12-06 · A·01 · No devnet SOL yet: the official faucet requires GitHub sign-in and rejected the account for "too few public repos" (had 0); solfaucet.com is closed (error 410). See `references/devnet-sol.md`.
- 2026-12-06 · A·02 · Wrote code-wallet, balance and send scripts with `@solana/kit` 8.6. Balance works; a signed send was dry-run on devnet and rejected only for no SOL. Fixed a Windows crash in the no-funds path.
- 2026-12-06 · — · Made the repo public (repo #1), then restructured it as an ICM workspace: stages, references, one folder per project.
- 2026-12-07 · A·01 · Retried faucet.solana.com with a public repo and it worked. Request 1 funded Phantom Account 1; request 2 funded the code wallet, which shows 1 SOL on-chain. The live page now calls GitHub sign-in optional; on 2026-12-06 it was required.
- 2026-12-07 · — · Public-repo hardening: the first commits showed a personal email, so history was rewritten to the GitHub noreply address (dates and files unchanged) and force-pushed. Added a pre-commit check that blocks key files and real Solana private keys, tested with a throwaway key: it blocked the key and let a signature through.

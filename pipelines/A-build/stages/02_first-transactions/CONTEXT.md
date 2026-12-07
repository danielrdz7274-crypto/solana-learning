# A·02 — First transactions · Status: 🟡 IN PROGRESS (first real send done 2026-12-07; post pending)

## Purpose
Talk to Solana from code: make a wallet, read a balance, send SOL, and prove it on Explorer.

## Inputs
| File | Layer | Why |
|---|---|---|
| `references/kit-cheatsheet.md` | L3 | Verified `@solana/kit` 8.x patterns and gotchas |
| `references/safety.md` | L3 | Key rules for code wallets |
| `projects/01-devnet-basics/` | L4 | The code |
| `output/results.md` | L4 | What's been run so far |

## Process
- [x] `npm run new-wallet`: code wallet created; refuses to overwrite
- [x] `npm run balance`: works for the code wallet and for any address
- [x] `npm run send`: the no-funds path stops cleanly; a signed transaction was dry-run on devnet (rejected only for no SOL)
- [x] Fund the code wallet `9Bwo…gjQk` (2026-12-07: funded straight from the faucet's second request, not from Phantom)
- [x] `npm run send -- <Phantom address> 0.1` → record the signature and Explorer link in `output/results.md` (run it from inside `projects/01-devnet-basics/`)
- [ ] Hand off to B·02: a "first transaction from code" post

## Outputs
- `projects/01-devnet-basics/`: the code
- `output/results.md`: runs, signatures, Explorer links

## Verify
- [x] The send shows ✅ on Explorer (Devnet)
- [x] `node .githooks/check-secrets.mjs --all` (from the repo root) reports no key files or private keys. (Replaced `git ls-files | grep -i wallet`, which always flagged the harmless `new-wallet.js`.)
- [x] `logs/build-log.md` has the entry

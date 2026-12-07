# A·02 — First transactions · Status: 🟡 IN PROGRESS (code built; real send untested)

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
- [ ] Fund the code wallet: send devnet SOL from Phantom to `9Bwo…gjQk`
- [ ] `npm run send -- <Phantom address> 0.1` → record the signature and Explorer link in `output/results.md`
- [ ] Hand off to B·02: a "first transaction from code" post

## Outputs
- `projects/01-devnet-basics/`: the code
- `output/results.md`: runs, signatures, Explorer links

## Verify
- [ ] The send shows ✅ on Explorer (Devnet)
- [ ] `git ls-files | grep -i wallet` prints nothing
- [ ] `logs/build-log.md` has the entry

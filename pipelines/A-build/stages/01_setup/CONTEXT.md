# A·01 — Setup · Status: 🟡 IN PROGRESS (devnet SOL received 2026-12-07)

## Purpose
A safe dev environment: a dev-only wallet on devnet, some devnet SOL, and the tools to build.

## Inputs
| File | Layer | Why |
|---|---|---|
| `references/safety.md` | L3 | Wallet and key rules |
| `references/devnet-sol.md` | L3 | How to get devnet SOL (and what didn't work) |
| `references/solana-basics.md` | L3 | Words and concepts |
| `output/setup-notes.md` | L4 | What's already set up |

## Process
- [x] Separate browser profile for dev (not signed in to sync)
- [x] Phantom from the official site; new dev-only wallet; recovery phrase on paper only
- [x] Phantom Testnet Mode → **Solana Devnet** (not Testnet)
- [x] Account 1 and Account 2 in Phantom
- [x] Node.js 24, git, GitHub CLI
- [x] Get devnet SOL into Account 1 (official faucet worked on 2026-12-07 after the repo went public; the second request funded the code wallet)
- [x] Send 0.5 SOL Account 1 → Account 2 in Phantom; find it on Explorer (Devnet); screenshot for a post (2026-12-07, signature in `output/setup-notes.md`)
- [ ] Connect Claude Code to Solana's official AI tools: follow solana.com/docs/tools/ai (the page was rate-limited on 2026-12-06; read it live, don't guess the commands)
- [ ] Later, before local program work in A·03: WSL + Solana CLI + Anchor via solana.com/docs/intro/installation

## Outputs
- `output/setup-notes.md`: what's installed, public addresses, dates

## Verify
- [ ] No seed phrase or key anywhere in the repo
- [x] Explorer (Devnet) shows the Account 1 → Account 2 transaction
- [ ] `setup-notes.md` updated

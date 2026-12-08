# A·01 — Setup · Status: ✅ DONE (2026-12-07)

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
- [x] Connect Claude Code to Solana's official AI tools (2026-12-07). The right page is **"Build with AI agents"** (solana.com/docs/intro/coding-with-agents); `tools/ai` covers agents that hold a wallet, which is a different topic. Done: `.mcp.json` → `solana-mcp-server` (https://mcp.solana.com/mcp), plus the official skill copied to `.claude/skills/solana-dev/`. Details in `output/setup-notes.md`.
- [→] WSL + Solana CLI + Anchor: moved to A·03 step 2, where it's first needed.

## Outputs
- `output/setup-notes.md`: what's installed, public addresses, dates

## Verify
- [ ] No seed phrase or key anywhere in the repo
- [x] Explorer (Devnet) shows the Account 1 → Account 2 transaction
- [ ] `setup-notes.md` updated

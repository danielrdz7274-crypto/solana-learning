# CONTEXT.md — Layer 1: Where do I go?

_Last updated: 2026-12-06 (repo made public; restructured as an ICM workspace). Update this board at the end of every stage step._

## Next 3 actions
1. **Get devnet SOL** into the Phantom dev wallet: post the ask (draft in `pipelines/B-public/stages/02_posts/output/drafts/`), or retry the official faucet now that there's a public repo. See `references/devnet-sol.md`.
2. **Finish step 1:** send 0.5 SOL Phantom Account 1 → Account 2, find it on Explorer, screenshot it.
3. **First send from code:** fund the code wallet, then `npm run send` in `projects/01-devnet-basics/`.

## Status board

### Pipeline A — Build (learn by shipping)
| Stage | Status | Next action |
|---|---|---|
| 01_setup | 🟡 IN PROGRESS (blocked: no devnet SOL) | Get devnet SOL; Phantom-to-Phantom send; connect Claude Code to Solana's AI tools |
| 02_first-transactions | 🟡 IN PROGRESS (code built, real send untested) | Fund the code wallet, run the first real send, record the signature |
| 03_first-program | ⬜ NOT STARTED | Official Quick Start in Solana Playground |
| 04_first-project | ⬜ NOT STARTED | Pick one idea from `output/ideas.md` |
| 05_compete | ⬜ NOT STARTED | Watch the Agentic Payments hackathon; re-check opportunities before picking one |

### Pipeline B — Public (the billboard that points to the warehouse)
| Stage | Status | Next action |
|---|---|---|
| 01_profiles | ⬜ NOT STARTED | X bio + GitHub link; pin this repo on GitHub |
| 02_posts | 🟡 IN PROGRESS | Day 1 draft ready; owner posts it |

## Routing — what are you trying to do?
| If the task is… | Go to |
|---|---|
| Wallet, devnet SOL, installing tools | `pipelines/A-build/stages/01_setup/CONTEXT.md` |
| Run or change the wallet/balance/send scripts | `pipelines/A-build/stages/02_first-transactions/CONTEXT.md` |
| Write and deploy an on-chain program | `pipelines/A-build/stages/03_first-program/CONTEXT.md` |
| Pick or build a real project | `pipelines/A-build/stages/04_first-project/CONTEXT.md` |
| Check a hackathon or bounty | `pipelines/A-build/stages/05_compete/CONTEXT.md` |
| Profiles (X, GitHub, LinkedIn) | `pipelines/B-public/stages/01_profiles/CONTEXT.md` |
| Draft a post | `pipelines/B-public/stages/02_posts/CONTEXT.md` |
| "Explain Solana like I'm new" | `references/solana-basics.md` |
| Something keeps getting corrected | `logs/edit-source.md` |

# CONTEXT.md — Layer 1: Where do I go?

_Last updated: 2026-12-10 (A·04: "an agent with a wallet", phase 1 of 5 done: the program and 52 tests, audited twice and verified, not deployed yet. Scope: the program plus attack replays, then a real AI and one screen; shown in a video. SOL on devnet. The research is in `pipelines/A-build/stages/04_first-project/output/`). Update this board at the end of every stage step._

## Next 3 actions
1. **A·04 phase 2:** deploy the program to devnet and build the owner page. First the owner moves the Playground wallet's SOL to the WSL wallet (the deploy needs about 0.5–0.7 SOL). Plan: `pipelines/A-build/stages/04_first-project/output/plan-agent-with-a-wallet.md`.
2. **B·01 profiles:** add the GitHub repo link to the X bio and pin the repo on GitHub.
3. **B·02 post:** the first real project (A·04), once there's a demo.

## Status board

### Pipeline A — Build (learn by shipping)
| Stage | Status | Next action |
|---|---|---|
| 01_setup | ✅ DONE (2026-12-07) | (WSL + Solana CLI moved to A·03 step 2) |
| 02_first-transactions | 🟡 IN PROGRESS (first real send done; post pending) | Hand off to B·02: the "first transaction from code" post |
| 03_first-program | ✅ DONE (2026-12-08) | None (post skipped by the owner's choice) |
| 04_first-project | 🟡 IN PROGRESS ("an agent with a wallet": phase 1 of 5 done 2026-12-10, program + 52 tests, audited) | Phase 2: deploy to devnet + owner page |
| 05_compete | ⬜ NOT STARTED | Watch the Agentic Payments hackathon; re-check opportunities before picking one |

### Pipeline B — Public (the billboard that points to the warehouse)
| Stage | Status | Next action |
|---|---|---|
| 01_profiles | ⬜ NOT STARTED | X bio + GitHub link; pin this repo on GitHub |
| 02_posts | 🟡 IN PROGRESS (first post live on X, 2026-12-07) | Next post: the first real project (A·04), once it has a demo |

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

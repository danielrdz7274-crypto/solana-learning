# CONTEXT.md — Layer 1: Where do I go?

_Last updated: 2026-12-08 (A·03 **done**: the counter program on devnet, `HVNL85dui272LRjV1mKmyaMMHFs8VhiJ4iRy7XKBd1fa`, is now called from a one-page web app. Phantom created the counter and pressed +1, count 1/10). Update this board at the end of every stage step._

## Next 3 actions
1. **B·02 post:** "my first Solana program, deployed and called from the browser", with what broke (Playground blocked by SIMD-0500, the 42-minute build, the dev-server crash). Receipts are in `pipelines/A-build/stages/03_first-program/output/notes.md`.
2. **B·01 profiles:** add the GitHub repo link to the X bio and pin the repo on GitHub.
3. **A·04:** pick one idea from `output/ideas.md`.

## Status board

### Pipeline A — Build (learn by shipping)
| Stage | Status | Next action |
|---|---|---|
| 01_setup | ✅ DONE (2026-12-07) | (WSL + Solana CLI moved to A·03 step 2) |
| 02_first-transactions | 🟡 IN PROGRESS (first real send done; post pending) | Hand off to B·02: the "first transaction from code" post |
| 03_first-program | ✅ DONE (2026-12-08) | Hand off to B·02: the "first program" post |
| 04_first-project | ⬜ NOT STARTED | Pick one idea from `output/ideas.md` |
| 05_compete | ⬜ NOT STARTED | Watch the Agentic Payments hackathon; re-check opportunities before picking one |

### Pipeline B — Public (the billboard that points to the warehouse)
| Stage | Status | Next action |
|---|---|---|
| 01_profiles | ⬜ NOT STARTED | X bio + GitHub link; pin this repo on GitHub |
| 02_posts | 🟡 IN PROGRESS (first post live on X, 2026-12-07) | Next post: the first program, deployed and called from the browser (A·03 done) |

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

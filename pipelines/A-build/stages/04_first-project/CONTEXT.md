# A·04 — First real project · Status: 🟡 IN PROGRESS (2026-12-14: step 3, the build: phase 4 of 5 done. Claude Haiku shopped through the vault on devnet: it ignored the hidden instruction, and the vault refused the overcharge. The owner saw both on the page's live feed, read from devnet. Next: phase 5, the README, the video and the wrap-up. Plan: `output/plan-agent-with-a-wallet.md`)

## Purpose
One small, real thing another person could use, shipped with a demo and posted.

## Inputs
| File | Layer | Why |
|---|---|---|
| `_config/goals.md` | L3 | What counts, what doesn't |
| `output/ideas.md` | L4 | The idea backlog |
| `references/opportunity-vetting.md` | L3 | Only if aiming the project at a bounty or hackathon |

## Process
1. Pick one idea from `output/ideas.md` that fits about two weeks of evenings.
2. Write a one-paragraph spec → `output/spec-<name>.md`: who it's for, what it does, what "done" looks like.
3. Build it in `projects/03-<name>/`.
4. Ship a demo: a live link or a 30–60 second video.
5. Hand off to B·02 for the "shipped" post.

## Outputs
- `output/ideas.md` (backlog), `output/spec-<name>.md`, `output/plan-<name>.md` (build plan, by phase)
- `output/research_notes/<title>/` and `output/reports/<title>.md`: research before the spec (optional, dated and sourced)
- `projects/03-<name>/`

## Verify
- [ ] Someone else can run or use it from the README alone
- [ ] Demo link works
- [ ] Any outside data (fees, prices) is cited with a date
- [ ] Posted

# A·04 — First real project · Status: ✅ DONE (2026-12-15)

## Purpose
One small, real thing another person could use, shipped with a demo and posted.

**This round:** "an agent with a wallet", now in its own repo: [danielrdz7274-crypto/agent-with-a-wallet](https://github.com/danielrdz7274-crypto/agent-with-a-wallet) (`projects/03-agent-with-a-wallet/` keeps a stub). Where it stands: the status board in `CONTEXT.md`, then the step tables in the plan.

## Inputs
Load the rows for the current step only.

| File | Layer | When | Why |
|---|---|---|---|
| `_config/goals.md` | L3 | Always | What counts, what doesn't |
| `references/safety.md` | L3 | Always | Agent keys, the API key, devnet only |
| `output/ideas.md` | L4 | Step 1 | The idea backlog |
| `references/opportunity-vetting.md` | L3 | Step 1, only if aiming at a bounty or hackathon | The checklist |
| `output/spec-agent-with-a-wallet.md` | L4 | Steps 3–5 | What "done" means |
| `output/plan-agent-with-a-wallet.md` | L4 | Steps 3–5 | The phases, each step's state, the owner's decisions, the video's shot list |
| [`DESIGN.md`](https://github.com/danielrdz7274-crypto/agent-with-a-wallet/blob/main/DESIGN.md) in the project repo | L4 | Step 3, program work | The program's rules, as built |
| [`README.md`](https://github.com/danielrdz7274-crypto/agent-with-a-wallet#readme) in the project repo | L4 | Steps 4–5 | The public face: what it does, how to run it, the receipts |
| `output/phase<N>/` | L4 | The current phase's folder only | Its audits and run reports |
| `_config/voice.md` | L3 | Steps 4–5 | How captions, READMEs and posts sound |

Not loaded by default: `output/research_notes/` and `output/reports/` (the spec already digests them) and earlier phases' folders. Open one only when a question needs it.

## Process
- [x] 1. Pick one idea from `output/ideas.md` that fits about two weeks of evenings. If it's new ground, research it first → `output/research_notes/<title>/` and `output/reports/<title>.md`.
- [x] 2. Write the spec → `output/spec-<name>.md`: who it's for, what it does, what "done" looks like. If the build is more than a few evenings, add a plan by phase → `output/plan-<name>.md`.
- [x] 3. Build it in `projects/03-<name>/`, one phase per session. Each phase's audits and run reports → `output/phase<N>/`.
- [x] 4. Ship a demo: a live link or a 30–60 second video. The video's raw files stay outside the repo. A project ready for strangers moves to its own public repo with its history, and a stub README stays in `projects/03-<name>/` (D11).
- [x] 5. Hand off to B·02 for the "shipped" post.

## Outputs
- `output/ideas.md`: the backlog
- `output/research_notes/<title>/`, `output/reports/<title>.md`: research before the spec, dated and sourced
- `output/spec-<name>.md`, `output/plan-<name>.md`
- `output/phase<N>/`: each phase's audits, verifications and run reports
- `projects/03-<name>/`, then its own repo (D11)

## Verify
- [ ] Someone else can run or use it from the README alone (the 2026-12-14 cold read covered the offline steps; the Phantom track hasn't had an outside run. Left open at the close, 2026-12-15)
- [x] Demo link works (checked 2026-12-15: the repo, and both posts load publicly with the video)
- [x] Any outside data (fees, prices) is cited with a date (README: competitors' source read 2026-12-14, faucet limit checked 2026-12-14, the AI run's cost)
- [x] Posted (X and LinkedIn, 2026-12-15: `pipelines/B-public/stages/02_posts/output/posted.md`)

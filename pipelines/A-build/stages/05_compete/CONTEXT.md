# A·05 — Compete · Status: ⬜ NOT STARTED

## Purpose
Enter one hackathon or bounty with real code, for prizes, feedback and people who notice.

## Inputs
| File | Layer | Why |
|---|---|---|
| `references/opportunities.md` | L3 | Where to look + the last snapshot (goes stale) |
| `references/opportunity-vetting.md` | L3 | The checklist |
| `_config/constraints.md` | L3 | No own money without an explicit OK |

## Process
1. Refresh: check the live pages in `opportunities.md`. Snapshots go stale; update the file with today's date.
2. Vet each candidate with the checklist → `output/<YYYY-MM-DD>_<name>/vetting.md` with a verdict: Go / Skip / Watch.
3. Confirm eligibility (region, humans vs. agents) on the live page.
4. For a Go: plan backward from the deadline (in local time; Superteam uses UTC), build in `projects/NN-<name>/`, submit.
5. Record the submission link → `output/<YYYY-MM-DD>_<name>/submission.md`.

## Outputs
- `output/<YYYY-MM-DD>_<name>/vetting.md`, `submission.md`

## Verify
- [ ] Checklist filled from the full brief, not the title
- [ ] Eligibility confirmed on the live page
- [ ] Submission link recorded; build log updated

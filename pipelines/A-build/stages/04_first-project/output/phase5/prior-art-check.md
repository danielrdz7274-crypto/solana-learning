# Prior-art check: Swig, Squads and Subscriptions (2026-12-14)

_Phase 5, step 1. The spec asked, before any post: do Swig and the Subscriptions program have a per-payment cap or a rolling window? Squads is added because the README names it. I read the source of each program at the commit below. I ran nothing from those repos._

## The short answer

All three ship spending limits, and all three are audited. **None of them has a cap on a single payment, and none uses a rolling window.** Each one keeps a single "spent so far" counter that resets to zero when a period ends.

Analogy: a reset window is a phone plan whose data refills on the 1st of the month. Use it all on the 31st and you get a full refill the next morning. A rolling window is "no more than X in any 30 days", counted backwards from right now, so there's no refill to time.

| | Swig | Squads v4 | Subscriptions & Allowances | This project |
|---|---|---|---|---|
| Who makes it | Anagram | Squads | Solana Foundation | A learning project |
| Cap on one payment | No | No | No | **Yes** |
| Cap over time | Yes, per window counted in slots | Yes: one-time, a day, a week or a month | Yes, any period length in seconds | Yes, any window from 60 s to 30 days |
| How the window works | Resets when the window has passed | Resets when the period has passed | Resets at each period boundary | **Rolling: adds up the payments still inside the window** |
| Approved payees | Yes: once a role has any per-payee SOL limit, other payees are refused | Yes: an optional `destinations` list | Only on subscription plans, not on fixed or recurring delegations | Yes, up to 8 |
| Native SOL | Yes | Yes | Tokens only (SPL and Token-2022); the source never mentions the native mint | Yes, only SOL |
| Audited | Yes: Accretion (2025), Halborn (2026) | Yes: Certora, Neodyme, OtterSec, Trail of Bits | Yes: Cantina, three reports, latest 2026-07-30 | **No** |
| License | AGPL-3.0 | AGPL-3.0 | MIT | MIT (planned for the new repo) |

## What a reset window allows

Spend the whole cap just before the reset, then the whole cap again just after it. That's **two caps in a few seconds**. Each program's own logic allows it:

- **Swig, `SolRecurringLimit::run`:** when `current_slot - last_reset > window`, it refills `current_amount` to the full `recurring_amount` and moves `last_reset` to the start of the current window. ([source](https://github.com/anagrambuild/swig-wallet/blob/c64127837995818ef5d1e161bbc367391a1b5765/state/src/action/sol_recurring_limit.rs#L44))
- **Squads v4, `spending_limit_use`:** "Reset `spending_limit.remaining_amount` if the `spending_limit.period` has passed", then moves `last_reset` forward by whole periods. ([source](https://github.com/Squads-Protocol/v4/blob/8c41b259aea113d2160f2581498262e32c440dba/programs/squads_multisig_program/src/instructions/spending_limit_use.rs#L148))
- **Subscriptions, `validate_recurring_transfer`:** when a period has passed, it moves `current_period_start_ts` forward by whole periods and sets `amount_pulled_in_period = 0`. The state's own comment: "the period start is advanced and the pulled amount resets to zero." ([source](https://github.com/solana-program/subscriptions/blob/beeccd44976caeb1c3df940d48cda1e4e206da6b/program/src/instructions/helpers/transfer_validation.rs#L48))

This project's row 8 tested that exact move on devnet (2026-12-14): three 0.01 SOL payments just before a "reset" moment, then a try just after it. The try was refused with `DailyCapReached`, because the rolling window still counted the earlier payments.

## The fair framing

- **Not "mine is better".** Theirs are audited, run on mainnet and do far more (multisig, sessions, token support, subscriptions). Mine is unaudited and devnet only.
- **What a reset window wins:** it stores one number, so any number of payments fit in a period. Mine stores the last 16 payments, so it allows **at most 16 payments per window**. That's the price of rolling.
- **What the per-payment cap adds:** it stops one big mistake at once, such as the 1,000× unit slip (row 2) or a scam priced high (row 3). With only a period cap, that mistake can still spend the whole period's cap in one payment.
- **One-line version for a post:** "Squads, Swig and the Solana Foundation already ship audited spending limits. Mine is a from-scratch rebuild that adds two things I didn't find in their source: a cap on each payment, and a window that doesn't reset."

## The SOL price, for any dollar figure

| Source | SOL/USD | Read at |
|---|---|---|
| CoinGecko `simple/price` | $55.43 | 2026-12-14 22:40 UTC (its `last_updated_at`: 1797288036) |
| Coinbase spot `SOL-USD` | $55.435 | 2026-12-14 22:40 UTC |

Pyth's public price service (Hermes) answered HTTP 401: it now needs a sign-in, so I didn't use it.

At $55.43, the demo rules are about **$0.55 per payment** (0.01 SOL) and **$1.66 per window** (0.03 SOL). These are devnet SOL with no real value. The dollar figures only show what the same rules would mean on mainnet, on that day. The README and posts keep saying "SOL cap, not dollar cap", because the dollar value moves with the price.

## Sources

Source read at these commits (shallow clones, searched, never built or run):

- Swig: [anagrambuild/swig-wallet @ c641278](https://github.com/anagrambuild/swig-wallet/tree/c64127837995818ef5d1e161bbc367391a1b5765) (2026-11-05). Permission types in `state/src/action/`; the unlisted-payee refusal in `program/src/actions/sign_v2.rs` (`PermissionDeniedMissingPermission` when no per-payee limit matches); audits in `audits/`.
- Squads v4: [Squads-Protocol/v4 @ 8c41b25](https://github.com/Squads-Protocol/v4/tree/8c41b259aea113d2160f2581498262e32c440dba) (2026-12-14). Fields in `state/spending_limit.rs`: `amount`, `period`, `remaining_amount`, `last_reset`, `members`, `destinations` ("If empty, funds can be sent to any address"); audits in `audits/`.
- Subscriptions & Allowances: [solana-program/subscriptions @ beeccd4](https://github.com/solana-program/subscriptions/tree/beeccd44976caeb1c3df940d48cda1e4e206da6b) (2026-12-14). Fields in `program/src/state/recurring_delegation.rs`; the payee list exists only in `state/plan.rs` (`check_destination`); audit status in `audits/AUDIT_STATUS.md` (last updated 2026-07-30).

A search of all three for per-payment or per-transaction limits found nothing. Swig's `ProgramScope` limits use the same reset pattern.

## Limits of this check

- I read the code, not the audit reports, and I didn't test any of these programs.
- An audit covers the commit it names. Each repo has changed since its latest audit.
- "Tokens only" for Subscriptions is an inference: the source never mentions the native mint, and the docs list SPL and Token-2022.

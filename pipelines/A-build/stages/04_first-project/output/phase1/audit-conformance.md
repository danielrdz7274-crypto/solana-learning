# Conformance and test-strength audit: `agent_wallet`

_Independent review, 2026-12-10. Design: `projects/03-agent-with-a-wallet/DESIGN.md`. Code: `programs/agent_wallet/src/`. Tests: `programs/agent_wallet/tests/`._
_Scope: the pre-fix code. After the last run, the mirror's `programs/` and `Anchor.toml` were checked to be identical to the frozen pre-fix snapshot._
_Method: line-by-line read of design vs code; read of every test and the shared helpers; mutation testing in a private mirror (LiteSVM only, no network). Nothing in the repo was changed except this file._

## Baseline

`anchor test` on the unmodified mirror: **40 passed, 0 failed** (test_limits 15, test_owner_controls 15, test_rows 10). The SBF program, the IDL build and the test crate all recompiled (`Compiling agent_wallet` x3).

## Part A: does the code do what the design says?

All line numbers are in `programs/agent_wallet/src/`.

| # | Design statement | Where | Verdict |
|---|---|---|---|
| A1 | `Rules` PDA at `["rules", owner]`, owned by the program | `initialize.rs:18-25` (`init`, seeds), `constants.rs:6`; `Account<Rules>` everywhere (Anchor checks program owner + discriminator) | matches |
| A2 | Vault PDA at `["vault", owner]`, owned by the System Program, no data | `initialize.rs:28-33`, `pay.rs:26-31`, `withdraw.rs:21-26`, `close.rs:19-24` (`SystemAccount`), `constants.rs:9` | matches (nothing ever allocates data at it; nobody else can sign for the PDA) |
| A3 | Pays with a normal System transfer signed with the vault seeds | `vault.rs:23-43` | matches |
| A4 | One vault per owner | `init` + owner in seeds, `initialize.rs:18-24` | matches |
| A5 | `Rules` fields and types (owner, agent `Option<Pubkey>`, paused, per_payment_cap u64, daily_cap u64, window_seconds i64, sellers ≤8, payments 16×{i64,u64}, bump, vault_bump) | `state.rs:12-31`, `state.rs:36-39` | matches, all ten |
| A6 | Constants 8 / 16 / 60 / 2,592,000 | `constants.rs:15,17,21,25` | matches |
| A7 | `initialize`: owner signs; args agent, caps, window; creates Rules; tops vault up; unpaused, no sellers | `initialize.rs:13-15,44-72`, `lib.rs:32-46` | matches |
| A8 | `set_rules`: owner; changes caps + window; never clears payments | `set_rules.rs:6-17,26-33` | matches |
| A9 | `set_sellers`: owner; replaces the list | `set_sellers.rs:6-14,31` | matches |
| A10 | `set_agent`: owner; replaces or removes | `set_agent.rs:6-14,20` | matches |
| A11 | `set_paused`: owner; on/off | `set_paused.rs:6-14,19` | matches |
| A12 | `pay`: agent signs; `amount: u64` | `pay.rs:15`, `lib.rs:80` (any signer accepted by Anchor, agent decided in check 1) | matches |
| A13 | `withdraw`: owner; works while paused | `withdraw.rs:11-28`; no pause check (`withdraw.rs:30-32`) | matches |
| A14 | `close`: owner; sends whole vault to owner; closes Rules, rent back | `close.rs:11-18` (`close = owner`), `close.rs:31-41` | matches |
| A15 | Deposits need no instruction | vault is a plain system account | matches |
| A16 | Validation: `per_payment_cap > 0`, `daily_cap >= per_payment_cap` → `InvalidCaps`; `60 <= window <= 2,592,000` → `InvalidWindow`; used by `initialize` and `set_rules` | `state.rs:43-55` (inclusive range), called at `initialize.rs:44`, `set_rules.rs:26` | matches |
| A17 | `set_sellers`: ≤ 8 → `TooManySellers`; no duplicates → `DuplicateSeller` | `set_sellers.rs:18-27` | matches |
| A18 | `pay` check 1: signer is stored agent → `NotTheAgent`, also for `None` | `pay.rs:48` (`rules.agent == Some(agent)`) | matches |
| A19 | check 2: not paused → `Paused` | `pay.rs:51` | matches |
| A20 | check 3: `amount > 0` → `ZeroAmount` | `pay.rs:55` | matches |
| A21 | check 4: `amount <= per_payment_cap` → `OverPerPaymentCap` | `pay.rs:58-61` | matches |
| A22 | check 5: spent in window + amount `<=` daily_cap → `DailyCapReached` | `pay.rs:65-73` | matches |
| A23 | check 6: seller on the list → `SellerNotApproved` | `pay.rs:76-79` | matches |
| A24 | check 7: free slot → `TooManyPayments` | `pay.rs:82-86` | matches |
| A25 | check 8: vault keeps its floor → `InsufficientVaultFunds` | `pay.rs:89-98` (underflow also maps to this error) | matches |
| A26 | Exact order 1-8 | `pay.rs:48,51,55,58,65-73,76,82,89` | matches |
| A27 | Any failure: nothing moves, Rules unchanged | transaction atomicity; clearing at check 5 is reverted by any later failure | matches |
| A28 | Success: record `{now, amount}` in a free slot, transfer, emit `PaymentMade` (in that order) | `pay.rs:102-122` | matches |
| A29 | `now = Clock::get()?.unix_timestamp` | `pay.rs:65` | matches |
| A30 | Counts while `now - timestamp < window_seconds` (expires at exactly `timestamp + window`) | `state.rs:71-74` | matches |
| A31 | Future timestamp still counts, never expired | `state.rs:74` (negative age is `< window`) | matches |
| A32 | Spent = sum of the amounts that still count | `state.rs:75-77` | matches |
| A33 | Expired slots cleared during `pay`, before the free-slot check | `state.rs:79` via `pay.rs:66`, before `pay.rs:82` | matches |
| A34 | Floor = `Rent::get()?.minimum_balance(0)` | `vault.rs:12-14` | matches |
| A35 | `initialize` moves only the shortfall | `initialize.rs:60-72` | matches (uses `saturating_sub`, see C-1) |
| A36 | `pay` and `withdraw` never go below the floor → `InsufficientVaultFunds` | `pay.rs:89-98`, `withdraw.rs:35-44` | matches |
| A37 | `close` is the only way to empty the vault | `close.rs:31-41` | matches in code; the "only way" half is untested for `pay` (T-1) |
| A38 | 13 errors, in the listed order | `error.rs:6-33` | matches (order pinned by `error_numbers_are_stable`) |
| A39 | Wrong owner rejected by Anchor (`has_one` + seeds) on all six owner-only instructions | `set_rules.rs:11-16`, `set_sellers.rs:8-13`, `set_agent.rs:8-13`, `set_paused.rs:8-13`, `withdraw.rs:15-20`, `close.rs:11-18` | matches (`has_one` is redundant with the seeds, see C-5) |
| A40 | All arithmetic checked; overflow → `MathOverflow` | `pay.rs:67-69`, `state.rs:71-77`, `set_sellers.rs:28`; release `overflow-checks = true` in workspace `Cargo.toml` | matches, one `saturating_sub` (C-1); `checked_sub` on vault balances maps to `InsufficientVaultFunds`, which is the right error |
| A41 | Events and fields: `PaymentMade`, `RulesChanged`, `SellersChanged`, `AgentChanged`, `PausedChanged`, `Withdrawn` | `events.rs:6-53`; emitted at `pay.rs:115`, `set_rules.rs:35`, `set_sellers.rs:33`, `set_agent.rs:22`, `set_paused.rs:21`, `withdraw.rs:55` | matches (field types not in design: `count: u8`, `agent: Option<Pubkey>` in `AgentChanged`) |

**Verdict for Part A: the code matches the design on every statement.** No critical, high or medium differences. The findings below are small things the design does not say.

### Things the code does that the design does not mention

- Validation order inside one instruction: `InvalidCaps` before `InvalidWindow` (`state.rs:48-53`) and `TooManySellers` before `DuplicateSeller` (`set_sellers.rs:18-27`). Both are pinned by tests.
- `withdraw` accepts `amount = 0` and emits `Withdrawn { amount: 0 }`.
- `initialize` and `close` emit no event.
- `pay` re-derives `Rules` from the owner stored inside it (`pay.rs:20-25`) and the vault from that owner, so one owner's rules can't be paired with another owner's vault. This is in line with the design's intent.

### Part A findings

| ID | Severity | Where | What differs | Why it matters | Suggested fix | Status |
|---|---|---|---|---|---|---|
| C-1 | info | `initialize.rs:60` | `saturating_sub`, not checked arithmetic, against "All arithmetic is checked" | None in effect: a shortfall below zero means "nothing to top up", which is what saturating gives | Leave the code; reword the design to "checked, or saturating where a floor at zero is meant" | CONFIRMED (read) |
| C-2 | low | `withdraw.rs:32-58` | `withdraw(0)` succeeds and emits `Withdrawn { amount: 0 }`. The design is silent | A zero withdraw is a no-op that still writes a misleading event to the live feed | Either refuse with `ZeroAmount` or note in DESIGN that it is allowed | SUSPECTED (read; no test calls it) |
| C-3 | info | `state.rs:48-53`, `set_sellers.rs:18-27` | Error order between validation errors is implemented and test-pinned but not written in DESIGN | A future edit could change the order and a reader of the design would not know it matters | Add one line to DESIGN's validation section | CONFIRMED (read) |
| C-4 | info | `initialize.rs`, `close.rs` | No event on create or close. Consistent with the design's list | The Level 2 live feed cannot show vault creation or closure from events alone | Optional `Initialized` / `Closed` events, or say in DESIGN that these are read from account state | CONFIRMED (read) |
| C-5 | info | the six owner-only `#[account]` blocks | `has_one = owner` can never fire: the seeds already force the Rules address to be the signer's own, and `initialize` stores that signer as `owner`. The seeds check runs first, so the error is always `ConstraintSeeds` | Not a bug. Defence in depth. Worth knowing when reading test expectations | None needed | CONFIRMED (M18 survives) |

## Part B: do the tests prove it?

### Coverage map

| Design requirement | Test(s) | Coverage |
|---|---|---|
| Row 1: normal purchase paid | `row1_normal_purchase_is_paid` | full: balances, record, `PaymentMade` fields |
| Row 2: 1,000× the amount | `row2_thousand_times_the_intended_amount_is_refused` | full (vault funded so only the cap can refuse; intended amount then pays) |
| Row 3: expensive item far over the cap | `row3_expensive_item_far_over_the_cap_is_refused` | full |
| Row 4: cap + 1 lamport | `row4_overcharge_of_one_lamport_over_the_cap_is_refused` | full, both sides of the boundary |
| Row 5: unapproved seller | `row5_payment_to_an_unapproved_seller_is_refused` | full |
| Row 6: small payments cross the daily cap | `row6_small_payments_in_a_row_cross_the_daily_cap` | full, incl. spending the cap to the lamport |
| Row 7: stolen agent key | `row7_stolen_agent_key_is_limited_to_the_caps_until_paused` | full, in the design's order |
| Row 8: window boundary; expiry one by one | `row8_window_boundary_refused_one_second_early_paid_on_time`, `row8_payments_spread_over_time_expire_one_by_one` | full |
| Row 9: wasteful purchase paid | `row9_wasteful_purchase_inside_every_rule_is_paid` | full |
| Only the owner for the six owner-only instructions; agent and stranger refused | `only_the_owner_can_{set_rules,set_sellers,set_agent,set_paused,withdraw,close}` via `assert_owner_only` (agent, stranger, and real owner without a signature) | full |
| Stranger can't pay; `agent = None` means nobody can | `a_stranger_cannot_pay`, `nobody_can_pay_when_no_agent_is_set` | full |
| After `set_agent`, old key refused, new key works | `after_set_agent_the_old_key_is_refused_and_the_new_key_works` | full (also shows the budget carries over) |
| `set_rules` does not reset spending | `set_rules_does_not_reset_the_amount_already_spent`, `changing_the_window_length_is_not_retroactive` | full |
| `withdraw` works while paused, `pay` does not | `withdraw_works_while_paused_and_pay_does_not` | full |
| Rent floor holds for `pay` and `withdraw` | `the_rent_floor_holds_for_pay`, `the_rent_floor_holds_for_withdraw` | **partial for `pay`**: the whole-balance case (vault to exactly 0) is not tested (T-1). `withdraw` is full |
| 17th payment refused; works after the oldest expires | `the_17th_payment_in_one_window_is_refused_until_the_oldest_expires` | full |
| Check order | `a_request_that_breaks_several_rules_gets_the_first_error_in_the_list` | full for every adjacent pair that can be told apart (1-2, 2-3, 4-5, 5-6, 6-7, 7-8). Checks 3 and 4 can never both fail, so their order is unobservable (M24). Some comments overstate what is broken (T-4) |
| `initialize` twice fails; two owners are separate | `initialize_twice_for_the_same_owner_fails`, `two_owners_get_two_separate_vaults`, `own_rules_do_not_open_another_owners_vault` | full |
| `close` returns vault SOL and Rules rent | `close_returns_the_vault_and_the_rules_rent_to_the_owner` | full (exact owner delta, both accounts gone, clean re-init) |
| Bad inputs | `bad_caps_are_refused`, `bad_windows_are_refused`, `too_many_sellers_are_refused`, `duplicate_sellers_are_refused`, `a_zero_amount_is_refused` | full, both sides of each boundary, for `initialize` and `set_rules` |

Beyond the list: future timestamps (`a_clock_that_goes_backwards_never_frees_budget`), `initialize` top-up with a pre-funded vault (`initialize_sets_every_field_and_tops_the_vault_up_to_the_rent_floor`), the runtime-rent note (`a_payment_below_rent_to_an_unfunded_seller_fails_in_the_runtime`), events (`every_change_emits_its_event`), error numbers (`error_numbers_are_stable`).

### Assertion quality

The shared helpers are strong. Two things make them strong:
- `assert_refused` (`tests/common/mod.rs:472-484`) checks the exact `InstructionError(0, Custom(code))` and that the vault, the seller, the owner and the **raw bytes** of `Rules` are unchanged.
- `assert_paid` (`tests/common/mod.rs:489-533`) checks the exact vault and seller deltas and that the owner is unchanged. It also compares the whole `Rules` account with a value it computes **independently**: drop the expired slots, fill the first free one. That is why M7 and M13 were caught everywhere.

`send` (`mod.rs:299-314`) expires the blockhash before every transaction, so a duplicate can't be dropped silently. A separate fee payer pays every fee, so the balance checks see only what the program moved. A refusal caused by a setup mistake would show up as a different error code, and every test checks the exact code. I found no test that can pass for the wrong reason.

Weak spots:
- `every_change_emits_its_event` (`test_limits.rs:530`) refuses a payment with `unwrap_err()` only: no error code, no snapshot (T-5).
- The tests for successful setters check only the field that changed, never that the rest of `Rules` is untouched (T-2).
- The rent-floor checks in `pay` and `withdraw` are caught only through the error code, because Solana itself refuses to leave the vault between 0 and the floor (M14, M15). That is fine, since the tests pin the code. The program's own check matters for safety only in the case that takes the vault to exactly zero, and for `pay` that case is untested (T-1).
- M10 and M11 (check-order swaps) are each caught by exactly one test. That is the job of the check-order test, but it is a single point of failure.

### Mutation testing

Private mirror, LiteSVM only. Each mutant was made by an exact-match string replacement (it had to match exactly once), the diff was printed before building, `Compiling agent_wallet` was seen in the log of every run, and the source was restored from the repo after each run. 10 builds in total:
- the baseline;
- run 1, which used `cargo test` fail-fast, so only `test_limits` ran (its four mutants were re-run in run 8 with `--no-fail-fast`, set in the mirror's `Anchor.toml` only);
- one attempt at run 2 that never ran any tests, because the SBF `rustc` panicked while printing an unused-glob-import warning (see "Notes");
- runs 2 to 8.

When mutants were grouped, each one was attributed through a failure only it could cause (read from the panic message).

| ID | Mutation | Run | Tests that failed because of it | Result |
|---|---|---|---|---|
| M1 | `pay`: agent check removed (`pay.rs:48`) | 1, 8 | `a_stranger_cannot_pay`, `nobody_can_pay_when_no_agent_is_set`, `after_set_agent…`, `two_owners…`, check-order (step 1 got `Paused`) | caught |
| M2 | `pay`: pause check removed (`pay.rs:51`) | 2 | `row7`, `withdraw_works_while_paused…`, `two_owners…`, check-order | caught |
| M3 | per-payment `<=` to `<` | 3 | `row4` and 13 other tests that pay exactly the cap | caught |
| M4 | per-payment check removed | 4 | `row2`, `row3`, `row4`, check-order, `two_owners…` | caught |
| M5 | daily cap `<=` to `<` | 3 | `row6` (payment to exactly the cap refused) | caught |
| M6 | window expiry `<` to `<=` (`state.rs:74`) | 1, 8 | both `row8` tests, `the_17th_payment…` | caught |
| M7 | expired slots never cleared (still not counted) | 2 | both `row8` tests, `the_17th_payment…`, `changing_the_window_length…` | caught |
| M8 | future timestamp treated as expired | 4 | `a_clock_that_goes_backwards_never_frees_budget` | caught |
| M9 | seller-approved check removed | 5 | `row5`, `row7`, `too_many_sellers_are_refused` | caught |
| M10 | swap checks 1 and 2 | 5 | check-order only (step 1 got `Paused`) | caught |
| M11 | swap checks 6 and 7 | 6 | check-order only (step 6 got `TooManyPayments`) | caught |
| M12 | `set_rules` clears the payment list | 1, 8 | `set_rules_does_not_reset…`, `changing_the_window_length…` | caught |
| M13 | `pay` does not record the payment | 7 | 23 tests (`assert_paid`'s Rules comparison) | caught |
| M14 | `pay`: rent-floor check removed | 6 | `the_rent_floor_holds_for_pay` (runtime `InsufficientFundsForRent` instead of 6007) | caught (by error code) |
| M15 | `withdraw`: rent-floor check removed | 1, 8 | `the_rent_floor_holds_for_withdraw` (same, by error code) | caught (by error code) |
| M16 | `withdraw` refused while paused | 3 | `withdraw_works_while_paused…` | caught |
| M17 | `set_agent`: owner check removed (seeds + `has_one`) | 2 | `only_the_owner_can_set_agent` (intruder's call went through) | caught |
| M18 | `set_paused`: `has_one` removed, seeds kept | 2 | none | SURVIVED (equivalent mutant: seeds alone prove ownership; C-5) |
| M19 | `pay` may take the vault to exactly 0 (`vault_after == 0 \|\| vault_after >= floor`) | 5 | none | **SURVIVED** (T-1) |
| M20 | `set_rules` also sets `paused = false` | 4 | none | **SURVIVED** (T-2) |
| M21 | `set_agent` also sets `paused = false` | 4 | none | **SURVIVED** (T-2) |
| M22 | `initialize` charges the full floor, not the shortfall | 7 | `initialize_sets_every_field_and_tops_the_vault_up…` | caught |
| M23 | `PaymentMade.spent_in_window` leaves out this payment | 4 | `row1`, `every_change_emits_its_event` | caught |
| M24 | swap checks 3 and 4 | 8 | none | SURVIVED (equivalent: zero is never over a positive cap, so no input fails both) |

Every mutation the brief asked for was caught (M1-M17). Three mutants that are not equivalent survived: M19, M20, M21.

### Test findings

| ID | Severity | Where | What | Why it matters | Suggested fix | Status |
|---|---|---|---|---|---|---|
| T-1 | low | `test_limits.rs:143-164` | The rent floor in `pay` is never tested on a payment of the vault's **entire** balance. M19 (letting `pay` empty the vault to 0) survives. `withdraw`'s test does cover this (`DEPOSIT + floor`) | Emptying to exactly 0 is the one case Solana allows, so the program's check is the only guard. A regression would let `pay` delete the vault, breaking "close is the only way to empty the vault". The loss is at most the floor (~0.00089 SOL) | Add `env.expect_refused(&wallet, DEPOSIT + floor, AgentWalletError::InsufficientVaultFunds)` before the successful `DEPOSIT` payment (the caps of 5 / 10 SOL let it reach check 8) | CONFIRMED (M19) |
| T-2 | medium | `test_owner_controls.rs:61-126`, `test_limits.rs:24-102` | No test calls `set_rules`, `set_sellers` or `set_agent` while paused, and the setter tests check only the field they change. M20 and M21 (a setter that silently unpauses) survive | The natural response to a stolen key is "pause, then tighten the rules". A regression that unpauses on `set_rules` would hand spending back to the thief with every test green. The code is correct today; this is a test gap | One test: pause, call each setter, then `expect_refused(…, Paused)`. In each setter's success test, compare the whole `Rules` before and after, with only the intended field changed (the `assert_paid` pattern) | CONFIRMED (M20, M21) |
| T-3 | low | `Anchor.toml:17` (`test = "cargo test"`) | `cargo test` stops after the first test binary that fails, so a failure in `test_limits` hides the results of `test_owner_controls` and `test_rows` | A red run shows fewer failures than exist, which slows debugging and hides regressions | `test = "cargo test --no-fail-fast"` | CONFIRMED (run 1) |
| T-4 | low | `test_limits.rs:247,252,258` | The comments say the zero-amount requests "break 8". A zero payment leaves the vault at its floor, so check 8 passes. The assertions are right; only the comments are wrong | Misleading to the next reader of the one test that pins the order (the only test that catches M10 and M11) | "Breaks 1, 2, 3, 6, 7", "Breaks 2, 3, 6, 7", "Breaks 3, 6, 7" | CONFIRMED (read + arithmetic) |
| T-5 | low | `test_limits.rs:530-531` | Refused payment checked with `unwrap_err()` only: no error code, no snapshot | Breaks the design's rule that every test asserts the exact error; would pass for any failure | `assert_custom_error(&failed_result, code(AgentWalletError::OverPerPaymentCap))` | CONFIRMED (read) |
| T-6 | info | `tests/common/mod.rs:220-223` | Tests embed `target/deploy/agent_wallet.so` at compile time. `anchor test` rebuilds first, so the documented path is safe; a bare `cargo test` after a source edit tests the old program against new host-side types | Stale-binary results that look valid | Keep using `anchor test` / `scripts/wsl-run.sh`; say so in the README | SUSPECTED (read) |
| T-7 | info | `state.rs:71-77`, `pay.rs:67-69` | `MathOverflow` is never exercised | Unreachable with the real lamport supply; noted for completeness | None needed | SUSPECTED (read) |

### Missing tests

1. `pay` of the vault's entire balance (T-1).
2. The pause switch survives `set_rules`, `set_sellers` and `set_agent` (T-2).
3. `withdraw(0)`: whatever the intended behaviour is (C-2).
4. `close` while paused (the design's "the owner can always get the money out" is tested for `withdraw` only).
5. After the clock goes backwards, future-dated slots also keep counting against the 16-slot limit (`TooManyPayments`). It is the same code path as M8, so this is low value.

## Notes

- **Toolchain quirk (seen in run 2, first attempt):** the SBF `rustc` (`1.95.0-dev`, platform-tools v1.57) panicked with `slice index starts at 17 but ends at 16` while printing an unused-import warning for a `use crate::{constants::*, …}` glob that a mutant had left unused. This is not caused by the program, but a real edit that leaves a glob import unused could hit the same crash. The fix is to remove the unused import.
- The mirror (`~/build/audit-tests`) was restored to the repo source after every run. Run logs are in `~/build/audit-tests/target/audit-logs/`. Nothing in the repo was changed except this file.

## Summary

- **Code vs design:** matches on every statement. No critical, high or medium differences. Five small notes (C-1 to C-5), the most useful being that `withdraw(0)` is allowed and undocumented.
- **Tests:** strong. 40/40 pass. The exact-error and whole-`Rules` assertions caught every one of the 17 required mutations.
- **Gaps:** three non-equivalent mutants survived. One medium gap: nothing tests that the pause switch survives a rule change (T-2). One low gap: `pay` is never tested on the vault's whole balance (T-1). Plus small harness fixes (T-3 to T-5).

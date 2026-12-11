# Verification of the phase 1 fixes: `agent_wallet`

_Independent check, 2026-12-10. Inputs: `audit-security.md` (S-1 to S-7), `audit-conformance.md` (C-1 to C-5, T-1 to T-7, M1 to M24), `projects/03-agent-with-a-wallet/DESIGN.md` (revised), the current code and tests, and the frozen pre-fix source (used for the diff). Method: line-by-line diff of pre-fix vs current (`programs/agent_wallet/src`, `tests/`, `scripts/wsl-run.sh`, `Anchor.toml`), one full suite run, and 2 mutation runs in a private WSL mirror. LiteSVM only, no network. The repo was not changed except for this file._

**Verdict: PASS.** No finding is OPEN, the suite is green (52/52), and all 8 mutants caught (3 earlier survivors, 5 in the new code). No new issue found in the changed code.

## Suite result

`anchor test` on an unmodified mirror: **52 passed, 0 failed** (test_limits 23, test_owner_controls 19, test_rows 10). The program and the test crates were recompiled (`Compiling agent_wallet` x3). The 40 earlier tests are all still there (none removed); 12 are new. The old setter tests and the event test are now stricter.

## What changed (diff of pre-fix vs current)

- **Program:** 2 new errors added at the end (`SellerNotAllowed` = 6013, `AgentNotAllowed` = 6014, `error.rs:33-36`), so no existing number moved. 2 new events (`events.rs:6-22`). A new helper `Rules::validate_agent` (`state.rs:64-77`) and `vault_address` (`vault.rs:19-22`, re-derives the vault from the stored owner and canonical bump). New checks in `set_sellers.rs:37-45`, `set_agent.rs:19-20` and `initialize.rs:48-53`. `set_rules.rs:35-36` clears expired payments before the new window is written. `withdraw.rs:34` adds the zero check. Emits added in `initialize.rs:83-89` and `close.rs:43-46`. **No `#[derive(Accounts)]` struct changed**: account lists, seeds, `has_one` and signer requirements are the same as before. `pay.rs` is unchanged.
- **Script:** `MIRROR_DIR` is hard-coded (`wsl-run.sh:37`); the env override is gone. There are path guards (`:41-54`), and the Cargo.lock copy-back uses absolute paths (`:84-87`).
- **Anchor.toml:** `test = "cargo test --no-fail-fast"` (`:17`).

Every change matches DESIGN.md (instructions table, validation sections, validation order, errors, events, known limits).

## Findings

| ID | Status | Evidence |
|---|---|---|
| S-1 | FIXED | `scripts/wsl-run.sh:37` sets `MIRROR_DIR` without reading the environment, so a stray `MIRROR_DIR` is ignored. Guards at `:41-54`; lock paths are absolute at `:84-87`, which also removes the relative-path side issue. Checked by reading (running the script would touch the shared mirror). |
| S-2 | ACCEPTED | DESIGN.md:164 (Known limits). Tested: `sixteen_one_lamport_payments_fill_the_list_until_the_oldest_expires` (test_limits.rs:263). |
| S-3 | FIXED | `set_rules.rs:35-36` calls `clear_expired_and_sum(now)` while `window_seconds` still holds the old value. DESIGN.md:53, 118-121. Tests: `lengthening_the_window_does_not_depend_on_whether_the_agent_paid_in_between` (test_limits.rs:106), `set_rules_keeps_the_payments_that_still_count` (:163). Mutant N3 caught. |
| S-4 | FIXED | `set_sellers.rs:37-45` refuses the vault, `Rules` and the current agent (`SellerNotAllowed`). `set_agent.rs:19-20` and `initialize.rs:48-53` refuse an agent that is the vault, `Rules` or an approved seller (`AgentNotAllowed`). The rule "agent is never a seller" is enforced from both sides, and `initialize` starts with no sellers, so no order of calls gets around it. Tests: `the_vault_the_rules_account_and_the_agent_cannot_be_sellers` (test_limits.rs:615), `set_agent_refuses_the_vault_the_rules_account_and_an_approved_seller` (:649), `initialize_refuses_an_agent_that_is_the_vault_or_the_rules_account` (:672). Mutants N1, N2 caught. |
| S-5 | ACCEPTED | DESIGN.md:165. Tested (owner-only, and the list starts empty): `close_then_initialize_starts_an_empty_payment_list_and_only_the_owner_can_do_it` (test_owner_controls.rs:469). |
| S-6 | ACCEPTED | DESIGN.md:166. Tested: `a_stranger_funding_the_rules_address_does_not_block_initialize` (test_owner_controls.rs:521). |
| S-7 | ACCEPTED | DESIGN.md:154 makes it a client rule: read events only from this program's own invocation, and confirm payments from the balance change. The test helper `events()` is unchanged, which is fine because the tests build their own transactions. |
| C-1 | ACCEPTED | DESIGN.md:139 documents the one saturating subtraction. |
| C-2 | FIXED | `withdraw.rs:34` (`ZeroAmount`); DESIGN.md:58. Test: `a_zero_withdraw_is_refused` (test_limits.rs:604). Mutant N4 caught. |
| C-3 | FIXED (documented) | DESIGN.md:73-77 (`set_sellers` order) and :86-88 (`initialize` / `set_rules` order). Pinned by test_limits.rs:615 (TooManySellers, then DuplicateSeller, then SellerNotAllowed) and :672 (InvalidCaps, then InvalidWindow, then AgentNotAllowed). |
| C-4 | FIXED | `VaultCreated` (`initialize.rs:83-89`) and `VaultClosed` (`close.rs:43-46`); DESIGN.md:145-146. Test: `every_change_emits_its_event` (test_limits.rs:723). Mutant N5 caught. |
| C-5 | ACCEPTED | `has_one` is kept as defence in depth; it is unchanged. M18 is still an equivalent mutant. |
| T-1 | FIXED | test_limits.rs:302-309 (pay of `DEPOSIT + floor` gets `InsufficientVaultFunds`). M19 now caught. |
| T-2 | FIXED | `the_pause_switch_survives_every_setter` (test_owner_controls.rs:134), plus whole-`Rules` comparisons in the setter tests (:62, :80, :99, :115). M20 and M21 now caught. |
| T-3 | FIXED | Anchor.toml:17. In both mutation runs, all 3 test binaries ran even though `test_limits` failed. |
| T-4 | FIXED | test_limits.rs:398, 403, 409 now say "Breaks 1, 2, 3, 6, 7", "2, 3, 6, 7", "3, 6, 7". |
| T-5 | FIXED | test_limits.rs:819-825 uses `assert_refused(…, OverPerPaymentCap, …)`, which checks the exact code and that nothing changed. |
| T-6 | ACCEPTED | Unchanged (tests/common/mod.rs:219-223). The documented way to run the tests is `scripts/wsl-run.sh anchor test` (script header, :11), which rebuilds first. The project has no README yet, so the note the audit suggested has nowhere to go (P4: add it when the README is written). |
| T-7 | ACCEPTED | Unchanged. `MathOverflow` can't be reached with the real lamport supply, and the audit suggested no fix. |

Conformance "missing tests": items 1 to 4 have now been added (item 4: `close_works_while_paused_and_returns_everything`, test_owner_controls.rs:449). Item 5 (future-dated slots vs the 16-slot limit) has not been added; it is the same code path as M8 and low value.

## Mutation re-check

Private mirror, exact-match replacements (each had to match exactly once; the diff was printed before each build). `Compiling agent_wallet` x3 appeared in every run, and the source was restored and diffed against the repo after each run. Mutants grouped in one run have different catching tests, confirmed from the panic messages.

| ID | Mutation | Run | Caught by (panic) | Result |
|---|---|---|---|---|
| M19 | `pay.rs:96` `vault_after == 0 \|\| vault_after >= floor` | A | `the_rent_floor_holds_for_pay` ("expected error 6007, but the transaction went through") | caught |
| M20 | `set_rules` also sets `paused = false` | A | `the_pause_switch_survives_every_setter` (test_owner_controls.rs:148, `paused: false` after `set_rules`) | caught |
| M21 | `set_agent` also sets `paused = false` | B | `the_pause_switch_survives_every_setter` (:158, after `set_agent`; passed the `set_rules` and `set_sellers` steps) | caught |
| N1 | `set_sellers`: `SellerNotAllowed` check disabled (`true \|\| (…)`) | A | `the_vault_the_rules_account_and_the_agent_cannot_be_sellers` (expected 6013, went through) | caught |
| N2 | `set_agent`: `validate_agent` result discarded (`let _ = …`) | B | `set_agent_refuses_the_vault_the_rules_account_and_an_approved_seller` (expected 6014, went through) | caught |
| N3 | `set_rules`: `clear_expired_and_sum(now)` call removed | B | `lengthening_the_window_…` (test_limits.rs:139), `set_rules_keeps_the_payments_that_still_count` (:180) | caught |
| N4 | `withdraw`: zero check removed | A | `a_zero_withdraw_is_refused` (expected 6002, went through) | caught |
| N5 | `initialize`: `VaultCreated` emit removed | B | `every_change_emits_its_event` (test_limits.rs:735, got `[]`) | caught |

Run A failed: test_limits 3, test_owner_controls 1, test_rows 0. Run B failed: test_limits 4, test_owner_controls 1, test_rows 0. No other test failed in either run. Mutants N2, N3 and N5 were written so that no import went unused (to avoid the known compiler crash on that warning); each has the same effect as deleting the code.

## New issues in the changed code

None found. Checked: account lists unchanged; error numbers appended only; `vault_address` uses the stored canonical bump and `crate::ID`; the old window is used for clearing in `set_rules`; validation order matches DESIGN; agent and seller exclusion holds from both setters; `withdraw`'s zero check runs after Anchor's owner check, so a stranger still gets Anchor's seeds error. Two info notes, no action needed:

- (info) `wsl-run.sh:41-54`: with the path hard-coded, these guards can never fail. They are harmless belt-and-braces.
- (info) `set_rules` can now fail with `MathOverflow` through `clear_expired_and_sum`. This can't be reached (same as T-7).

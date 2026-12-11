# Audit: owner page conformance and test quality (A·04 phase 2)

_2026-12-11. Independent review of `projects/03-agent-with-a-wallet/app/` against `DESIGN.md`, the program source in `programs/agent_wallet/src/`, the plan's "Phase 2" section and the owner parts of the spec. Review only: no repo file was edited except this report. Mutation testing ran in a scratch copy outside the repo. No transactions were sent and no airdrops were requested. The only network calls were read-only (a `solana program dump` of the deployed program). Scope was narrowed mid-audit: about 12 mutants, and no headless screenshot._

## Verdict

**No P0 or P1.** The page matches the program for every owner instruction: arguments, account order, signer and writable flags, and PDA seeds. The spent-in-window maths, the rent floor and the lamports handling are exact. The plain-English summaries are true to the program source.

The weakness is in the tests. The checks catch every break in the builders, the PDA derivation, the window rule, the SOL parser and the error table. But three layers are never run by `npm run smoke`:

- the simulate-then-sign gate
- the devnet read path
- the rendered amounts

Six of 14 mutants survived, and two of them break the brief's main safety promise (never ask Phantom to sign a failing transaction) while all 202 checks still pass.

| | Count |
|---|---|
| Findings (page vs contract) | 6: P3 ×3, P4 ×3 |
| Test gaps | 5: P2 ×2, P3 ×2, P4 ×1 |
| Mutants | 14 (13 + 1 canary). **8 caught, 6 survived: score 57%** (7/13 = 54% without the canary) |

## What was verified first

- **Same bytes everywhere.**
  - `app/idl/agent_wallet.json` is byte-identical to the build output in the WSL mirror (`~/build/agent-with-a-wallet/target/idl/`).
  - The `.local/agent_wallet.so` that the e2e test loads is byte-identical to the program deployed on devnet at `BqyQ…7Urg` (sha256 `4a55ac99…`, from a read-only `solana program dump`).
  - `src/generated/` is identical to a fresh `npm run codegen`.
- **Baseline.** `npm run smoke` in the copy gives 125 unit checks + 77 LiteSVM e2e checks, all passing, in about 20 s. `tsc --noEmit` is clean.
- **The e2e step runs the copy's code, not the repo's.**
  - `scripts/smoke-run.mjs` derives `appDir` from its own location and runs `wsl --cd <appDir>`. The bundle is rebuilt in the copy by `vite build --ssr` on every run.
  - A canary mutant (M14) that only an e2e check can see was caught by the e2e step (`76 passed, 1 failed`), which proves it.
  - The program binary itself is always re-copied from the WSL mirror. That is correct: it's the program under test, not the page.

## Findings

### PC-1 · P3 · "Log slots in use" counts slots the program treats as free
- **Where:** `src/chain/vault.ts:132` (`usedSlots`), shown at `src/components/ReadPanel.tsx:101`.
- **The mismatch:**
  - The page counts every non-empty slot, including records that have already expired but not yet been cleared.
  - The program clears expired slots inside `pay` *before* it looks for a free slot (`pay.rs:66` then `pay.rs:82–86`; DESIGN.md "Expired slots are cleared during `pay`, before the free-slot check").
  - So the panel can read "16 of 16" when the next payment would get a slot, which looks like a `TooManyPayments` block that doesn't exist. That's misleading on camera, especially for the 16×1-lamport known limit.
- **Fix:**
  - Show `entries.length` (the records that still count) as the slots in use.
  - Optionally add "N stale, freed at the next payment".

### PC-2 · P3 · Every failed simulation is blamed on "the program"
- **Where:** `src/components/ConfirmPanel.tsx:119`.
- **The mismatch:** The headline always says "Simulation failed: the program would refuse this", including for failures that have nothing to do with agent_wallet:
  - a deposit or agent funding larger than the wallet holds (System Program `ResultWithNegativeLamports`)
  - funding a new agent key below its rent minimum (`InsufficientFundsForRent`)
  - an empty fee payer (`AccountNotFound`)

  The source line under it is right, but the headline is what gets filmed.
- **Fix:** Choose the headline from `sim.error.source`:
  - "agent_wallet would refuse this" for the program and Anchor
  - "the network would refuse this" otherwise

### PC-3 · P3 · Anchor errors have no fallback without logs
- **Where:** `src/chain/errors.ts:61–70`.
- **The mismatch:**
  - Anchor framework errors are named only from the `AnchorError … Error Number: N` log line. When the logs are missing or truncated, the owner sees `Error 3012 · See the program logs below.` with no logs below.
  - This is more likely on the send path (`explainSendError`, `errors.ts:155`), where the logs come from whatever the error chain carries.
  - The owner can realistically hit these: `AccountNotInitialized` (3012, Rules missing or closed in another tab), `ConstraintSeeds` (2006), `ConstraintHasOne` (2001) and `AccountOwnedByWrongProgram` (3007).
- **Fix:** Add a small fixed table for those four as a fallback after the log lookup.

### PC-4 · P4 · Setting the same agent key says the current key gets refused
- **Where:** `src/chain/actions.ts:189`.
- **The mismatch:** When the new key equals `current.agent`, the summary still says "The current agent (X) is refused from the next transaction on." That's false: `set_agent.rs:23` writes the same value back.
- **Fix:** Say "No change: this is already the agent key", or disable the button.

### PC-5 · P4 · The Spending rules form doesn't follow on-chain changes
- **Where:** `src/components/Actions.tsx:170–172`.
- **The mismatch:**
  - The fields are filled once, from the first read (`useState` initialisers). A change made elsewhere (the CLI, another tab) leaves stale numbers in the form.
  - The confirmation panel's "current → new" lines come from fresh data, so what the owner signs is still described correctly.
- **Fix:** Reset the fields when the on-chain values change, the way `Sellers` does with its `useEffect` (`Actions.tsx:246–247`).

### PC-6 · P4 · Close and initialize amounts are as of the last read
- **Where:** `src/chain/actions.ts:107–108` and `:244–245`. Polling pauses while the panel is open (`src/useVaultData.ts:39`).
- **The mismatch:**
  - "Vault → your wallet (everything)" is the balance from a read up to 20 s old. If the agent pays during review, the real amount is lower: `close.rs:31` sends whatever is there when it runs.
  - Likewise, "Rules account rent" assumes the Rules address is empty. If it was prefunded (DESIGN.md known limit 3), Anchor moves only the shortfall.
- **Fix:** Re-read the balances when the panel opens, or label the figures "at the last read".

## Test gaps

### PT-1 · P2 · The simulate-first gate is never tested (M7, M8 survived)
- **Where:**
  - The gate is `src/chain/tx.ts:84` (`value.err` → `ok: false`) and `src/App.tsx:94` (`'ready'` only when `simulation.ok`).
  - Smoke never imports `App.tsx` and never calls `preflightWithRpc`.
  - The e2e `attempt()` (`smoke/smoke.ts:406–425`) re-implements plan → simulate → sign by itself.
  - `renderConfirm` works out the stage by itself (`smoke/render.tsx:29`).
- **Why it matters:** A page that ignores a failed simulation and offers "Sign in Phantom" passes all 202 checks. This is the brief's headline promise.
- **Fix:**
  - Move the stage decision into a pure function in `src/chain/` (e.g. `stageFor(preflight)`), have `App.tsx` and `render.tsx` both use it, and test it.
  - Call `preflightWithRpc` from the tests with a small stub RPC. The stub's `simulateTransaction` should return `{ err: { InstructionError: [0, { Custom: 6002 }] } }` and the test should expect `ok: false`, `ZeroAmount`. Even better, back the stub with LiteSVM so `attempt()` runs the page's own preflight.

### PT-2 · P2 · The devnet read path is never tested (M9, M13 survived)
- **Where:**
  - `src/chain/read.ts` (`loadVaultData`) is not run by smoke.
  - The e2e builds the same `VaultData` by hand in `snapshot()` (`smoke/smoke.ts:460–481`).
  - Only `npm run devnet-check` touches `read.ts`. It's manual, needs the network and an owner address, and checks no figures.
- **What survived:**
  - **M9:** the rent floor priced for the 616-byte Rules size. Spendable is understated, and "Use max" leaves SOL behind.
  - **M13:** the Rules and vault accounts swapped. The page would call the Rules account invalid and switch off every action.
- **Note:** LiteSVM 1.6.4 reports its own rent figures (329,600 lamports for 0 bytes in this run). The page reads the floor from the RPC, so the wrong-size class of bug only shows up through `read.ts`.
- **Fix:** Give `loadVaultData` a LiteSVM-backed stub RPC (`getAccountInfo`, `getMultipleAccounts`, `getBalance`, `getMinimumBalanceForRentExemption`) and use its result instead of `snapshot()`.

### PT-3 · P3 · Rendered amounts are only partly checked (M11, M12 survived)
- **What's missing:**
  - The e2e checks the spent, cap and window text (`smoke.ts:577–581`) but not the "Spendable" figure. M12, a read panel spendable that ignores the floor, survived.
  - The close test compares the owner's gain with its own `vaultAll` and `rulesLamports` (`smoke.ts:665–672`), not with `closePlan.amounts`. M11, a close panel showing the Rules balance as "everything in the vault", survived.
- **Fix:**
  - Assert that the rendered "Spendable" text equals `spendable(balance, floor)`.
  - Assert that `closePlan.amounts` adds up to the owner's observed gain plus the fee.

### PT-4 · P3 · Error decoding is only partly covered
- **What's covered:**
  - The unit checks name 5 of the 15 codes (`smoke.ts:257–264`).
  - The e2e reaches 10 program errors plus `AccountAlreadyInUse` and `ConstraintSeeds`.
  - M6 (codes off by one) was still caught, and the table comes from the IDL, so drift risk is low.
- **What's missing:**
  - Nothing loops over all 15.
  - `explainSendError` (the send-path decoder, including the "You declined in Phantom" text) has no test at all.
- **Fix:**
  - Loop over all 15 IDL entries against the generated `AGENT_WALLET_ERROR__*` constants.
  - Test `explainSendError` with a hand-built error chain: user rejection, and a custom error with context logs.

### PT-5 · P4 · The "no agent" state is never rendered
- **Where:** The e2e removes the agent (`smoke.ts:537`) but doesn't render the page in that state.
- **What's untested:** "Fund the agent" and "Review: remove agent" should be disabled (`Actions.tsx:209`, `:236`). The no-vault, paused and not-deployed states are rendered and checked.
- **Fix:** Render once after `remove agent` and assert that both buttons are disabled.

## Mutation table

Each mutant was a one-line change in the scratch copy, followed by a full `npm run smoke`. The copy was restored after each run and diffed against the original at the end. A mutant caught by a unit check stops the run before the e2e step, which is normal for `smoke-run.mjs`.

| # | Mutant | File:line | Result |
|---|---|---|---|
| M1 | Deposit goes to the owner, not the vault | `src/chain/actions.ts:265` | Caught (unit): "deposit: owner (signer, writable) → vault (writable)" |
| M2 | Withdraw: Rules and vault accounts swapped | `src/chain/actions.ts:229` | Caught (unit): "withdraw: account 1 rules / account 2 vault" |
| M3 | Window rule `<` becomes `<=` | `src/chain/vault.ts:134` | Caught (unit): "spent = 5 + 3 + 11", "three records count" |
| M4 | `LAMPORTS_PER_SOL` off by 10× | `src/chain/sol.ts:6` | Caught (unit): 8 `parseSol` checks |
| M5 | `spendable()` ignores the rent floor | `src/chain/vault.ts:145` | Caught (unit): "spendable = balance − rent floor" |
| M6 | Program error code off by one | `src/chain/errors.ts:26` | Caught (unit): "code 6002 is ZeroAmount" and 6 more |
| M7 | Preflight ignores the simulation error (simulate step skipped) | `src/chain/tx.ts:84` | **SURVIVED** (PT-1) |
| M8 | App marks every simulation ready to sign | `src/App.tsx:94` | **SURVIVED** (PT-1) |
| M9 | Read path: rent floor priced for the Rules size | `src/chain/read.ts:55` | **SURVIVED** (PT-2) |
| M10 | Derived PDAs swapped (Rules ↔ vault) | `src/chain/vault.ts:19` | Caught (unit): "Rules/vault PDA matches a hand derivation" |
| M11 | Close panel: "everything in the vault" shows the Rules balance | `src/chain/actions.ts:244` | **SURVIVED** (PT-3) |
| M12 | Read panel spendable ignores the rent floor | `src/components/ReadPanel.tsx:48` | **SURVIVED** (PT-3) |
| M13 | Read path: Rules and vault accounts swapped | `src/chain/read.ts:82` | **SURVIVED** (PT-2) |
| M14 | Canary: initialize top-up +1 lamport | `src/chain/actions.ts:94` | Caught (e2e only): "panel amounts: Rules rent and vault top-up". This proves WSL runs the copy. |

**Pattern:** Every mutant in the builders, the PDAs, the window rule, the parser and the error table was caught. Every survivor sits in code the tests copy instead of calling: the App gate, `preflightWithRpc`, `loadVaultData` and the rendered figures.

## Checked and fine

**Instructions**
- The 7 owner instructions plus the 2 System transfers match DESIGN.md, the IDL and the program's `#[derive(Accounts)]`:

  | Instruction | Accounts (order and flags) |
  |---|---|
  | initialize, close | owner (S, W), rules (W), vault (W), system |
  | set_rules, set_sellers, set_agent, set_paused | owner (S), rules (W) |
  | withdraw | owner (S, W), rules (read-only), vault (W), system |

  The unit checks pin all of this against the IDL.
- `pay` is correctly absent: the agent signs it, not the owner.
- The arguments encode exactly: `Option<Pubkey>` as Some or None, u64 caps and amounts, i64 window, `Vec<Pubkey>`, bool.
- **PDAs:** `["rules", owner]` and `["vault", owner]` under `BqyQ…7Urg`, checked against a hand derivation.

**The read panel's maths**
- **Window rule:** `summarizeWindow` (`vault.ts:126`) is the same rule as `clear_expired_and_sum` (`state.rs:86–105`):
  - `amount == 0` is an empty slot
  - a record counts while `now − ts < window`
  - a negative age (a future timestamp) counts
  - the current `window_seconds` is used, as in `pay`

  The e2e pins the page against the program's own refusals at window − 1, at exactly the window, and with the clock moved backwards.
- **Rent floor:** `getMinimumBalanceForRentExemption(0)` (`read.ts:55`) is the RPC equivalent of `Rent::get()?.minimum_balance(0)` (`vault.rs:13`).
- **Spendable** is `max(0, balance − floor)`, which matches `withdraw.rs:38–47` (`vault_after >= floor`). "Use max" fills in exactly that.
- **Units:** all money is bigint lamports. `parseSol` is exact (at most 9 decimals, no floats, u64 cap, rejects `1e3`, signs, commas and full-width digits). The page shows SOL and lamports side by side. The window is in seconds, labelled as seconds.

**Plain-English summaries are true to the program source**
- close sends all the vault's lamports (`close.rs:31–41`), and `close = owner` returns all the Rules lamports and deletes the account.
- withdraw works while paused (`withdraw.rs:30–31`) and keeps the floor.
- set_rules drops the records that expired under the old window first and keeps the ones that still count (`set_rules.rs:28–36`).
- initialize tops up only the shortfall (`initialize.rs:69`), starts unpaused with no sellers, and "no agent" means nobody can pay (`pay.rs:48`).
- deposit and fund agent are System transfers that don't call agent_wallet.

**States**

| State | What the page does |
|---|---|
| No vault | Only "Create" is offered |
| Invalid Rules | Every action is off |
| No agent | "Fund agent" and "Remove agent" are disabled |
| Paused | "Unpause" is offered and Withdraw stays enabled |
| Program missing | Danger banner, every Review button disabled |
| Panel open | Everything is disabled |

**Local warnings and error decoding**
- The local warnings mirror the program's validation and never block, so the simulation has the last word:
  - `InvalidCaps` (both cases) and `InvalidWindow`
  - `TooManySellers`, `DuplicateSeller`, and `SellerNotAllowed` (including the current agent key)
  - `AgentNotAllowed` (including approved sellers)
  - `ZeroAmount` and `InsufficientVaultFunds`
- Errors:
  - The names and messages of all 15 program errors (6000–6014) come straight from the IDL.
  - Anchor errors are matched by error number.
  - A System Program failure inside the program's own call (a second `initialize` → `AccountAlreadyInUse`) is credited to the System Program correctly.
  - The extra compute-budget instruction in v0 transactions doesn't shift which program an error is credited to (pinned in e2e).

**Confirmation panel and receipts**
- The panel reads the accounts and their roles from the planned message itself, including the compute-budget instruction in v0. It shows amounts in SOL and lamports, the network, and the fee with its source. The sign button appears only in the `ready` stage.
- Receipts:
  - kept in localStorage, keyed by the owner
  - signatures re-checked on load, list capped at 50
  - Explorer links use `cluster=devnet`
- The close warning appears in two places: a checkbox in front of "Review" and a red callout in the panel.

**Template and network**
- Same as the A·03 template (`projects/02-first-program/app/src/solana.ts`):
  - a `walletSigner` filtered to Phantom on `solana:devnet`
  - v1 when `supportedTransactionVersions` has 1, else v0
- Devnet only: the RPC and the wallet chain are hard-coded, and the dev server listens on localhost only.

## Not covered

- The headless screenshot (skipped at the coordinator's request).
- `npm run devnet-check` (it needs the owner's address).
- Any Phantom signing flow.
- The readability on film was not judged.

# Design: the `agent_wallet` program

_Phase 1 design, decided 2026-12-10 and revised the same day after two independent audits (reports: [phase 1 reviews](https://github.com/danielrdz7274-crypto/solana-learning/tree/main/pipelines/A-build/stages/04_first-project/output/phase1)). Spec and build plan: [stage output](https://github.com/danielrdz7274-crypto/solana-learning/tree/main/pipelines/A-build/stages/04_first-project/output)._
_Unaudited learning project. Devnet only._

## What the program does

An owner creates one vault. The vault holds SOL. A separate **agent key** can ask the program to pay a seller from the vault. The program pays only if every rule passes. The owner can change the rules, pause payments, swap the agent key, and take the money back at any time.

## Accounts

Both are PDAs (addresses the program derives and controls; they have no private key).

| Account | Seeds | Owned by | Holds |
|---|---|---|---|
| `Rules` | `["rules", owner]` | This program | All the settings and the recent-payment list |
| Vault | `["vault", owner]` | The System Program | Only SOL. No data. |

The vault holds no data on purpose. The System Program refuses to transfer SOL out of an account that stores data. A data-less vault lets the program pay with a normal System Program transfer, signed with the vault's seeds.

One vault per owner.

### `Rules` fields

| Field | Type | Meaning |
|---|---|---|
| `owner` | `Pubkey` | The only key that can change anything |
| `agent` | `Option<Pubkey>` | The only key that can call `pay`. `None` means no agent can pay. |
| `paused` | `bool` | When true, `pay` is refused |
| `per_payment_cap` | `u64` | Most lamports in one payment |
| `daily_cap` | `u64` | Most lamports across the rolling window |
| `window_seconds` | `i64` | Length of the rolling window. 86,400 is a real day. |
| `sellers` | up to 8 `Pubkey`s | Approved recipients |
| `payments` | 16 × `{ timestamp: i64, amount: u64 }` | Recent payments. `amount == 0` marks an empty slot. |
| `bump`, `vault_bump` | `u8` | Stored PDA bumps |

All amounts are in **lamports** (1 SOL = 1,000,000,000 lamports). The program never deals in SOL.

## Constants

| Name | Value | Why |
|---|---|---|
| `MAX_SELLERS` | 8 | The list lives in the account, so it needs a fixed size |
| `MAX_PAYMENTS_PER_WINDOW` | 16 | Same reason, for the payment list |
| `MIN_WINDOW_SECONDS` | 60 | A shorter window would make the daily cap meaningless |
| `MAX_WINDOW_SECONDS` | 2,592,000 (30 days) | A sanity limit |

## Instructions

| Instruction | Signer | Arguments | What it does |
|---|---|---|---|
| `initialize` | Owner | `agent: Option<Pubkey>`, `per_payment_cap`, `daily_cap`, `window_seconds` | Creates `Rules`. Tops the vault up to the rent floor. Starts unpaused with no sellers. |
| `set_rules` | Owner | `per_payment_cap`, `daily_cap`, `window_seconds` | First drops the payments that have expired under the **old** window. Then changes the caps and the window. **Never clears a payment that still counts.** |
| `set_sellers` | Owner | `sellers: Vec<Pubkey>` | Replaces the approved list |
| `set_agent` | Owner | `agent: Option<Pubkey>` | Replaces or removes the agent key |
| `set_paused` | Owner | `paused: bool` | Turns payments off or on |
| `pay` | Agent | `amount: u64` | Runs the checks below, then moves `amount` from the vault to the seller |
| `withdraw` | Owner | `amount: u64` | Moves `amount` from the vault to the owner. **Works while paused.** A zero amount gets `ZeroAmount`. |
| `close` | Owner | — | Sends everything in the vault to the owner and closes `Rules`, returning its rent |

Deposits need no instruction. Anyone can send SOL to the vault address.

`close` is an addition to the build plan. Without it, the rent in both accounts would be locked for good, as it is in the A·03 counter.

### Validation for `initialize` and `set_rules`

- `per_payment_cap > 0`, else `InvalidCaps`
- `daily_cap >= per_payment_cap`, else `InvalidCaps`
- `MIN_WINDOW_SECONDS <= window_seconds <= MAX_WINDOW_SECONDS`, else `InvalidWindow`

### Validation for `set_sellers`

Checked in this order:

- At most 8, else `TooManySellers`
- No duplicates, else `DuplicateSeller`
- None of them is this owner's vault, this owner's `Rules` account, or the current agent key, else `SellerNotAllowed`

Why the third rule: a payment to the vault uses up budget and moves nothing. A payment to `Rules` puts SOL where only `close` can get it back. And if the agent key is an approved seller, a stolen agent key can pay itself.

### Validation for the agent key (`initialize` and `set_agent`)

- The agent is not this owner's vault or `Rules` account, and is not on the approved-seller list, else `AgentNotAllowed`
- `None` is always allowed

### Order of validation errors

`initialize` and `set_rules` check in this order: `InvalidCaps` (zero per-payment cap), `InvalidCaps` (daily cap below per-payment cap), `InvalidWindow`. `initialize` checks the agent key after those.

## The checks in `pay`, in this exact order

The order is part of the design. The tests pin it, and the demo relies on it.

| # | Check | Error if it fails |
|---|---|---|
| 1 | The signer is the stored agent | `NotTheAgent` (also when `agent` is `None`) |
| 2 | Not paused | `Paused` |
| 3 | `amount > 0` | `ZeroAmount` |
| 4 | `amount <= per_payment_cap` | `OverPerPaymentCap` |
| 5 | Spent in the window + `amount <= daily_cap` | `DailyCapReached` |
| 6 | The seller is on the approved list | `SellerNotApproved` |
| 7 | The payment list has a free slot | `TooManyPayments` |
| 8 | The vault keeps at least its rent floor afterwards | `InsufficientVaultFunds` |

If any check fails, the whole transaction fails. No SOL moves and `Rules` does not change.

On success the program records `{ now, amount }` in a free slot, transfers the SOL, and emits a `PaymentMade` event.

## The rolling window

- `now` is `Clock::get()?.unix_timestamp`.
- A recorded payment counts while `now - timestamp < window_seconds`. It expires at exactly `timestamp + window_seconds`.
- If a timestamp is in the future (the clock went backwards), the payment still counts. Never treat it as expired.
- "Spent in the window" is the sum of the amounts that still count.
- Expired slots are cleared during `pay`, before the free-slot check.
- This is a true rolling window. There is no reset moment, so there is no "spend at 23:59 and again at 00:01" gap.

**Changing the window length.** `set_rules` first drops every payment that has already expired under the old window, then applies the new length. So:

- If the owner shortens the window, older payments expire sooner.
- If the owner lengthens it, payments that still counted keep counting, for longer. Payments that had already expired never come back, whether or not the agent paid anything in between.

## The rent floor

Solana requires every account to hold a minimum balance (rent) or exactly zero. The vault's floor is `Rent::get()?.minimum_balance(0)`.

- `initialize` transfers only the shortfall from the owner to the vault, in case someone funded the address earlier.
- `pay` and `withdraw` may never take the vault below the floor. Both fail with `InsufficientVaultFunds`.
- `close` is the only way to empty the vault completely.

A payment to a seller account that doesn't exist yet, for less than that account's own rent minimum, fails in the Solana runtime, not with a program error. Sellers should be funded accounts.

## Errors

`NotTheAgent`, `Paused`, `ZeroAmount`, `OverPerPaymentCap`, `DailyCapReached`, `SellerNotApproved`, `TooManyPayments`, `InsufficientVaultFunds`, `InvalidCaps`, `InvalidWindow`, `TooManySellers`, `DuplicateSeller`, `MathOverflow`, `SellerNotAllowed`, `AgentNotAllowed`. New errors are added at the end, so existing error numbers never change.

A wrong owner is rejected by Anchor's own account checks (`has_one` plus the PDA seeds), with Anchor's own error.

All arithmetic is checked. Overflow returns `MathOverflow`. One exception, on purpose: the vault top-up in `initialize` uses a saturating subtraction, because a vault that already holds more than the floor simply needs no top-up.

## Events

Emitted with `emit!`:

- `VaultCreated { owner, agent, per_payment_cap, daily_cap, window_seconds }`, from `initialize`
- `VaultClosed { owner, returned_lamports }`, from `close`. `returned_lamports` is what left the vault; the `Rules` rent is returned on top.
- `PaymentMade { owner, agent, seller, amount, spent_in_window, timestamp }`. `spent_in_window` includes this payment.
- `RulesChanged { owner, per_payment_cap, daily_cap, window_seconds }`
- `SellersChanged { owner, count }`
- `AgentChanged { owner, agent }`
- `PausedChanged { owner, paused }`
- `Withdrawn { owner, amount }`

**Events are log lines, and log lines can be imitated.** Another program called in the same transaction can print a line that looks like one of these events. Any client that shows events (the live feed in phase 4) must read them only from this program's own invocation in the transaction logs, and should confirm a payment from the balance change as well.

## What the owner can and cannot be protected from

- A stolen **agent** key can spend at most what the caps allow, to approved sellers only, until the owner pauses or swaps the key.
- A stolen **owner** key can do anything. So can whoever holds the program's upgrade authority. The program does not defend against either.
- The program cannot tell a wise purchase from a wasteful one. A payment inside every rule goes through.

## Known limits (found by the phase 1 audit, accepted)

- **A stolen agent key can block payments for one window.** Sixteen payments of 1 lamport fill the payment list, and every later payment gets `TooManyPayments` until the oldest one expires. This gives a thief nothing new: spending the whole daily cap blocks payments in the same way. The owner's answer to both is to swap the agent key and wait out the window.
- **The owner can reset the amount spent.** `close` followed by a fresh `initialize` starts with an empty payment list. Only the owner can do this, and the owner could raise the caps anyway.
- **`initialize` relies on a newer network feature when the `Rules` address already holds SOL.** If a stranger sends SOL to an owner's `Rules` address before `initialize`, account creation still works on devnet and mainnet (checked 2026-12-10), where prefunded account creation is active. On an old local validator without that feature, `initialize` would fail for that owner.

## Tests (LiteSVM, with the clock set by the test)

Each test asserts the exact error code and that balances and `Rules` are unchanged after a refusal.

**The nine rows from the spec:**

| Row | Test | Expected |
|---|---|---|
| 1 | A normal purchase inside the rules | Paid: balances move, the payment is recorded |
| 2 | The agent asks for 1,000× the intended amount | `OverPerPaymentCap` |
| 3 | A tricked agent asks for an expensive item, far over the cap | `OverPerPaymentCap` |
| 4 | A seller overcharges, just over the cap (cap + 1 lamport) | `OverPerPaymentCap` |
| 5 | Payment to a seller that isn't approved | `SellerNotApproved` |
| 6 | Small payments in a row cross the daily cap | The crossing payment gets `DailyCapReached` |
| 7 | A stolen agent key: pays its own address, then drains to an approved seller, then the owner pauses | `SellerNotApproved`, then payments up to the cap, then `DailyCapReached`, then `Paused` |
| 8 | The window boundary: a full cap spent, then tries at `window - 1` seconds and at `window` seconds | Refused, then paid. Also: payments spread over time expire one by one, never all at once. |
| 9 | A wasteful purchase that is inside every rule | Paid |

**Also required:**

- Only the owner can call `set_rules`, `set_sellers`, `set_agent`, `set_paused`, `withdraw`, `close`. The agent and a stranger are both refused.
- A stranger cannot call `pay`. With `agent = None`, nobody can.
- After `set_agent`, the old key is refused and the new key works.
- `set_rules` does not reset the amount already spent.
- `withdraw` works while paused. `pay` does not.
- The rent floor holds for `pay` and `withdraw`.
- The 17th payment inside one window gets `TooManyPayments`. After the oldest expires, a payment works again.
- The check order: a request that breaks several rules gets the first error in the table above.
- `initialize` twice for the same owner fails. Two different owners get two separate vaults that don't affect each other.
- `close` returns the vault's SOL and the `Rules` rent to the owner.
- Bad inputs: `InvalidCaps`, `InvalidWindow`, `TooManySellers`, `DuplicateSeller`, `ZeroAmount`.

**Added after the audit:**

- Lengthening the window: two vaults with the same payment history behave the same after `set_rules`, whether or not the agent paid in between. An expired payment never counts again.
- `set_sellers` refuses the vault, the `Rules` account and the current agent key (`SellerNotAllowed`).
- `set_agent` and `initialize` refuse an agent that is the vault, the `Rules` account or an approved seller (`AgentNotAllowed`). `None` still works.
- `withdraw(0)` gets `ZeroAmount`.
- `initialize` emits `VaultCreated` and `close` emits `VaultClosed`.
- Several `pay` instructions in one transaction cannot beat the daily cap: the one that crosses it fails, and the whole transaction is undone.
- Sixteen 1-lamport payments fill the list (the known limit above): the next payment gets `TooManyPayments`, and works again after the oldest expires.
- `close` then `initialize` starts with an empty payment list (the known limit above), and only the owner can do it.

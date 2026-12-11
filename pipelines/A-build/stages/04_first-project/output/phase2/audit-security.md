# Security audit: the owner page (A·04 phase 2)

_2026-12-11 · independent review of `projects/03-agent-with-a-wallet/app/` · review only, no repo file changed except this report_

**Scope.** The page that signs devnet transactions with Phantom. The `agent_wallet` program is treated as already audited. Following a mid-review instruction to finish faster, the depth went to items 1–5 of the brief: what you see is what you sign, the devnet lock, amounts and addresses, untrusted data, misleading errors. Supply chain and scripts got a quick pass. Proof-of-concept code was written only for medium or higher.

**Verdict.** No critical or high finding. The core path is sound:
- Inputs are captured once.
- The instruction list shown is read from the planned message.
- Nothing can be signed unless that plan's own simulation passed.
- Kit re-simulates before Phantom opens.
- Everything is pinned to devnet.

The one finding worth fixing before the owner signs is **PS-1**. After a send whose confirmation fails, the page says "didn't go through", which can lead to a duplicate deposit, withdraw or fund.

| Severity | Count |
|---|---|
| Critical | 0 |
| High | 0 |
| Medium | 1 |
| Low | 4 |
| Info | 4 |

**What was run:**
- `npm run typecheck`: passed.
- `npm run devnet-check -- DbNw…XuNh`: "All devnet checks passed". The planned v0 `initialize` was `[ComputeBudget, agent_wallet]` and passed simulation. A v1 `set_paused` refusal was decoded as Anchor `AccountNotInitialized (3012)`.
- One PoC, in a temp folder outside the repo.

**Not run:** `npm run build` and `npm run smoke`, because of the narrowed scope; the other auditor covers the build.

---

## Findings

### PS-1 · Medium · A transaction that was sent but not confirmed is reported as "didn't go through"

**Where:**
- `src/chain/errors.ts:172-173`, the fallback text of `explainSendError`.
- `src/App.tsx:111-112`, the `catch` branch of `sign()`: no receipt and no Explorer link.

**What's wrong.** Kit's executor gets Phantom's signature, then records `context.signature`, then calls `sendAndConfirmTransaction` (`@solana/kit-plugin-rpc` `transaction-plan-executor.ts:171-177`). If something fails *after* the send, Kit throws `FAILED_TO_SEND_TRANSACTION` with the signature still inside the error. Examples: the devnet websocket drops, the confirmation subscription errors, or the tab's network blips.

The page matches none of its special cases. It prints:
- `It didn't go through: …`
- no receipt
- no Explorer link

The transaction may well have landed.

**Failure scenario:**
1. The owner deposits 0.1 SOL. Phantom signs and the RPC accepts the transaction.
2. The public devnet websocket (`wss://api.devnet.solana.com`, often rate-limited) closes before confirmation.
3. The panel says "It didn't go through".
4. The owner clicks Cancel and reviews the deposit again. The page re-reads devnet only every 20 s, so the balance can still look unchanged.
5. The owner signs again: 0.2 SOL has now moved.

The same applies to Fund agent and Withdraw. On devnet the cost is duplicated devnet SOL (recoverable for deposit and withdraw). The habit it teaches, "the page said it failed, so retry", is the dangerous part.

A related wording problem: when a transaction lands but fails on-chain, the text is "Refused: X. … Nothing changed." That is not quite true, because the network fee was charged. Since Kit sends with `skipPreflight: true` after its estimate simulation, this case is possible.

**Proof.** The PoC builds the error with Kit's own `failedSingleTransactionPlanResult` and `createFailedToSendTransactionError`, the same factories the executor uses. The cause is `RPC_SUBSCRIPTIONS__CHANNEL_CONNECTION_CLOSED`. The PoC passes the error to the page's `explainSendError`, bundled from `src/chain/errors.ts` as is:
```
signature in the thrown error context : true
page shows                            : "It didn't go through: Failed to send transaction (5555…5555): WebSocket connection closed"
receipt saved / explorer link offered : no (App.tsx sign() catch branch only sets send-failed)
```
In a production build (`npm run build`), Kit's messages become "Solana error #…; Decode this error…". The signature is then not even readable.

**Fix:**
- In `sign()`'s `catch`, look for a signature in the error chain. It is at `error.context.transactionPlanResult.context.signature` when `isSolanaError(error, SOLANA_ERROR__FAILED_TO_SEND_TRANSACTION)`.
- If there is one, show "Sent, but not confirmed yet: check Explorer before trying again". Give the Explorer link and save a receipt marked "unconfirmed".
- Optionally poll `getSignatureStatuses` once or twice and settle the outcome.
- Say "didn't go through" only when there's no signature, or when the error is `BLOCK_HEIGHT_EXCEEDED` (expired).
- For a failure that landed on-chain, say "Refused on-chain: X. Only the network fee was charged."

---

### PS-2 · Low · The owner context doesn't check that the wallet that signs is the wallet that was read

**Where:**
- `src/App.tsx:74-78`, `context()`.
- `src/App.tsx:103-116`, `sign()`.
- `src/App.tsx:109`, the receipt.

**What's wrong.** `context()` takes the signer from `pickSender().client.identity`, which is always the wallet's *current* account. It takes the PDAs from `data.owner.addresses`, which come from the *last read*. Nothing asserts that `data.owner.owner === identity.address`.

After a Phantom account switch, the old data stays in place for one render. The clean-up runs in `useVaultData`'s effect, line 34. If a Review lands in that window, a Deposit would be planned as a transfer from account B to account A's vault. That still simulates fine. The panel labels the destination "Vault (PDA)" without saying whose. In practice the window is one render, so it's hard to hit by hand. That's why this is Low.

A second, easier case: switching accounts while the panel is at "Approve in Phantom…".
- The effect clears the panel (`App.tsx:66-69`), but `signAndSend` keeps going with account A's signer.
- The outcome (success or failure) is then shown nowhere.
- On success, `addReceipt(me, …)` writes to A's list (the `me` captured in the closure), and `setReceipts` puts A's list on screen while B is connected.

**Fix:**
- In `context()`, throw if `data.owner.owner !== identity.address`.
- In `sign()`, refuse unless `planned.message.feePayer.address === me` (the current one).
- Pass an `AbortSignal` to `signAndSend`, and abort it from the `[me]` effect.

---

### PS-3 · Low · The signed bytes are never compared with the message that was shown and simulated

**Where:**
- `src/wallet.ts:33-41`.
- `src/chain/tx.ts:1-5`.
- `src/components/ConfirmPanel.tsx:131-136`, "Phantom will now show the same transaction".
- `README.md` ("simulated on devnet before Phantom is asked to sign").

**What's wrong.** The message sent is the planned message, with the same instructions, accounts and fee payer. But:
1. Kit's executor replaces the blockhash and the compute-unit limit (and for v1 the loaded-data limit), then re-simulates. That re-simulation is the real gate: it throws before Phantom if it fails, which is good.
2. Phantom is a *modifying* signer: Kit's `modifyAndSignTransactions` (`@solana/wallet-account-signer`). Kit accepts whatever message Phantom returns, for example with a priority fee or extra instructions added.
3. Kit then sends with `skipPreflight: true`, because it simulated to estimate. So a message changed by the wallet is broadcast without any simulation and without comparison.

The wallet already holds the key, so this isn't a new trust boundary. But the page's promise ("the same transaction", "the exact message") is stronger than what the code enforces.

**Fix.** Sign and send in two steps:
- Sign with `rpcTransactionPlanSigningExecutor` / `client.signTransaction`.
- Decode the signed `messageBytes` and check that the non-compute-budget instructions (program, accounts, data), the fee payer and the blockhash match the planned message. Refuse if they don't.
- Then `sendAndConfirmTransaction` with preflight on.

At minimum, reword the copy to say that Phantom may add a priority fee, and that the page re-simulates just before Phantom opens.

---

### PS-4 · Low · The agent key accepts addresses that can never sign, and "Fund agent" would strand SOL there

**Where:**
- `src/chain/sol.ts:100-105`, `parseAddress`.
- `src/chain/actions.ts:75-85`, `agentWarnings`.
- `src/chain/actions.ts:269-282`, `buildFundAgent`.

**What's wrong.** Any valid base58 address of 32 bytes is accepted as the agent, including off-curve addresses (PDAs, or about half of all random 32-byte strings). No private key exists for those. The program doesn't check this either.

Solana addresses have no checksum. So a bad paste is accepted as long as it decodes:
- The agent can never pay. That fails safe.
- "Fund agent" then sends real (devnet) SOL to an address nobody can ever sign for.

**Fix.** In `agentWarnings`, or as a hard block in the Agent and Create forms, use Kit's `isOffCurveAddress(agent)`: "This address can't sign, so it can't be an agent key." Optionally also show the first and last 4 characters next to the field, so the owner can compare them with the key they generated.

---

### PS-5 · Low · `smoke-setup.mjs`: the tar extractor's path check misses Windows `..\`, and the tarball isn't compared with the lockfile

**Where:**
- `scripts/smoke-setup.mjs:108-109`.
- `scripts/smoke-setup.mjs:71`.

**What's wrong:**
- The check refuses names starting with `/` and `..` segments split on `/` only. This extraction runs in **Windows** Node, where `path.join` also treats `\` as a separator.
- `npm pack` checks the download against the registry's own metadata, not against the `sha512` pinned in `package-lock.json` for `litesvm-linux-x64-gnu@1.6.4`. A substituted tarball would therefore pass.
- Exploiting either needs a malicious npm tarball, so this is Low.

**Proof:**
```
passes the script's check: true
win32 join -> C:\x\evil.txt        (dest C:\x\app\.local\litesvm-linux-x64-gnu-1.6.4, entry "..\..\..\evil.txt")
```

**Fix:**
- Also reject names containing `\` or `:`.
- After `join`, check `resolve(out).startsWith(resolve(dest) + sep)`.
- Compare `sha512` of the `.tgz` with `package-lock.json` → `packages["node_modules/litesvm-linux-x64-gnu"].integrity` before extracting.

---

### PS-6 · Info · The page can't see Phantom's network, and its copy trains "click through the warning"

**Where:**
- `src/components/ConfirmPanel.tsx:145-150`.
- `src/App.tsx:39-41`.

**What's wrong.** Wallet Standard doesn't expose which cluster Phantom's UI is on. If Phantom is left on Mainnet:
- The transaction still can't land on mainnet. It carries a devnet blockhash, and the page broadcasts it itself through the devnet RPC, because Kit uses `solana:signTransaction`, not sign-and-send.
- But Phantom will show a mainnet simulation, likely as a failure or an alarming warning.

The panel says Phantom "will probably warn… That's expected". That's right for "unknown program", but too broad as a habit.

**Fix.** Be specific:
- An "unknown / unverified program" warning is expected.
- A "this transaction will fail" warning, a Mainnet label, or balance changes that differ from the panel are **not** expected: press Cancel in Phantom.

---

### PS-7 · Info · Some amounts on the panel come from the last read (up to 20 s old)

**Where:**
- `src/chain/actions.ts:233-249`, Close: "Vault → your wallet (everything)".
- `src/chain/actions.ts:94`, the Initialize top-up.

**What's wrong.** These lines use the balances from the last poll. Close moves whatever the vault holds *at execution time*. That could be different if the agent paid, or someone deposited, in between. The word "everything" makes this honest enough.

**Fix (optional).** Label these "about X (as of HH:MM:SS)", or re-read the balances just before planning.

---

### PS-8 · Info · No timeout or way out while waiting for Phantom

**Where:**
- `src/components/ConfirmPanel.tsx:181`: Cancel is disabled while signing.
- `src/App.tsx:108`: no `AbortSignal`.

**What's wrong.** If Phantom's popup is closed in a way that never resolves, the page is stuck at "Approve in Phantom…" until reload. Reloading after a send loses the receipt (see PS-1).

**Fix.** Pass an `AbortSignal`, and offer "Stop waiting" after about 60 s. That button only abandons the wait; it should say so.

---

### PS-9 · Info · Wallet choice is by display name

**Where:** `src/wallet.ts:12-14`: `filter: wallet.name === 'Phantom'`, then `wallets[0]`.

**What's wrong.** Any browser extension can register a Wallet Standard wallet named "Phantom". A malicious extension can already do worse, so this is only a note for the README's "Phantom must be…" guidance. Keep extensions minimal in the browser used for signing.

---

## Checked and fine

**What you see is what you sign**
- Each action's inputs are parsed once, at the Review click. The same values feed both the plain-English lines and the instruction builder. Editing a field after Review changes nothing, and Review buttons are disabled while the panel is open.
- The panel's account list is rebuilt from the *planned* message's instructions (`App.tsx:91`), not from a hand-written list.
- The Sign button exists only at stage `ready`. That is set only when *this* plan's simulation passed (`c.plan === plan` guards).
- Cancel is disabled during simulating and signing, so an overlapping review can't swap the planned message.
- `planTransaction` does no I/O, so `planned` is set before any user input is possible.
- A change of `me` (account switch or disconnect) clears both the panel and the planned message.
- Double-submit: the button is disabled at `signing`, and there's a stage guard in `sign()`.
- Kit's executor re-simulates before Phantom and throws on failure (`skipPreflight` defaults to false): `kit-plugin-rpc` `transaction-plan-executor.ts:279-302`.

**Error indexes**
- For v0, the planner puts the provisory compute-unit instruction at index 0. `setTransactionMessageComputeUnitLimit` replaces it in place.
- For v1, the limits live in the message header.
- So `programsOf(message)[i]` matches the simulated instruction `i`. devnet-check showed `[ComputeBudget, agent_wallet]` and a correctly decoded `AccountNotInitialized`.

**Devnet lock**
- The RPC `https://api.devnet.solana.com`, the websocket derived from it (`wss://…devnet…`), the wallet chain `solana:devnet` and every Explorer link (`?cluster=devnet`) are hard-coded.
- No env var, query string or `localStorage` value can change them.
- The signer refuses an account without the `solana:devnet` chain.
- Signing uses `solana:signTransaction`, and the page broadcasts through devnet itself.
- The devnet blockhash makes a mainnet landing impossible.

**Amounts**
- `parseSol`: ASCII digits only (JS `\d`), at most 9 decimals, no floats, no signs or exponents, capped at u64. All BigInt.
- Window: whole seconds, capped at i64. The program checks the range.
- A zero amount is blocked for Deposit and Fund agent, and warned for Withdraw (the simulation refuses `ZeroAmount`).

**Addresses**
- The vault and Rules PDAs come from the generated `findRulesPda` / `findVaultPda`, applied to the connected `me` (`read.ts:120`).
- The program address is the same in the IDL, `declare_id!` and the generated client: `BqyQ…7Urg`.
- Fund agent's destination is the agent from the validated Rules account, not from a form field.

**Untrusted on-chain data**
- The Rules account must:
  - be owned by the program,
  - be exactly 616 bytes,
  - have the right discriminator,
  - decode,
  - name the expected owner,
  - and have ≤ 8 sellers and exactly 16 payment slots.
- The Clock must be owned by the Sysvar program.
- Everything is rendered as React text: no `dangerouslySetInnerHTML`, `innerHTML` or `eval` anywhere in `src/`. Logs go in `<pre>` as text.
- Explorer links are a fixed `https://explorer.solana.com/…` plus a base58 value.

**Errors**
- The program's codes 6000–6014 are named from the IDL only when the failing instruction's program is `agent_wallet`.
- Anchor errors are matched to the code they report.
- System Program errors inside a CPI are recognised by the log line.
- A failed or erroring simulation never shows as success (`stage: ok ? 'ready' : 'refused'`, plus `prep-error`).

**Receipts and secrets**
- `localStorage` holds only the action label, the time and the signature, keyed by owner. Entries are re-validated on load: a base58 signature that decodes to 64 bytes, with length caps.
- There are no keys, `.env` or key files in `app/`.
- `.gitignore` covers `.env*`, `.local`, `*.so` and `dist`. The root `.gitignore` covers `wallet.json` and `*-keypair.json` (checked with `git check-ignore`).
- The smoke test uses throwaway keys and LiteSVM airdrops.

**Supply chain (quick pass)**
- `package.json` pins every version exactly.
- `package-lock.json`: all 201 entries resolve to `registry.npmjs.org`, with integrity.
- The only install script is `fsevents` (macOS-only optional, not installed on Windows).
- The publishers are the expected ones (`@solana/*`, `@solana-program/system`, `@codama/*`, `litesvm`, `vite`, `react`).

**Scripts**
- `smoke-setup.mjs` reads exactly one fixed WSL path (`$HOME/build/agent-with-a-wallet/target/deploy/agent_wallet.so`), never the keypair beside it.
- It checks the ELF magic and writes only under `app/.local/` (apart from PS-5).
- `smoke-run.mjs` passes its WSL script on stdin, so no quoting crosses the boundary.
- `devnet-check` uses a no-op signer and only reads and simulates.

**Dev server**
- Bound to `localhost`, with `strictPort`.

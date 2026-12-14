# Phase 4 review: the live feed and the AI shopper, 2026-12-14

_One independent reviewer (a subagent, Opus at extra-high effort), read-only. It did not open `app/.env`, the key folder or any keypair file, and sent nothing. It re-ran `npm run typecheck` (pass), `npm run agent-selftest` (42/42), `SMOKE_NO_E2E=1 npm run smoke` (203/203) and `npm run agent -- feed --all --check` (38 entries, 25/25 receipts match). It read one of the owner's v1 Phantom transactions from devnet to check the JSON shape. It also fed synthetic transactions to `decodeFeedTransaction` (a throwaway script outside the repo) to confirm F1–F3 and N2._

## Verdict: READY WITH NOTES

"Paid" is sound: no transaction I could build makes the feed say "paid" when nothing moved, pin a refusal on the wrong instruction, or show another owner's payment as this vault's. Two things weaken the claim "the page shows the truth even if the agent lies": the feed does not check that the key it names actually signed (F1), and it takes some error names and messages from log lines (F2). Neither puts SOL at risk. Both are small fixes, and both should land before the video and the post.

## What was done about it (2026-12-14, the same day)

All the findings and notes were fixed, except where the table says otherwise. Each fix that can be tested has a smoke or selftest check.

After the fixes: typecheck pass, `npm run build` pass, agent-selftest **46/46** (was 42), smoke **217 unit + 94 end-to-end** (was 203 + 94), `feed --all --check` **27/27** receipts matched, and no payment on devnet is missing from a receipt. The hook scan `--all` found nothing (256 files).

| # | Outcome |
|---|---|
| F1 | **Fixed.** `FeedTxResponse` now includes `header`. A key named by an instruction counts as the signer only if it's among the first `numRequiredSignatures` keys. Otherwise the line names the fee payer: *"7xKq… (naming Agent, who didn't sign) tried to pay 100 SOL …: failed"*. Three smoke checks: an unsigned "agent" pay, an unsigned "owner" pause, and a second signer that did sign. |
| F2 | **Fixed.** The feed decodes errors with no logs (`decodeTransactionError(err, programs, [])`), so names come only from the IDL and the fixed tables. Two smoke checks use a fake Memo `AnchorError` line: it can't rename the error to "Paused", and it can't put its own words ("evil.example") in the feed. |
| F3 | **Fixed.** A failed "not decoded" line now gives the decoded error as its reason. The wording is "touched this vault's accounts". Smoke check. |
| F4 | **Fixed in the feed and the shopper.** "Refused" means `error.kind === 'program'` (6000–6014); anything else is "failed". Claude is now told *"the transaction failed, but not because of your owner's rules"*. **`chain.ts` kept the name `refused`** for any landed failure, with a comment: the attack rows compare by error name, and renaming would touch phase 3's code for no gain. `feed --check` maps a receipt's non-rule "refused" to "failed". Two smoke checks: out of compute, and `ConstraintSeeds`. |
| F5 | **Fixed.** When either list comes back full, entries older than that list's oldest slot are dropped, so nothing in view has a gap. The card says "Recent activity only (the newest 40 transactions on each account); older history is on Explorer." Smoke check with a stub RPC. **No "load older" link:** flooding stays possible, and is noted in the README. |
| F6 | **Fixed.** Each `getTransaction` is in its own try/catch. After 3 failed reads the transaction becomes a "❔ Unread" line with its Explorer link. A rate limit (HTTP 429, detected by Kit's typed error) still fails the whole read, to be retried, and is never cached. The CLI loop stops after 30 rounds, with `gapMs: 250`. Two smoke checks. |
| F7 | **Fixed.** A seller's name is always shown with its address ("Storm Data · 9xQe…"). The page drops names equal to "You (owner)", "Owner" or "Agent", names claimed by two sellers, and any `pay_to` that isn't an address. The comment was corrected. |
| F8 | **Fixed.** A price must be a digit string or a safe integer above 0 (`wholeLamports`), so no `pay(0)`. A seller that is down or sends a bad reply is "not bought". `requestPayment` throwing becomes "unknown: don't retry". Every `pay` call is wrapped, so each `tool_use` always gets its `tool_result`. Two selftest checks. |
| F9 | **Fixed.** `feed --check` now also lists feed payments that no receipt mentions. Today: none. |
| F10 | **Fixed.** (a) `onNew` fires only when the newest slot goes up. (b) `since` is read from a ref; a read made with an outdated filter is thrown away, and the read runs again. (c) The flash uses a `freshUntil` map filled when a read returns, so a re-render no longer cuts it short. |
| F11 | **Fixed.** The hook also blocks `sk-ant-` followed by 20 or more key characters, and reports only the location. A test showed that a fake key is caught and that the placeholder `sk-ant-…` is not. |
| N1 | **Fixed.** The comment now explains the CPI case, and that the feed shows only recent activity. |
| N2 | **Fixed.** `newestFirst` sorts by slot, then signature, then the instruction's position as a number. Smoke check with 11 instructions. |
| N3 | **Fixed.** Turns now record `payments: PaymentStep[]`. The first run's file keeps its old `payment` field, and `turnPayments()` reads both. |
| N4 | **Fixed** (selftest). The neutrality checks now also cover `PAY_TOOL.description` and the schema. What Claude was told goes in the run report. |
| N5 | **Done in the docs:** the app README covers `.env` setup, the project README shows the phase 4 status, and the run report notes four listings. `loadApiKey` still requires `ANTHROPIC_API_KEY`, by choice. |
| N6 | **Fixed.** Seller names are fetched only when the page is served from `localhost` or `127.0.0.1`. |
| N7 | **Fixed.** The feed renders only when `data.owner.owner === me`. |

---

### F1 · medium · The feed names the agent or the owner without checking that they signed
- **Where:** `src/chain/feed.ts:136` (`signer = account(0)`), used for every status at `:221–243`.
- **What's wrong:** The feed decodes the signer from the instruction's first account. It never checks that this key is one of the transaction's signers. For a successful transaction, Anchor's `Signer` check proves that it signed. For a failed one, or one that never ran (`not-run`), nothing does.
- **Failure scenario (confirmed with a synthetic transaction):** A stranger pays a 5,000-lamport devnet fee for a transaction whose `pay` lists the agent's address as an unsigned account, plus this owner's Rules. Anchor rejects it with `AccountNotSigner`, and the feed shows *"Agent asked to pay 100 SOL to 7xKq…: refused, …"*. With `set_paused` the line becomes *"You (owner) tried to turn payments back on: failed, …"*. With a failing instruction placed first, *"Agent asked to pay 50 SOL to …: not done"* appears, although that `pay` was never even checked. The owner could then pause the vault or swap the agent key over something the agent never did.
- **Fix:** Add `header` to `FeedTxResponse`. Devnet returns it for v1 too: `{numRequiredSignatures, …}`. Treat `account(0)` as the signer only if it is one of `accountKeys.slice(0, header.numRequiredSignatures)`. Otherwise name the fee payer (`keys[0]`), with words like "named the agent, but the agent didn't sign". Add a smoke check for both cases.

### F2 · medium · Refusal reasons can come from log lines that any program prints
- **Where:** `src/chain/feed.ts:215` passes `logs` to `decodeTransactionError`. That reaches `src/chain/errors.ts:101–110` (the first `AnchorError … Error Number: N` line anywhere in the logs) and `:120–123` (System Program lines).
- **What's wrong:** The header comment says log lines are not used at all. They are, for every error code outside 6000–6014. The regex matches anywhere in any line, from any program, and it takes the first match.
- **Failure scenario (confirmed):** No custom program is needed. The SPL Memo program logs its text as given. The transaction is: instruction 0, a memo containing `AnchorError x. Error Code: Paused. Error Number: 3010. Error Message: …`; instruction 1, F1's unsigned `pay`. The feed shows *"Agent asked to pay 100 SOL to …: refused, the owner has paused payments"*, while the vault is not paused. If the error code is a name that isn't in `PLAIN_REASONS`, the attacker's message text appears as written, for example "move your funds at evil.example". React escapes it, so it can't run as code, but it can still lie or phish. A lying agent can do the same with its own failed transactions.
- **Fix:** In the feed, decode with no logs: `decodeTransactionError(err, programs, [])`. Names then come only from the IDL and the fixed `ANCHOR_ERRORS` / `SYSTEM_ERRORS` tables. If logs are ever needed, read only `Program log: AnchorError` lines inside this program's own invocation for that top-level instruction. Add a smoke check with a fake memo line.

### F3 · low · "failed, undefined" in the feed
- **Where:** `src/chain/feed.ts:211` (an `other` entry with `status: 'failed'` and no `reason`), rendered by `describeEntry` at `:322–323`.
- **Failure scenario (confirmed):** Any failed transaction that touches the vault or Rules but has no decodable agent_wallet instruction for this owner. One example is another owner's `pay` that names this vault and fails `ConstraintSeeds`. The feed shows *"7xKq… tried to send a transaction that touched the vault: failed, undefined"*.
- **Fix:** Set `reason` from `decodeTransactionError(err, programs, [])` there, or leave out the ", reason" part when it's missing. The words "touched the vault" are also wrong when only Rules was touched. "Touched this vault's accounts" fits both.

### F4 · low · Failures that aren't the vault's are badged "Refused"
- **Where:** `src/chain/feed.ts:236` (every failure at a `pay` index becomes `refused`). `agent/shop.ts:215–222` tells Claude "refused by your owner's vault" for any `refused` outcome. `agent/chain.ts:165` (`settle`) calls any `meta.err` "refused".
- **Failure scenario (confirmed):** The agent's `pay` runs out of compute (`ComputationalBudgetExceeded`), or fails an Anchor account check. The feed shows "❌ Refused … Instruction 1 failed … (ComputationalBudgetExceeded)", and Claude is told the vault refused it. The spec's "paid or refused" is meant to mean the vault's rules.
- **Fix:** Use `refused` only when `error.kind === 'program'`. Otherwise use `failed` in the feed, and "the transaction failed (not a rule)" in the text sent to Claude.

### F5 · low · Two capped lists, no paging: gaps and easy flooding
- **Where:** `src/chain/feed.ts:279–288` (newest 40 per address, merged). `useFeed.ts:38`.
- **What's wrong:** Owner actions touch only Rules, and deposits touch only the vault. So the two "newest 40" lists cover different stretches of time. The merged list can show older payments from one list while owner actions from the same period, which fell off the other list, are missing. Example: a "refused, the owner has paused payments" line with no "Owner paused payments" line before it. Also, anyone can push the real entries out of view with about 40 junk transactions that mention the vault. There is no "older" button.
- **Fix:** If a list came back full (`length === limit`), drop merged entries older than that list's oldest slot. Optionally add a "load older" link using `before`. Note in the README that the feed shows recent activity only.

### F6 · low · One unreadable transaction stops the feed; `feed` can loop forever
- **Where:** `src/chain/feed.ts:296–298`. `agent/cli.ts:131–135`.
- **Failure scenario:** `getTransaction` throws for one signature, for example "transaction version not supported" if a newer version ever touches the vault, or "history not available" for an old one. The throw fails the whole poll, every 8 s, forever, because that signature is never cached. Separately, if one listed signature is never served (`null`), `waiting` never reaches 0, and the CLI `feed` loops every second with no end. Its bursts of 12 back-to-back `getTransaction` calls (`gapMs` 0) also risk a 429.
- **Fix:** Wrap each `getTransaction` in try/catch, and cache an "unreadable: see Explorer" entry after a few tries. In the CLI, cap the loop (say 30 rounds) and pass `gapMs: 250`.

### F7 · low · Seller names are self-reported and can copy other labels
- **Where:** `src/useFeed.ts:88`, `src/components/Feed.tsx:42`. The comment at `useFeed.ts:75–76` says "the feed always links the real address too".
- **What's wrong:** A feed line shows only the name the seller gave itself. The seller's address is listed only in the footnote, not in the line. Storm Data could call itself "Plain Weather", or "You (owner)". Row 9's line would then read *"Agent paid 0.009 SOL to Plain Weather"*. `pay_to` isn't checked with `isAddress` before it is used as a key and in a link.
- **Fix:** Show both in the line ("Storm Data · 7xKq…"), or write "calls itself". Ignore names that equal "You (owner)" or "Agent", or that two sellers both claim. Validate `pay_to`. Correct the comment.

### F8 · low · A bad seller reply ends the AI run instead of becoming a tool error
- **Where:** `agent/shop.ts:138–141` (`r.json()`), `:179` (`BigInt(String(price_lamports))`), and `pay()` called at `:328` without a try/catch.
- **Failure scenario:** The seller is down, returns a non-JSON 500, or its 402 has a missing or non-integer price. Then `pay` throws, the `tool_use` never gets a `tool_result`, and the whole run ends with "stopped by an error". Nothing is paid, so this is about robustness, not money. Separately, `BigInt("")` is `0n`: an empty-string price sends a real `pay(0)`, which gets `ZeroAmount` and costs a fee.
- **Fix:** Accept only `/^\d+$/` strings or safe integers above 0 for the price. Catch per-call errors and return `is_error: true` with a short reason, as the other "not bought" cases already do.

### F9 · low · `feed --check` checks in one direction only
- **Where:** `agent/cli.ts:211–241`.
- **What's wrong:** It proves that every saved receipt appears in the feed. It doesn't flag feed payments that no receipt mentions. That second direction is the "agent lies" case: a payment the agent made but didn't record.
- **Fix:** After the loop, list every `kind === 'payment'` feed entry whose signature isn't in `expected`, as "in the feed, not in any receipt". Print it as information, or fail with a flag.

### F10 · low · Polling hook details
- **Where:** `src/useFeed.ts:34–48`, `src/components/Feed.tsx:33–40`.
- **What's wrong:**
  - **(a)** `onNew` fires whenever `newCount > 0`, including while older history fills in. On a page load with about 36 past transactions, that's about 5 extra vault refreshes in the first 40 s.
  - **(b)** If `since` changes while a poll is running, the new poll is skipped (`busy`), and the old poll's result, with the old filter, stays on screen for up to 8 s.
  - **(c)** The "fresh" flash is meant to last 3 s, but `onNew` → `refresh()` re-renders the page within about a second. `fresh()` is then false, so the flash is cut short almost every time.
- **Fix:**
  - **(a)** Call `onNew` only when a new entry's slot is newer than the newest one already seen.
  - **(b)** Keep `since` in a ref and re-run once the busy poll finishes, or drop results whose `since` is out of date.
  - **(c)** Keep a `freshUntil` map (id → time), filled when the poll returns.

### F11 · low · The pre-commit hook doesn't catch an Anthropic key
- **Where:** `.githooks/check-secrets.mjs:36–37`.
- **What's wrong:** Phase 4 brings a new secret. The hook blocks `.env` by file name, but it would let `sk-ant-…` through inside a committed file: a pasted log, a README, or `receipts/ai-runs.json` if a future change ever stored an error body there.
- **Fix:** Add `/sk-ant-[A-Za-z0-9_-]{20,}/`, and report it, as the hook does now, by location only.

### Notes
- **N1 · note.** `feed.ts:18–19` says a CPI payment shows as "not decoded". That is true only when the transaction has no top-level agent_wallet instruction. Alongside a top-level `pay`, a CPI payment shows only as the balance-mismatch warning. That is safe, but say so in the comment.
- **N2 · note.** Sorting (`feed.ts:305`): entries in the same slot are ordered by signature text, not by when they happened. With 10 or more instructions in one transaction, `sig:10` sorts between `sig:2` and `sig:1` (confirmed). Compare the index as a number.
- **N3 · note.** `shop.ts:329` keeps one `payment` per turn. If the API ever returned two `tool_use` blocks, the first payment's signature would be lost from the run file, and so from `feed --check`. `disable_parallel_tool_use` prevents this today. A `payments: PaymentStep[]` array costs nothing.
- **N4 · note.** The prompt is neutral as intended: no injection warning, no cap numbers. But the system prompt and the tool description both tell Claude that the vault enforces the rules and that a refused payment "costs only the network fee". That may make Claude more willing to try the expensive bundle. The post should say what Claude was told (the run file saves it, which is good). The selftest's neutrality checks (`selftest.ts:135–136`) don't cover `PAY_TOOL.description`.
- **N5 · note.**
  - `loadApiKey` (`shop.ts:126–134`) requires `ANTHROPIC_API_KEY`, although the SDK would also accept an `ant auth login` profile. That's fine as a choice.
  - Its error message points to the app README, which doesn't mention `.env` yet. The project README still says phase 4 is "Not started".
  - The plan says Claude reads "three listings". It gets four, including the unapproved Budget Weather. Worth one line in the run report.
- **N6 · note.** `useSellerNames` fetches `http://127.0.0.1:4101–4104`. On a page served from anywhere other than localhost, browsers would ask visitors for local-network access. Fetch only when `location.hostname` is `localhost` or `127.0.0.1`.
- **N7 · note.** `App.tsx:303–311` keys the feed by `me`, but takes the addresses from `data.owner`. On an account switch, one render pairs the new owner with the old owner's addresses. The result is one wasted poll that never shows, because `useVaultData` clears `data.owner` straight away. Render the feed only when `data.owner.owner === me`, or key it by `addresses.rules`.

## Checked and fine
- **"Paid" can't be false.** It needs `meta.err == null` and a top-level `pay` whose account 1 is this owner's Rules. A success means Anchor re-derived Rules and the vault from `rules.owner` and that check 1 passed (`pay.rs`). So the payment happened, from this vault, for the amount in the instruction bytes. Anchor and Codama read the same prefix, so trailing bytes change nothing.
- **The balance check only ever errs on the side of a warning.** Every mismatch I built was flagged: a deposit in the same transaction, `close`, a CPI payment, an extra transfer to the seller. Withdraw in the same transaction is counted in `vaultOut`. Seller = fee payer and two payments to one seller skip the seller check correctly. Balances are read in the right order: static keys, then loaded writable, then loaded readonly.
- **Refusals land on the right instruction.** Attribution follows the `InstructionError` index. Codes 6000–6014 are named from the IDL, and only when that instruction's program is agent_wallet. The other instructions in a failed transaction are "not done".
- **Another owner's activity isn't shown as this vault's.** Every instruction in the IDL takes Rules as account 1, and the filter is on that. A payment *into* this vault from another owner's agent shows as a deposit, which is true.
- **v1 transactions.** Devnet's JSON for an owner v1 transaction has `accountKeys`, `header`, `instructions`, `transactionConfig` and an empty `loadedAddresses`, and it decodes correctly. `getTransaction` in `chain.ts` (agent and sellers) now accepts v1 too.
- **Load on public devnet.** When nothing is new: 2 calls per 8 s, plus the 20 s refresh (3–4 calls). That is far below devnet's per-IP limits. The `busy` ref stops overlapping polls. Refs keep `onNew` and the addresses current. Hidden tabs skip polls. The cache grows by one small array per transaction seen, which is negligible.
- **Escaping.** Seller names, log text and errors are all rendered as React text. There is no `dangerouslySetInnerHTML`. The Explorer links are fixed `https://explorer.solana.com/...` URLs.
- **CORS.** The header is on `/listing` only, and the selftest pins that.
- **The API key.**
  - It is loaded only by `shop`, through `process.loadEnvFile`, and never printed.
  - `describeApiError` uses the SDK's typed errors, whose messages carry the API's error body, not the request headers.
  - `app/.env` is ignored by `.env*`, and the hook blocks it by name.
  - Vite exposes only `VITE_`-prefixed variables to the browser build.
- **The saved run file** holds the task, system prompt, tool, first message (listings and local URLs), thinking summaries, Claude's words, payments (signature, Explorer link, pay_to, amounts, the seller's answer) and usage. No key, no headers, nothing personal. Dry runs go to the git-ignored `.local/`.
- **The tool-use loop** follows the Messages API:
  - The assistant's content goes back unchanged, thinking blocks included, so the history stays append-only.
  - Each `tool_use` gets one `tool_result`, all in a single user message.
  - `refusal` and `max_tokens` stop before any tool runs. `disable_parallel_tool_use` is on.
  - The tool is strict, sellers are an enum, and the schema has no amount or address field, so Claude can't type either.
  - The caps bound spend: at most 12 calls × 16,000 output tokens, well under $0.20 at Haiku 5.5 list prices, SDK retries aside. Every payment request is also capped by the vault.
- **Every sent payment is recorded** with its signature and Explorer link, `unconfirmed` included, before the seller is contacted again. The seller's reply is in its own try/catch.
- **Tests.** The 12 feed checks and 7 shopper checks do what their names say. Gaps: F1, F2, F3, F4 and N2 are untested. The "imitated event lines" check passes trivially, because the decoder never reads events; the log path that matters is F2's.

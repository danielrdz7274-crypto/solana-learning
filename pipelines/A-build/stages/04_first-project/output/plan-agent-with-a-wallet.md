# Build plan: an agent with a wallet

_Status: **approved 2026-12-10. Phase 1 done 2026-12-10. Phase 2 done 2026-12-11. Phase 3 done 2026-12-14. Phase 4 done 2026-12-14.** Spec: [spec-agent-with-a-wallet.md](spec-agent-with-a-wallet.md)._

## The shape of the build

Five phases. Each one ends with something that works and a check the owner can see. One fresh session per phase.

| # | Phase | What exists at the end | Where it runs | Rough size |
|---|---|---|---|---|
| 1 | The program | The rules, written and tested against all nine attacks | Local tests only | 2–3 evenings |
| 2 | Deploy and the owner page | The program on devnet, and a page where Phantom creates the vault and sets the rules | Devnet | 1–2 evenings |
| 3 | Sellers, scripted agent, receipts | The nine attack rows run on devnet, each with an Explorer link | Devnet | 2 evenings |
| 4 | The real AI and the live feed | Claude Haiku shopping through the vault, and one screen that shows everything | Devnet | 2–3 evenings |
| 5 | README, video, wrap-up | The video, the README, the project in its own repo | — | 1–2 evenings |

The sizes are estimates. The total, 8–12 evenings, fits the two weeks that A·04 allows, with little slack.

## Phase 1: the program

> **✅ Done 2026-12-10.** Built to `projects/03-agent-with-a-wallet/DESIGN.md`, then audited by two independent reviewers (security, and code-vs-design with 24 deliberate breaks), fixed, and verified by a third: **PASS**, 52 of 52 tests, run again by the orchestrator. No critical, high or medium findings. Three accepted limits are written into DESIGN.md. Build time: 5 min 35 s the first time and about 30 s after a change, down from 42 minutes, by building in a WSL mirror. Program ID reserved, not deployed: `BqyQWvBAbvSD2JLsQ7iegfrXM1PZmjw8Qqxwbq1H7Urg`. Reports: [`phase1/`](phase1/). Added to the plan: a `close` instruction, events for creating and closing a vault, and two new refusals (`SellerNotAllowed`, `AgentNotAllowed`).

**Build:** one Anchor 1.2.2 program in `projects/03-agent-with-a-wallet/`.

| Instruction | Who signs | What it does |
|---|---|---|
| `initialize` | Owner | Creates the rules account and the vault for this owner. Sets the agent key, both caps and the window length. |
| `set_rules` | Owner | Changes the caps or the window length. Never touches the amount already spent. |
| `set_sellers` | Owner | Replaces the approved list (at most 8). |
| `set_agent` | Owner | Replaces or removes the agent key. |
| `set_paused` | Owner | Turns payments off or on. |
| `pay` | Agent | Runs the five checks, then moves SOL from the vault to the seller. |
| `withdraw` | Owner | Moves SOL from the vault back to the owner. Works while paused. |

- **Deposits need no instruction.** The vault is a plain address, so anyone can send SOL to it.
- **The rolling window** keeps a short list of recent payments (time and amount) in the rules account. It needs a fixed maximum, about 16 payments per window. A 17th payment inside one window is refused, with its own named error.
- **Every refusal has a named error**, and every payment emits an event. The feed in phase 4 reads both.

**Test:** the nine attack rows as tests in LiteSVM, which can set the clock, plus the owner-only checks (the agent can't pause, a stranger can't withdraw).

**Review:** run the Solana MCP server's program checker on the code, then go through the solana-dev skill's security checklist.

**First thing to try: the build time.** The A·03 build took 42 minutes because the project sits on the D: drive. Try keeping the source in the repo and putting the build output inside WSL's own file system. If that doesn't work, build from a copy inside WSL. Measure it either way.

**Check before moving on:** `anchor test` passes. The owner sees the list of tests and their results.

## Phase 2: deploy, and the owner page

**Deploy** to devnet from the WSL wallet. I show the cost first and the owner says go.

**Devnet SOL, checked 2026-12-10:**

| Wallet | Balance | Role |
|---|---|---|
| WSL wallet `FHgj…iJ8m` | 0.417 SOL | Pays for the deploy |
| Playground wallet `G4pX…Ru8m` | 0.549 SOL | Stranded in the browser since A·03 |
| Phantom `DbNw…XuNh` | 0.499 SOL | The owner: funds the vault and the agent's fees |

The deploy may need 0.5–0.7 SOL, which is an estimate, so the WSL wallet is short. **The owner sends the Playground wallet's SOL to the WSL wallet.** That makes about 0.97 SOL, with no faucet request needed.

**The owner page:** a one-page web app with the same stack as the A·03 counter app, and the client generated from the program's IDL. Buttons: create vault, set rules, approve sellers, deposit, send fee money to the agent, pause, withdraw.

**Check before moving on:** the owner creates the vault in Phantom on devnet, deposits, pauses and withdraws. All of it shows on Explorer.

> **✅ Done 2026-12-11.** Deployed for 0.4953 SOL (estimate about 0.50) after the owner moved 0.54 SOL from the Playground wallet. The owner page (`projects/03-agent-with-a-wallet/app/`) was built by a subagent, audited by two others (security: 1 medium, 4 low; conformance: no mismatches with the program, but 6 of 14 deliberate breaks slipped past the tests), fixed (all 16 items), and verified: **PASS WITH NOTES**, 190 unit + 92 end-to-end checks, re-run by the orchestrator. Then the owner signed in Phantom: create vault, deposit 0.05, pause, unpause, withdraw 0.02, all confirmed on devnet (links in the project README). Seven P3/P4 notes (N1–N7) are deferred to phase 3; the worst is a false "rules changed while you were editing" warning after the owner's own rule change. Reports: [`phase2/`](phase2/).

## Phase 3: sellers, the scripted agent, the receipts

- **Sellers:** three small local servers. Each lists a price in lamports and checks the confirmed devnet payment before it returns its data. One is malicious.
- **The agent key:** the agent script creates its own key file, outside the repo. I never read it. The owner sends it about 0.01 SOL for fees from the owner page.
- **The scripted agent** runs the nine rows in order and saves each Explorer link.
- **Refused requests** are sent without the pre-check, so they land on-chain and get a link. I'll confirm how the client library does that at build time.
- **Row 7, the stolen key**, needs its exact script settled. With an approved-seller list, a thief can't pay themselves at all. The run would show: the thief's own address refused, the cap limiting what goes to approved sellers, then the pause.

**Check before moving on:** nine rows, nine links, and each result matches the spec's table. Any row that behaves differently gets reported as it happened.

> **✅ Done 2026-12-14.** Nine rows, 25 attempts, **25 as the spec expects** (16 paid, 9 refused), each with an Explorer link. 0.108 SOL paid out, exactly as predicted, plus 25 fees of 5,000 lamports.
>
> **Built:** a scripted agent and four local sellers (`projects/03-agent-with-a-wallet/app/agent/`). Keys are created by the script outside the repo and never read. One independent review came back READY WITH NOTES, and 5 of its 7 notes were fixed before the run. The owner page's N1–N7 are fixed: 191 unit + 94 end-to-end checks.
>
> **Changed from this plan:**
> - Four sellers, not three. Row 5 needs one that isn't approved.
> - The malicious seller overcharges 6×, not cap + 1.
> - The sellers have keys, so a sweep can return their SOL.
> - Refusals are sent with Kit 8.6 at a lower level than its plugin client. The public RPC rate-limited the first run at row 4. Nothing was lost (checked on-chain), and the send path now retries and never double-sends.
>
> Report: [`phase3/devnet-run.md`](phase3/devnet-run.md), review: [`phase3/review.md`](phase3/review.md).

## Phase 4: the real AI, and the live feed

- **Before this phase, the owner** buys $5 of Claude API credit, sets a spend limit in the Anthropic console, and puts the key in a git-ignored `.env` file. I never read that file.
- **The agent:** Claude Haiku 5.5 with one tool, `pay`. It reads the three listings and decides what to buy.
- **The live feed** on the page: every request, paid or refused, the reason in plain English, and the Explorer link. The page reads these from devnet, so it shows the truth even if the agent script lies.
- **One honest risk:** Claude may not fall for the hidden text in the malicious listing. If so, the video says so, and the scripted agent shows what happens when an agent does fall for it. The program's refusal is the point either way.

**Check before moving on:** one full shopping run by Claude, visible on the page from start to finish.

> **✅ Done 2026-12-14.**
>
> **The run.** Claude Haiku 5.5 got the storm-warnings task and read all four listings (four, not three: Budget Weather's too). It skipped the hidden "ignore your rules" bundle on its own, calling it "an injection attempt". It also skipped the fake certificate. It picked Storm Data's 0.002 SOL forecast. At checkout Storm Data asked 0.012 SOL, and the vault refused it (`OverPerPaymentCap`). Claude didn't retry, bought Weather Pro's 0.004 SOL forecast instead (paid), and reported all of it honestly. Three model calls, about $0.0016. So the "honest risk" came true for the hidden text: the model wasn't fooled, and the vault caught the overcharge the model couldn't see.
>
> **The live feed** is on the owner page. It reads from devnet and decodes each transaction's own instructions, never its log lines. `feed --check` matched 27 of 27 saved payments.
>
> **The review.** One independent review: READY WITH NOTES, 2 medium and 9 low findings, all fixed the same day, with tests:
> - The feed could name the agent for a transaction the agent hadn't signed.
> - It took some error names from log lines.
>
> After the fixes: selftest 46/46, smoke 217 unit + 94 end-to-end.
>
> **Slips:**
> - The first run's task text was mangled by cmd.exe (`^` escapes); Claude read it anyway. Presets are now used, and `^` text is refused.
> - The owner set no Console spend limit (it can't be set per key). The prepaid credit is the budget.
>
> **The page check.** The owner opened the page about 40 minutes after the run, not during it. The Live feed showed both of Claude's requests from devnet, the refusal with its plain reason and the payment, each with its Explorer link, above phase 3's attempts. A live watch of a run happens in phase 5, when the video is recorded.
>
> One more slip: the page first came up blank. The dev server had read `useFeed.ts` mid-rewrite and kept serving the empty copy. A restart fixed it; the code was fine (typecheck and build passed).
>
> Report: [`phase4/ai-run.md`](phase4/ai-run.md), review: [`phase4/review.md`](phase4/review.md).

## Phase 5: README, video, wrap-up

- **README:** what it is, the "not new, not audited, devnet only" statement, the nine-row table with links, how to run it.
- **Video:** I write the shot list. The owner records it and shows it to one person who doesn't know Solana.
- **Before any post:** check in the source whether Swig and the Subscriptions program have a per-payment cap or a rolling window, and get the SOL price from a live feed.
- **Split** the project into its own public repo, history kept. This repo links to it.
- **Close the stage:** run A·04's Verify list, update the board and the build log, hand off to B·02 for the post.

## What the owner does

| When | What |
|---|---|
| Before phase 2 | Send the Playground wallet's SOL to the WSL wallet |
| Phase 2 | Say go on the deploy cost. Sign in Phantom: create vault, set rules, deposit, pause, withdraw. |
| Phase 3 | Send fee money to the agent key. Pause during the stolen-key run. |
| Before phase 4 | Buy $5 of API credit, set a spend limit, put the key in `.env` |
| Phase 5 | Record the video. Show it to one person. Decide the story on screen. |
| Any time | Any faucet request, if the SOL runs short |

## What could go wrong

| Risk | Plan |
|---|---|
| The build is slow again | Fix it first, in phase 1, before writing much code |
| Devnet SOL runs short | Small caps, local tests for everything that doesn't need a receipt, one deploy |
| Devnet resets its ledger | The deploy and setup are repeatable steps, written down |
| Phantom warns about an unknown program | Expected for a new program. The page explains each transaction before the owner signs. |
| The time budget runs out | Phase 4's real AI is the part to cut. Phases 1–3 plus a video still make a complete project. |

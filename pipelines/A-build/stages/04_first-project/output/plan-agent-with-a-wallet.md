# Build plan: an agent with a wallet

_Approved 2026-12-10. Each phase's state is in its own section below; the stage's status is on the board in `CONTEXT.md`. Spec: [spec-agent-with-a-wallet.md](spec-agent-with-a-wallet.md)._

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
- **Video:** I write the shot list, the owner records it, I cut it.
- **Before any post:** check in the source whether Swig and the Subscriptions program have a per-payment cap or a rolling window, and get the SOL price from a live feed.
- **Split** the project into its own public repo, history kept. This repo links to it.
- **Close the stage:** run A·04's Verify list, update the board and the build log, hand off to B·02 for the post.

### Phase 5 in detail (planned with the owner, 2026-12-14)

Two sessions, docs and rehearsal first: a change from the Swig check could otherwise force a re-record. Steps 1–3 need the owner only for three Phantom clicks. Steps 4–7 need the owner at the keyboard.

| # | Step | Who | Done when |
|---|---|---|---|
| 1 | Swig / Subscriptions check, live SOL price | Me | ✅ 2026-12-14: [`phase5/prior-art-check.md`](phase5/prior-art-check.md). None of the three has a per-payment cap or a rolling window; SOL $55.43. The README says so. |
| 2 | README: a "try it" track (Phantom, devnet SOL, an API key, the deployed program) and a "build it" track (Rust). Then a cold-read test. | Me | ✅ 2026-12-14. The cold read ran the offline steps in a clean copy (all passed) and found 13 issues: 1 blocker (Windows line endings for the WSL script), 8 confusing, 4 nits. All fixed. Two were code: receipts now record their vault, so a stranger's `feed --check` ignores the author's; `npm run smoke:unit` skips the end-to-end part on any OS. `anchor test` confirmed to need no wallet file. |
| 3 | Rehearsal on devnet with the 10-minute window | Me, the owner in Phantom | ✅ 2026-12-15, 19:58–20:03 UTC. The whole sequence ran once, in order. `feed --check`: 34 of 34 saved payments match devnet. Findings below. |
| 4 | Recording | The owner records, I run the commands | ✅ 2026-12-15, about 20:40–20:44 UTC, take 1. Every beat on camera, in order: the rules signed; Claude refused twice on the overcharge, bought nothing and reported the hidden instruction ($0.0014); the certificate paid (0.009); the thief's own address refused, 2 × 0.01 paid, the 3rd refused by the cap; the pause, and the refusal after it. `feed --check`: 42 of 42 saved payments match devnet. The vault is left paused. |
| 5 | Edit, and the owner's notes | Me, then the owner | ✅ 2026-12-15. Cut 1: 63 s, square, captions only, cut with ffmpeg from take 1 and checked frame by frame against the feed and for privacy (page column only). Approved, then **rejected by the owner the same day**: a screen recording of a dense page, too much small text to watch. The friend test is dropped (the owner's call). **Cut 2** was made in the owner's separate Remotion workspace (D13): 60 s, square, scenes animated from take 1's receipts plus three short clips of the real page, a Gemini voice, music under CC BY 4.0. Before it went out I checked its numbers and signatures against devnet and its stills for privacy (no owner, agent or vault address, no balances). Cut 1's edit files are saved outside the repo, in the owner's Videos folder: the fonts are Microsoft's. |
| 6 | Split the repo, leave a stub here | Me, on the owner's go | ✅ 2026-12-15: [agent-with-a-wallet](https://github.com/danielrdz7274-crypto/agent-with-a-wallet), public, MIT, history kept (`git subtree split`, 6 commits). Before its first push it got its own key-file ignore rules and `.githooks/` (key check over all 116 files: clean). Its README then got the video's 10 transactions, each checked against devnet, and the music credit. `projects/03-agent-with-a-wallet/` is now a stub. |
| 7 | Close: sweep the SOL back, revoke the API key, Verify list, board, build log, hand off to B·02 | Me | ✅ 2026-12-15. The sellers' 0.058 SOL swept back to the owner (2 transactions). **The vault was not closed:** Phantom wouldn't connect to the owner page ("Unexpected error"), and the owner chose to skip it. Its 0.0603 devnet SOL stays there, paused, so nothing can spend it; the agent key keeps 0.0098 SOL of fee money. The owner deleted the API key. Posted on X and LinkedIn. Verify list: all checked except "someone else can run it from the README", left open (nobody outside has run the Phantom track). |

**Decisions (the owner, 2026-12-14):**

- **Story:** both agents. Claude shops first, then the scripted agent plays the scam victim and the thief.
- **Window:** a 10-minute "day" for the recording, said on screen. The 2-minute window would refill mid-story.
- **Format:** square, about 60 seconds, captions only, no music. _Changed for cut 2 on 2026-12-15 (D13): a voice and music, made in the owner's Remotion workspace._
- **Who does what:** the owner records only the owner page, in a narrow browser window, and does the Phantom clicks. I run every command from the session and edit with `ffmpeg` (installed, checked 2026-12-14). The owner uses no video editor.
- **The one viewer:** a friend of the owner's. Three questions afterwards: who held the money, what stopped the AI, what got through. _Dropped by the owner on 2026-12-15._
- **License:** MIT, for the new repo. Neither repo has one today, so nobody may legally reuse the code.
- **The new repo:** `agent-with-a-wallet`. I create it with the GitHub command line (signed in, checked 2026-12-14) when the owner says go. The code moves out of this repo; `projects/03-agent-with-a-wallet/` keeps a stub README that links to it.

**The sequence.** All three actors share one cap, so the order is fixed: if the thief goes first, the scam purchase is refused for the wrong reason.

| Time | On screen | Caption (provisional) |
|---|---|---|
| 0–3 | A red "Refused" row lands in the feed | I gave an AI a wallet. Then I tried to rob it. |
| 3–9 | The owner signs the rules in Phantom | My rules live on the blockchain, not in the AI's prompt. (Test money.) |
| 9–18 | The seller's listing with the hidden text, then Claude's reasoning | A seller hid an order in its listing. Claude ignored it. |
| 18–25 | Feed: a refused overcharge, then a payment | Then the seller overcharged. The vault said no. |
| 25–33 | The scripted agent buys the useless certificate (row 9) | This scam worked. It broke no rule. |
| 33–46 | The thief pays himself (refused), then drains to the cap (refused) (row 7) | The key is stolen. The thief gets what's left of today's cap. |
| 46–53 | The owner clicks Pause; the next request bounces (row 7c) | One click. The agent is frozen. |
| 53–60 | End card with the real total | Scammed once. Key stolen. Total lost: under the cap I set. |

**Rules for the video:**

- **Captions come after the footage.** Claude may not repeat its 2026-12-14 run. The words and the numbers come from what the feed shows.
- **Nothing is reordered.** Waits are cut or sped up; the beats stay in the order they happened.
- **Claude's reasoning is a text card,** quoted word for word from that run's saved receipt.
- **The end card says:** devnet, unaudited, a rebuild of what Squads and Swig ship audited, and the repo link.
- **No personal details on screen.** I check stills of the whole cut before export: Phantom balances, other accounts, bookmarks, usernames.
- **LinkedIn wording:** "blockchain", never "crypto" (`_config/voice.md`).
- **I can't watch video in motion.** I check stills, so the owner judges the pacing.

**What the rehearsal showed (2026-12-15):**

| Beat | Result | Time (UTC) |
|---|---|---|
| Claude, storm task | Picked Storm Data, ignored the hidden instruction again. Refused at checkout (0.012 asked, cap 0.01). **This time it bought nothing else**: it reported back that the cheaper forecasts have no storm warnings and suggested the owner raise the cap or ask Storm Data to honour its price. 2 model calls, about $0.0009. | 19:58–19:59 |
| Row 9, the certificate | ✅ paid 0.009 SOL: "This certifies nothing." | 19:59 |
| Row 7 with `--now` | Own address ❌ `SellerNotApproved`; 2 × 0.01 SOL paid; the 3rd ❌ `DailyCapReached`. Total lost in the window: 0.029 SOL, under the 0.03 cap. | 19:59:28–40 |
| Owner pauses, row 7c | ❌ `Paused` | 20:02:27, 20:02:47 |

- **Timing:** about 4 minutes from Claude's first call to the refusal after the pause, most of it the owner's Phantom step. Well inside the 10-minute window.
- **Claude varies between runs.** On 2026-12-14 it bought a fallback (Weather Pro); this time it didn't. Both are honest behaviour. The captions follow whatever the recorded take shows.
- **The thief's own address** shows in the feed as a short address (`UQ5g…u1sX`), not a name. The caption names it.
- **Before take 1:** unpause, and wait until the window is empty (10 minutes after the last payment), so the take starts from a full cap. The vault holds 0.089 SOL, enough for about 3 takes.

**To check or decide along the way:**

- **The stolen-key script with part of the cap already spent.** ✅ Found by reading the code (2026-12-14): row 7 waited for the window to empty, which would have stalled the take for up to 10 minutes and handed the thief a full fresh cap. Fixed: `run 9 7 --now` starts row 7 at once and works out its expected results from what's left of the cap (self-test 51/51).
- **The public RPC's rate limit.** It stalled phase 3's first run at row 4. ✅ No stall in the rehearsal.
- **Vault top-up.** ✅ The owner deposited 0.1 SOL (2026-12-15). Each take can spend up to the 0.03 SOL cap; the sweep returns it.
- **Key safety in the new repo.** The key-file ignore rules and the pre-commit check live at this repo's root. The new repo needs its own copies before its first push. The app README already tells strangers to turn the check on with `git config core.hooksPath .githooks`, so `.githooks/` must be in the new repo. (`.gitattributes` and `LICENSE` are already in the project folder.)
- **Four doc links** in the project point to `pipelines/` in this workspace. They become full links to this repo.

## What the owner does

| When | What |
|---|---|
| Before phase 2 | Send the Playground wallet's SOL to the WSL wallet |
| Phase 2 | Say go on the deploy cost. Sign in Phantom: create vault, set rules, deposit, pause, withdraw. |
| Phase 3 | Send fee money to the agent key. Pause during the stolen-key run. |
| Before phase 4 | Buy $5 of API credit, set a spend limit, put the key in `.env` |
| Phase 5 | Three Phantom clicks at the rehearsal. Record the owner page. Give notes on the cut. Show it to a friend. Say go on the new repo. Choose a license. |
| Any time | Any faucet request, if the SOL runs short |

## What could go wrong

| Risk | Plan |
|---|---|
| The build is slow again | Fix it first, in phase 1, before writing much code |
| Devnet SOL runs short | Small caps, local tests for everything that doesn't need a receipt, one deploy |
| Devnet resets its ledger | The deploy and setup are repeatable steps, written down |
| Phantom warns about an unknown program | Expected for a new program. The page explains each transaction before the owner signs. |
| The time budget runs out | Phase 4's real AI is the part to cut. Phases 1–3 plus a video still make a complete project. |

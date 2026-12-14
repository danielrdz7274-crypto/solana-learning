# Phase 3 review: the agent, the sellers and the N1–N7 fixes, 2026-12-11

_One independent reviewer (a subagent, Opus at extra-high effort), read-only, before any devnet run. It was told not to open the key folder and not to send anything. It ran `npm run typecheck` (pass) and `npm run agent-selftest` (34/34), and confirmed Kit's behaviour by reading `node_modules` (kit-plugin-rpc, kit-plugin-instruction-plan, instruction-plans, rpc-transformers, keys)._

## Verdict: READY WITH NOTES

Every row was traced by hand with the planned setup (0.01 SOL per payment, 0.03 SOL per window, 120 s window). Each one gives the result the code asserts, and the spec's table expects. Nothing blocked the run.

| # | Severity | Where | Issue | What happened |
|---|---|---|---|---|
| F1 | P2 | chain.ts, rows.ts | Kit sizes the compute limit from a test simulation. If an RPC node a few seconds behind still counted an expired payment, a `pay` expected to succeed (rows 8c, 9) could get a limit sized for the refusal and run out of compute. The wait margin after a payment leaves the window was only 2 s. | Fixed: payment requests skip the simulation entirely (default 200,000 units, same fee). The margin is now 5 s. The send path was later rewritten for the rate-limit problem, still with no simulation. |
| F2 | P2 | rows.ts | The seller check ran before the receipt was saved. If it threw, a real payment would go unrecorded. | Fixed: recorded either way. |
| F3 | P3 | rows.ts (row 6) | On a very slow devnet, row 6's eight attempts might not fit inside 120 s. | Accepted. A mismatch would be recorded as it happened. On the day, it matched. |
| F4 | P3 | rows.ts (row 8) | Without a block time, "the spending ran past the reset moment" went undetected. | Fixed: falls back to the chain clock. |
| F5 | P3 | keys.ts | The keys-outside-the-repo check treated an in-repo folder named like `..keys` as outside, and didn't resolve junctions or symlinks. | Fixed: exact `..` test, on real paths. |
| F6 | P3 | sellers.ts | A payment isn't tied to the agent that presents it, and the "already used" list is lost when a seller restarts (within the 15-minute limit). | Accepted for a local demo, written in the run report. |
| F7 | P3 | cli.ts, rows.ts | Sweep doesn't return the agent's leftover fee SOL. Re-runs mixed together in the receipts. | Run ids added. The agent's SOL stays for phase 4. |

## Per question

1. **Rows:** OK apart from F1, F3, F4.
   - Rows 2, 3, 4 ask for 4 SOL, 0.5 and 0.012, all `OverPerPaymentCap`. Row 5's budget allows 0.0005, so `SellerNotApproved` decides.
   - Row 6: 7 of 16 slots, then the 8th crosses 0.03.
   - Row 7: an empty window first, so `SellerNotApproved` decides 7a, then three payments and `DailyCapReached`, then `Paused`.
   - Row 8: the first payment leaves the window at least 75 s after the reset moment, so 8b can't pass by accident, and 8c ends exactly at the cap.
   - Row 9 ends at 0.029.
2. **Kit 8.6 with `skipPreflight`:** OK. A failed estimate simulation is caught and the request still sent. The signature is stored before sending and survives into the error, which `sentTransaction()` reads. Nothing resends.
3. **Keys:** OK apart from F5. Files written with flag `wx` (never overwrites) and mode 0600. No path prints a signer or key bytes. A relative `AGENT_WALLET_KEYS_DIR` resolves inside the app folder and is refused.
4. **Devnet only:** OK. Every signing path runs the genesis-hash check against the hard-coded RPC URL.
5. **Sweep:** OK. A v0 transaction with no priority fee costs 5,000 lamports, and the account may end at 0. The signer is checked against the addresses file.
6. **Seller check:** OK apart from F6. Failed transactions are refused (`meta.err`). Only static keys are searched, so balance indexes line up.
7. **N1–N7:** OK, no regressions.

**Assumed, not measured:** that a successful `pay` uses more compute than a refused one plus 10%, that devnet RPC nodes can lag a few seconds, that `blockTime` equals the program's clock, and that the chain clock never goes backwards.

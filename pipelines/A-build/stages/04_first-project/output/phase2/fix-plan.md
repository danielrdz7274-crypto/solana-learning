# Phase 2 fix plan (from the two audits, 2026-12-11)

Sources: [audit-security.md](audit-security.md) (PS-*) and [audit-conformance.md](audit-conformance.md) (PC-*, PT-*). Decisions by the orchestrator. Fix everything marked **Fix**, in this order.

| # | Finding | Decision | What "fixed" means |
|---|---|---|---|
| F1 | PS-1 (medium): sent but unconfirmed is shown as "didn't go through" | **Fix** | When a signature exists, never say "didn't go through". Show "Sent, not confirmed yet" with the Explorer link, check `getSignatureStatuses` until it lands or the blockhash expires, and save the receipt as unconfirmed, updating it later. Block the same action from being re-submitted while its status is unknown. |
| F2 | PS-2 (low): the signing wallet can differ from the wallet that was read | **Fix** | Do as the audit recommends. `context()` throws if `data.owner.owner !== identity.address`. `sign()` refuses unless the fee payer is the current wallet. An account switch cancels the flow and shows a clear message. Receipts go to the right owner. |
| F3 | PS-3 (low): signed bytes are never compared with the simulated message | **Accept, fix the wording** | Phantom may legitimately change a transaction (fees, extra checks). The page must not promise "the same transaction". It says Phantom shows the final transaction, and asks the owner to check the program ID and amounts there. Note this in `app/README.md` under known limits. |
| F4 | PS-4 (low): off-curve agent keys accepted, so "Fund agent" can strand SOL | **Fix** | Hard block in the Create and Agent forms: `isOffCurveAddress` gives "This address can't sign, so it can't be an agent key." Show the first and last 4 characters next to address fields. |
| F5 | PS-5 (low): the tar path check misses `..\`, and the tarball isn't checked against the lockfile | **Fix** | Reject `\`, `..` and absolute paths on both separators. Resolve each entry and assert it stays inside its destination. Compare the tarball's sha512 with `package-lock.json`'s `integrity`, and abort on mismatch. |
| F6 | PS-6 (info): the copy trains "click through the warning" | **Fix the wording** | Phantom's unknown-program warning is expected for a new devnet program. Check that the program ID shown matches `BqyQ…7Urg`, and reject if it doesn't. |
| F7 | PS-7, PS-9 (info) | **Accept** | Noted in the README. |
| F8 | PS-8 (info): no way out while waiting for Phantom | **Fix if small** | A "Cancel" button on the waiting state that resets the panel (Phantom keeps its own reject). |
| F9 | PC-1 (P3): "Log slots in use" counts expired slots | **Fix** | Count only the slots the program would treat as taken (in the window and amount > 0), using the same rule as `pay`. Test it. |
| F10 | PC-2, PC-3 (P3): every failure blamed on "the program"; no Anchor fallback without logs | **Fix** | Separate the causes: a program error (named), an Anchor framework error (named, with a fallback table when logs are missing), not enough SOL for the fee or rent, a blockhash or network problem, and the wallet rejecting. |
| F11 | PC-4 (P4): setting the same agent says the current key gets refused | **Fix** | Accurate wording when the new key equals the current one. |
| F12 | PC-5 (P4): the rules form doesn't follow on-chain changes | **Fix** | The form follows on-chain values until the owner edits it, and shows when the on-chain values changed under an edit. |
| F13 | PC-6 (P4): close and initialize amounts are as of the last read | **Fix** | Re-read the chain on Review, before planning, so the amounts are fresh. |
| F14 | PT-1 (P2): the simulate-first gate is never tested (M7, M8 survived) | **Fix** | Test the real gate code (`tx.ts`, and the App's review→sign flow or a function it uses), not a copy of its logic. M7 and M8 must now be caught. |
| F15 | PT-2 (P2): the devnet read path is never tested (M9, M13 survived) | **Fix** | Run the real `read.ts` in the smoke tests, against LiteSVM through a small RPC shim (getAccountInfo, getBalance, getMinimumBalanceForRentExemption, getMultipleAccounts as used). M9 and M13 must now be caught. |
| F16 | PT-3, PT-4, PT-5 (P3/P4) | **Fix** | Check rendered amounts (M11 and M12 must be caught). Error decoding covers all 15 program errors plus the common Anchor ones. Render the "no agent" state. |

Done means:
- `npm run typecheck`, `npm run build` and `npm run smoke` all pass.
- The survivors M7, M8, M9, M11, M12 and M13 (as defined in audit-conformance.md) are re-run in a copy and are all caught.
- No file outside `projects/03-agent-with-a-wallet/app/` changes.

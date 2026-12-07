# Results · projects/01-devnet-basics

| Date | Command | Result |
|---|---|---|
| 2026-12-06 | `npm run new-wallet` | Created code wallet `9BwofMiLKZEvnQjKxjda4NrFJpHcH3K66RTLSBaWgjQk`. Second run refused to overwrite. ✅ |
| 2026-12-06 | `npm run balance` | 0 SOL, "account does not exist" (expected for a new address). ✅ |
| 2026-12-06 | `npm run balance -- DbNw…XuNh` | 0 SOL. ✅ |
| 2026-12-06 | `npm run send -- DbNw…XuNh 0.1` | "Not enough SOL", exit code 1. First version crashed Node on Windows after the message (`process.exit` while a connection was closing); fixed. ✅ |
| 2026-12-06 | Dry run: build + sign + `simulateTransaction` | Signed OK. Devnet simulation error `InvalidAccountForFee` = the fee payer has no SOL. Expected. ✅ |
| 2026-12-07 | Fund the code wallet | Second request from faucet.solana.com (not Phantom). `npm run balance` → 1 SOL. ✅ |
| 2026-12-07 | `npm run send -- A3Z18f…ExxAk7 0.1` (to Phantom Account 2) | **First real send from code.** Success, finalized, slot 530630029, 23:38:28 UTC. One instruction (`system.transfer`). Fee 0.000005 SOL (Phantom's own send paid 0.00008 because it adds a priority fee). Signature `4z8cHF5gGRgrN73ESufnS5iPnjbWehjFMDevdAsdodiL4x23UR4o45v6Wgs3X4nLYjCmFBYy7jtGEji4xBzc5YKm` · [Explorer](https://explorer.solana.com/tx/4z8cHF5gGRgrN73ESufnS5iPnjbWehjFMDevdAsdodiL4x23UR4o45v6Wgs3X4nLYjCmFBYy7jtGEji4xBzc5YKm?cluster=devnet) ✅ |
| 2026-12-07 | `npm run balance` | 0.899995 SOL = 1 − 0.1 − 0.000005 fee. Exactly as predicted. ✅ |
| 2026-12-07 | Slip | First try ran `npm run send` from the repo root → `ENOENT … package.json`. The scripts live in `projects/01-devnet-basics/`, so `cd` there first. Nothing was sent. |

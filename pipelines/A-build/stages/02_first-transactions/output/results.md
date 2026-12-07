# Results · projects/01-devnet-basics

| Date | Command | Result |
|---|---|---|
| 2026-12-06 | `npm run new-wallet` | Created code wallet `9BwofMiLKZEvnQjKxjda4NrFJpHcH3K66RTLSBaWgjQk`. Second run refused to overwrite. ✅ |
| 2026-12-06 | `npm run balance` | 0 SOL, "account does not exist" (expected for a new address). ✅ |
| 2026-12-06 | `npm run balance -- DbNw…XuNh` | 0 SOL. ✅ |
| 2026-12-06 | `npm run send -- DbNw…XuNh 0.1` | "Not enough SOL", exit code 1. First version crashed Node on Windows after the message (`process.exit` while a connection was closing); fixed. ✅ |
| 2026-12-06 | Dry run: build + sign + `simulateTransaction` | Signed OK. Devnet simulation error `InvalidAccountForFee` = the fee payer has no SOL. Expected. ✅ |
| — | First real send | Waiting on devnet SOL. |

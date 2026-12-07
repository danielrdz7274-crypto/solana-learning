# Decisions (short ADR-style)

| # | Date | Decision | Why | Revisit |
|---|---|---|---|---|
| D1 | 2026-12-06 | Devnet only | Free and safe while learning | Per project, only on the owner's say-so |
| D2 | 2026-12-06 | Path A first (JavaScript apps that talk to Solana); Rust programs in A·03 | The owner already writes JavaScript: fastest route to the first receipt | After A·02 |
| D3 | 2026-12-06 | Use `@solana/kit` | Solana's current official JavaScript library | Next kit major version |
| D4 | 2026-12-06 | Code wallets are separate from Phantom; keys in gitignored `wallet.json` | A bug in code can never touch Phantom | — |
| D5 | 2026-12-06 | Skip the OOBE "Autonomous Capital Agent" bounty | A marketing campaign: own money required, no code or repo, judged on volume and engagement | — |
| D6 | 2026-12-06 | Public repo, ICM layout, one folder per project under `projects/` | Building in public; grows without clutter | — |

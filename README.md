# solana-learning

Learning to build on Solana, in public.

Everything here runs on **devnet**: Solana's public test network, where SOL is fake and free. No real money.

## Follow along
- **Build log:** [`logs/build-log.md`](logs/build-log.md). One line per step, including what broke.
- **Where things stand:** [`CONTEXT.md`](CONTEXT.md).

## Projects

| # | Project | What it does | Status |
|---|---|---|---|
| 01 | [devnet-basics](projects/01-devnet-basics/) | Make a code wallet, check balances, send SOL from code | ✅ Done |
| 02 | [first-program](projects/02-first-program/) | My first on-chain program (Anchor's counter), deployed to devnet and called from a web page with Phantom | ✅ Done |
| 03 | [agent-with-a-wallet](https://github.com/danielrdz7274-crypto/agent-with-a-wallet) (its own repo) | An AI agent that can spend SOL only inside rules a Solana program enforces: a per-payment cap, a cap per rolling time window, approved sellers, a pause button | ✅ Done |

## How this repo is organized

It's laid out so a person or an AI coding agent can find anything fast. Start at [`AGENTS.md`](AGENTS.md).

```
AGENTS.md / CONTEXT.md   where am I / where do I go
_config/                 goals, constraints, voice
references/              Solana basics, safety, devnet SOL, library notes, opportunities
pipelines/               the plan as numbered stages: A-build (learn by shipping), B-public (profiles, posts)
projects/                the code, one folder per project
logs/                    build log, decisions
.githooks/               a pre-commit check that blocks key files
```

## Safety
- Private keys never go in this repo. `.gitignore` blocks `wallet.json` and other key files: bots scan public repos for them around the clock.
- Code wallets are separate from my Phantom wallet, so a bug in code can't touch it.
- Devnet only.

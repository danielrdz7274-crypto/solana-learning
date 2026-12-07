# solana-learning

Learning to build on Solana, in public.

Everything here runs on **devnet**: Solana's public test network, where SOL is fake and free. No real money.

## Follow along
- **Build log:** [`logs/build-log.md`](logs/build-log.md). One line per step, including what broke.
- **Where things stand:** [`CONTEXT.md`](CONTEXT.md).

## Projects

| # | Project | What it does | Status |
|---|---|---|---|
| 01 | [devnet-basics](projects/01-devnet-basics/) | Make a code wallet, check balances, send SOL | Built; first real send waiting on devnet SOL |

## How this repo is organized

It's laid out so a person or an AI coding agent can find anything fast. Start at [`AGENTS.md`](AGENTS.md).

```
AGENTS.md / CONTEXT.md   where am I / where do I go
_config/                 goals, constraints, voice
references/              Solana basics, safety, devnet SOL, library notes, opportunities
pipelines/               the plan as numbered stages: A-build (learn by shipping), B-public (profiles, posts)
projects/                the code, one folder per project
logs/                    build log, decisions
```

## Safety
- Private keys never go in this repo. `.gitignore` blocks `wallet.json` and other key files: bots scan public repos for them around the clock.
- Code wallets are separate from my Phantom wallet, so a bug in code can't touch it.
- Devnet only.

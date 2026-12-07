# A·03 — First program · Status: ⬜ NOT STARTED

## Purpose
Write your own on-chain program (the "vending machine"), deploy it on devnet and call it from JavaScript.

## Inputs
| File | Layer | Why |
|---|---|---|
| `references/solana-basics.md` | L3 | What a program is |
| `references/safety.md` | L3 | Program keys are keys too |
| `references/devnet-sol.md` | L3 | Deploying costs devnet SOL |

## Process
1. Do the official Quick Start in **Solana Playground** (solana.com/docs/intro/quick-start): browser only, deploys a first program to devnet. Read the live page; don't work from memory.
2. Install the local tools (WSL + Solana CLI + Anchor) from the official installation guide. A local validator also ends the faucet problem.
3. Rebuild the same program locally in `projects/02-first-program/`, with tests.
4. Call it from a small JS script in the same project.

## Outputs
- `projects/02-first-program/`: program, tests, README
- `output/notes.md`: what was learned, program ID, Explorer link

## Verify
- [ ] The program ID shows on Explorer (Devnet)
- [ ] Tests pass locally
- [ ] Project README explains it in plain English
- [ ] No keypair files tracked by git

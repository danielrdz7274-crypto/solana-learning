# Solana basics, in plain English (L3)

## The big picture
- **A blockchain** is a giant shared computer that nobody owns. Thousands of computers around the world run copies of it. Anyone can use it, nobody can shut it down or edit its history, and money is built in: every user has a wallet.
- **Ethereum and Solana** are two different shared computers. Same idea, different rules, like iPhone vs. Android.
  - **Ethereum:** the original; the biggest, with the most money on it. Slower and pricier, so a lot of building happens on cheaper networks built on top of it (like Base).
  - **Solana:** built for speed. A transaction costs a fraction of a penny (the base fee is 0.000005 SOL).
- **Jupiter is not a blockchain.** It's an app built on Solana that finds the best price for swapping one token for another. Kayak for token trades.

## "Building on Solana"
- **Smart contract = a vending machine.** You write the rules, put it on the shared computer, and it runs by itself: no cashier, no company in the middle. Solana calls them **programs**. If one has a bug, people can drain the money out of it, and there's no undo.
- A real project usually has two parts:
  1. **The program** (on-chain). The hard part: Rust on Solana, Solidity on Ethereum.
  2. **The app** people click: normal web code that talks to the program.
- **Most builders never write a program.** They build apps, bots and dashboards on top of programs that already exist.
- Compared to a normal web app: same idea, except the database is public, nobody owns the server, and payments are built in.

## Two paths
- **Path A (start here): apps that use Solana.** JavaScript with `@solana/kit`: read balances, send tokens, plug into existing programs, AI agents with wallets.
- **Path B (later): your own program.** Rust + Anchor. Try it first in Solana Playground (browser, no install).

## Three environments (like dev / staging / production)
| Network | What it is | Money |
|---|---|---|
| Localnet | Solana running on your laptop | Fake, unlimited |
| Devnet | Public test copy of Solana | Fake, free (but faucets are gated, see `devnet-sol.md`) |
| Mainnet | The real thing | Real |

## Words to know
| Word | Meaning |
|---|---|
| Address | Your public account number. Safe to share. Same address on every network. |
| Recovery (seed) phrase | 12 or 24 words that ARE the wallet. Never share, never type anywhere but the wallet. |
| Private key / key pair | What signs transactions. In code it lives in a file like `wallet.json`. Never commit it. |
| Signature | A transaction's receipt number. Look it up on Explorer. |
| Lamport | The smallest unit: 1 SOL = 1,000,000,000 lamports. |
| RPC | The "phone line" your code uses to talk to the network. |
| Account "does not exist" | Normal for a new address: an account only exists once SOL lands in it. |
| Explorer | The public ledger viewer: explorer.solana.com (set the network dropdown). |

# Constraints (L3)

## Money and networks
- **Devnet only.** Mainnet only when the owner says so for a specific project, and then with the smallest amount that works.
- No spending real money to enter anything without the owner's explicit OK (some "bounties" require funding a wallet).

## Safety
- Everything in `references/safety.md` is non-negotiable.

## Public repo
- No employer or client information, no personal finances, no personal contact details. The owner's career planning stays in a separate private workspace.
- Before every commit: `git status` shows no key files (`wallet.json`, `*-keypair.json`, `*.key`, `.env`).

## Time
- Side project: small weekly steps. Each step should end in something runnable, loggable or postable.

## Code
- One self-contained folder per project: `projects/NN-name/` with its own `package.json` and `README.md`. A project ready for strangers can move to its own public repo; its folder here keeps a stub README that links to it (D11).
- Node.js 24 on Windows. Path A first: apps in JavaScript that talk to Solana. Rust programs come in A·03.
- `@solana/kit` changes between major versions: check the installed type definitions before using a function. See `references/kit-cheatsheet.md`.

## Truth
- Logs, READMEs and posts say what actually happened. Count only what was actually tried (e.g., faucets ruled out by reading their rules weren't "tried").
- Anything that changes over time (faucets, bounties, hackathons, prices) gets a date and a source.

# 02 · First program: a counter on Solana devnet

My first on-chain program: Anchor's starter "counter", built on my machine and deployed to Solana's devnet test network. Stage A·03 of this repo.

## What it is, in plain English
A Solana **program** is like a vending machine bolted to the network: anyone can walk up and press its buttons, but it only does what its code allows. It keeps no memory inside itself. It writes to small separate **accounts** that it owns, like a locker next to the machine.

This program has two buttons:

| Button (instruction) | What it does |
|---|---|
| `initialize` | Creates the counter account, sets `count = 0` and records whoever pressed it as the **authority** (owner). It also moves 1 lamport (0.000000001 SOL) into the counter, to show one program calling another (the System Program). |
| `increment` | Adds 1 to `count`. Only the authority may press it, and it stops at **10**. |

The counter account stores two things: `count` and `authority`.

**One counter per program.** The counter's address is derived from the fixed word `"counter"` (a PDA, a program-derived address), so this program can only ever have **one** counter. The first wallet to call `initialize` owns it for good. Nobody else can create another or add to it.

## Where it lives
- **Program ID:** `HVNL85dui272LRjV1mKmyaMMHFs8VhiJ4iRy7XKBd1fa`
- **Explorer (devnet):** https://explorer.solana.com/address/HVNL85dui272LRjV1mKmyaMMHFs8VhiJ4iRy7XKBd1fa?cluster=devnet
- **Deployed** 2026-12-08 08:04:53 UTC: [deploy transaction](https://explorer.solana.com/tx/4ote9W7BP6wfLK3y7FtHJQACAGeHaXfpJmgDiTQccQBk4UxMkbD8wpi2VDeDWhYTpeQsTnBuc9v7kUjgUGzmCgQ2?cluster=devnet). Its IDL (the program's public "menu") is on-chain too, so Explorer and clients can read its instructions.
- Cost: 0.333 devnet SOL, almost all of it rent for storing the 128 KB program. Closing the program would return it.
- **The counter:** `CaixoKMjQBzn8FrwkWvJkSCmhzPrNh9zZBttVMoAnihL` ([Explorer](https://explorer.solana.com/address/CaixoKMjQBzn8FrwkWvJkSCmhzPrNh9zZBttVMoAnihL?cluster=devnet)). Created 2026-12-08 from the web app below by my Phantom wallet `DbNw…XuNh`, which now owns it for good. Count: **1 / 10**.
- Full log and costs: `pipelines/A-build/stages/03_first-program/output/notes.md`.

## Use it from the browser (`app/`)
A one-page web app with three buttons: **Connect Phantom**, **Create counter**, **+1**. It shows the count, the owner and an Explorer link for every transaction. Phantom holds the keys and you approve each transaction in Phantom: the app never sees a private key.

Run it on Windows (not WSL; it doesn't need the Rust tools):
```bash
cd projects/02-first-program/app
npm install
npm run dev        # → http://localhost:5173  (Phantom set to Solana Devnet)
```

How it's built:
- **Vite + React + TypeScript**, with `@solana/kit` 8.6 and its plugins: `@solana/kit-plugin-wallet` connects Phantom (Wallet Standard) and `@solana/kit-plugin-rpc` sends. Exact versions are pinned in `package.json`.
- **The program client is generated, not hand-written.** Codama reads the IDL (`app/idl/counter.json`, a copy of `target/idl/counter.json`, which is git-ignored) and writes `app/src/generated/`. After a program change: copy the new IDL in, then `npm run codegen`.
- **Sends Solana's newer v1 transactions** when the wallet says it can sign them, and v0 otherwise. Phantom signed v1.
- Each send is simulated first, so a transaction that would fail errors out before Phantom asks you to sign. The program's errors (not the owner, maxed out) show up as plain sentences.
- Account data from the chain is checked (owner, size, type marker) before it's displayed.

## How it was built
- Anchor **1.2.2** (`anchor init counter --no-git --no-install`, default templates: multiple files, LiteSVM tests), Solana CLI **4.1.2**, platform-tools **v1.57**, Rust 1.100.1, in WSL (Ubuntu 24.04) on Windows.
- The compiled program (`target/deploy/counter.so`, 127,704 bytes) is **sBPFv3** (ELF `Flags: 0x3`). That matters: since 2026-12-02, devnet only accepts sBPFv3 for new deploys (SIMD-0500). My first attempt, in Solana Playground, was rejected for exactly that reason.

## Run it yourself (inside WSL / Ubuntu)
```bash
cd /mnt/d/myFiles/downloads/solana-learning/projects/02-first-program
anchor build                                   # compile → target/deploy/counter.so
readelf -h target/deploy/counter.so | grep Flags   # want: 0x3 (sBPFv3)
anchor test                                    # LiteSVM test: initialize, then increment, check count 0 → 1
anchor program deploy --provider.cluster devnet    # needs a funded devnet wallet at ~/.config/solana/id.json
```
The test runs a tiny Solana inside the test itself (LiteSVM), so it needs no network, no wallet and no SOL.

## Gotchas I hit
- **Slow builds on the D: drive.** The project sits on a Windows drive, and WSL reads those slowly: the first `anchor build` + `anchor test` took about 42 minutes, mostly compiling test and IDL tooling. Later builds only recompile what changed.
- **Use the right toolchain.** The official installer pins Anchor 1.1.2 with Solana CLI 3.1.10 (platform-tools v1.52), which can't produce sBPFv3. Fix: `avm install 1.2.2 && avm use 1.2.2`, `avm self-update`, then `avm solana install` inside the project (it reads `anchor-lang` and picks Solana 4.1.2).
- **Use Node 24, not Ubuntu's Node 18.** The IDL upload in `anchor program deploy` runs a Node.js tool. Under the system Node 18 it fails with `No random values implementation could be found`. Load nvm first (`source ~/.nvm/nvm.sh`), or re-run just that step with `anchor idl init --filepath target/idl/counter.json --provider.cluster devnet <PROGRAM_ID>`.
- **The generated client crashed the dev server's page.** Codama's code reads `process.env["NODE_ENV"]`, a Node.js global that browsers lack. `vite build` replaces it; `vite dev` didn't, so the page would have died with "process is not defined". Fix: a `define` in `app/vite.config.ts`. Caught in a headless-browser test before the first real click.
- **The program's key file is `target/deploy/counter-keypair.json`.** It's git-ignored twice, by `target` here and by `*-keypair.json` at the repo root. Running `cargo clean` or deleting `target/` deletes it too. The upgrade authority, though, is the deploy wallet, not this file.

## Files
```
programs/counter/src/lib.rs              the two buttons
programs/counter/src/instructions/*.rs   what each button does
programs/counter/src/state.rs            the counter account's layout
programs/counter/src/constants.rs        seed "counter", MAX_COUNT = 10
programs/counter/src/error.rs            Unauthorized, CounterOverflow
programs/counter/tests/test_initialize.rs  the LiteSVM test
Anchor.toml                              cluster, wallet, test command
app/src/App.tsx                          the page: buttons, count, owner, transaction links
app/src/solana.ts                        wallet + RPC clients, reading and checking the counter
app/src/errors.ts                        failed sends → plain-English messages
app/src/generated/                       the program client, generated by Codama from app/idl/
app/scripts/codegen.mjs                  regenerates that client: npm run codegen
```

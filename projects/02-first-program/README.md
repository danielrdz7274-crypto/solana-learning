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
- **Not initialized yet:** no counter exists until someone calls `initialize`.
- Full log and costs: `pipelines/A-build/stages/03_first-program/output/notes.md`.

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
```

# A·03 notes: first program

## Attempt 1 · Solana Playground → devnet · 2026-12-08 · ❌ deploy rejected

**What I did:** opened beta.solpg.io, created a Playground wallet, created an Anchor project (`hello_anchor`), built it, deployed to devnet.

**What happened, in order:**
1. Playground's automatic airdrop failed: `410 · The RPC faucet is closed on this cluster`. Same wall as on Day 1.
2. faucet.solana.com: over the limit (2 requests every 8 hours, both used the day before).
3. Ran `deploy` with 0 SOL on purpose. Playground printed the real cost before spending anything: **"Initial deployment requires 0.54 SOL"**.
4. Sent 0.55 SOL from Phantom Account 2. It arrived on-chain right away; Playground's balance only updated after a page refresh.
5. Deploy: the program went up in **206 transactions** (one transaction holds about 1.2 KB). The free public devnet server rate-limited them, so Playground waited 10 s and retried, over and over, until 1 was left.
6. The final step failed:
   ```
   Detected sbpf_version required by the executable which are not enabled
   Program BPFLoaderUpgradeab1e11111111111111111111111 failed: invalid account data for instruction
   ```

**Why:** programs are compiled to a format called sBPF, which has four versions (v0–v3). A network change, SIMD-0500, makes v3 the only version accepted for new deploys. It **went live on devnet at slot 528,768,000, on 2026-12-02 at 19:22 UTC**, read on-chain from feature account `B8JJXCy5amZyWG9r7EnUYLwzXSXTxG7GZ1qZ1qggo83g`. On the same day, solana.com's sBPFv3 page still said "Devnet Activation: To be determined". Playground's build server runs `cargo-build-sbf` with no `--arch v3` flag on an old toolchain, so devnet now rejects what it builds.

**Lesson:** the error is the network saying "wrong format", not a bug in my code. Docs lag the chain: the on-chain feature account is the source of truth.

**The SOL:** the upload sat in a temporary "buffer" account: `BKGQr2kMFQ3WVrVa8KjTmQA7gCjya8wBa942jLdztEMP`, holding 0.536333875 SOL (208,157 bytes). Recovery: `solana program close --buffers` in the Playground terminal. **Recovered 2026-12-08:** the buffer is at 0 and the Playground wallet holds 0.54886 SOL (closing tx `2jRsrVeZ2hbxA3WyFFhMY3JzEZEzNupLm7EeDYo5awyT6jkquStuvh55iFz9DKC86qDrb3oKePq3y3LYVD2AQY9U`). Net cost of the attempt: about 0.0011 SOL in fees.

**Addresses (public):** Playground wallet `G4pXsWQY7BbspBXgWh2XyhVEfF5x55aETaNGP66xRu8m` · funding tx `4PrfJgwEN8WyGS9zZZ3AKcEAwNdF9s7ZWKMo2C67RuK97kAYEwAxBtKcCcoYGZyBoRE4EHxNkSw8hQH9T3tVsgox` (0.55 SOL from Phantom Account 2).

## Attempt 2 · Local Anchor 1.2.2 (WSL) → devnet · 2026-12-08 · ✅ deployed

**Toolchain (in WSL Ubuntu 24.04):** Anchor 1.2.2, AVM 1.2.2, Solana CLI 4.1.2, platform-tools v1.57, Rust 1.100.1, Node 24.10.0. How it got there: stage `CONTEXT.md` step 2.

**Build:** `anchor init counter --no-git --no-install` (Anchor's counter template), then `anchor build` → `target/deploy/counter.so`, 127,704 bytes, ELF `Flags: 0x3` = **sBPFv3**. The first build plus test took 42 minutes, because the project sits on the D: drive and WSL reads it slowly.

**Test:** `anchor test` → `test_initialize ... ok` (LiteSVM: initialize, check count 0, increment, check count 1).

**Wallet:** a new devnet CLI wallet in WSL `~/.config/solana/id.json` (outside the repo), created with `solana-keygen new --no-bip39-passphrase --silent` and all output discarded: no recovery phrase was shown or kept, and the key file was never opened. Address `FHgjyxj5CPQaEZWXkXdDbm9zyeZc22YqdRj78nNLiJ8m`. Funded with 0.75 SOL from the code wallet (`npm run send`), tx `4PwkdnfmsrKscn5sKtVj6p3ChMo6dNDtrSyzk1j7my7DcAQmgSvbh5BfFBhohpsX68e9C5Sm9rBKR2XCSB1VhhLT`.

**Deploy:** `anchor program deploy --provider.cluster devnet`. The upload took **20 seconds** (08:04:45 → 08:05:05 UTC), with none of Playground's rate-limit retries. Deploy tx `4ote9W7BP6wfLK3y7FtHJQACAGeHaXfpJmgDiTQccQBk4UxMkbD8wpi2VDeDWhYTpeQsTnBuc9v7kUjgUGzmCgQ2`, slot 530,756,574, 2026-12-08 08:04:53 UTC, no error. Checked independently over RPC: the program account is `executable: true`, owned by `BPFLoaderUpgradeab1e…`.

**What broke:** the IDL upload that `anchor program deploy` runs by default failed with `No random values implementation could be found`. It's a Node.js step, and my script ran it with Ubuntu's system Node 18 instead of nvm's Node 24. The program itself deployed fine. Fix: load nvm (Node 24), then `anchor idl init --filepath target/idl/counter.json --provider.cluster devnet <PROGRAM_ID>` → metadata account `DrVZ8daqUitmtqmxbLqQyMBAZawhEcJdhBUUUqKzqJZc` (Program Metadata, seed `idl`). `anchor idl fetch` returns it from devnet.

**Cost (devnet SOL):**
| Item | SOL |
|---|---|
| Program data (127,704 bytes of rent; returned if the program is closed) | 0.329283275 |
| Program account | 0.000422300 |
| IDL metadata account + its fees | 0.002425727 |
| Deploy transaction fees (~136 transactions) | 0.000680000 |
| **Total spent from the CLI wallet** (0.75 → 0.417188698) | **0.332811302** |

**Not done on purpose:** the counter has **not** been initialized. The template keeps one counter per program, at a fixed address (seed `"counter"`), and whoever calls `initialize` first owns it for good. That choice belongs to step 4.

## Program ID / Explorer link
- **Program ID:** `HVNL85dui272LRjV1mKmyaMMHFs8VhiJ4iRy7XKBd1fa`
- **Explorer:** https://explorer.solana.com/address/HVNL85dui272LRjV1mKmyaMMHFs8VhiJ4iRy7XKBd1fa?cluster=devnet
- **Deploy tx:** https://explorer.solana.com/tx/4ote9W7BP6wfLK3y7FtHJQACAGeHaXfpJmgDiTQccQBk4UxMkbD8wpi2VDeDWhYTpeQsTnBuc9v7kUjgUGzmCgQ2?cluster=devnet
- **Program data:** `59QyGWnxcfR6Nzoi3o1ckHNwAdAwgK99QNHSBAnQf7E2` · **Upgrade authority:** `FHgjyxj5CPQaEZWXkXdDbm9zyeZc22YqdRj78nNLiJ8m` (the WSL CLI wallet)

## Wallet balances after A·03 so far (devnet, 2026-12-08)
| Wallet | Balance |
|---|---|
| WSL CLI wallet `FHgj…iJ8m` | 0.417188698 |
| Code wallet `9Bwo…gjQk` | about 0.149990 (0.899995 − 0.75 − fee) |
| Playground wallet `G4pX…Ru8m` | 0.54886 (stranded in the browser; send it on from Playground when useful) |

# An agent with a wallet

An AI agent that can spend SOL, but only inside rules that a Solana program enforces. The owner sets the rules once in Phantom. The agent's key can only *ask* the program to pay. The program refuses anything over the per-payment cap, over the cap for the rolling time window, to a seller that isn't approved, or while the vault is paused.

**Unaudited learning project. Devnet only.** It's a small, readable rebuild of a pattern that Squads and Swig already ship, audited. It is not new, and it is not safe for real money.

## Status: phase 2 of 5 done (2026-12-11)

| Phase | Status |
|---|---|
| 1. The program and its tests | ✅ Done (2026-12-10) |
| 2. Deploy, and a page for the owner | ✅ Done (2026-12-11) |
| 3. Sellers, a scripted agent, devnet receipts | Not started |
| 4. A real AI (Claude Haiku) and a live feed | Not started |
| 5. README, video, wrap-up | Not started |

Program ID (devnet): `BqyQWvBAbvSD2JLsQ7iegfrXM1PZmjw8Qqxwbq1H7Urg`, [on Explorer](https://explorer.solana.com/address/BqyQWvBAbvSD2JLsQ7iegfrXM1PZmjw8Qqxwbq1H7Urg?cluster=devnet).
Deployed 2026-12-11 21:33 UTC: [deploy transaction](https://explorer.solana.com/tx/3H232651vKDJtzKA8woaZGkmdPUv4AiNk4Eai6vhUjFNfRTndN1X7aRLd5DDrAsdeSq3BWjCNXdm9h7d48FrJ8Fc?cluster=devnet). Cost 0.495 devnet SOL, almost all of it rent for storing the 188,608-byte program (refundable if the program is ever closed). Its IDL is on-chain too (Program Metadata Program).

**First run from the owner page (2026-12-11), signed in Phantom:** [create vault](https://explorer.solana.com/tx/54D1RPcE4251WgbpJwPofkUNWL3te6U7yN9WAmU7uXcxzxBYjEuNZAMcs366LmuyotWW7KiKsvYATtESsZni8Bbb?cluster=devnet) (caps 0.01 / 0.03 SOL, 24 h window, no agent) · [deposit 0.05 SOL](https://explorer.solana.com/tx/22RCN24UN6ftr8d8vz3FDtg66L4uN1vhLFipnDt1Ccz3WYWUL3fJ6A9D39H1UbYZRjVVVF5DPMd7xHnzLEvibcs6?cluster=devnet) · [pause](https://explorer.solana.com/tx/5fLs3mfFCtwErWFypK7ZaL1ndFp4erMspsVfPobphMfQh9VKgBb56rV5FG2xjpBVJ3hQjyePKSpeMa72v3oYm6fn?cluster=devnet) · [unpause](https://explorer.solana.com/tx/26reTxFqowqDVZgDSdNCaeGNaM4rMtpSecHrouG1yoNAfrezpWsvjb5Fp32Tz21hfFS6tEqgyNSGCRyR6bTP452g?cluster=devnet) · [withdraw 0.02 SOL](https://explorer.solana.com/tx/3sSSMe5bj9jiSpjDFe9Kv1iogyjdsGkD9QhsTv83ofmsTZD7L3YXSyr7PvSwvnxSZWNNCK8mifZ7oUUs1qZx2k2m?cluster=devnet). The vault now holds 0.03 SOL above its rent floor.

## What's here

- [app/](app/): the owner page (Vite + React + @solana/kit). Phantom signs; the page simulates every transaction first. See [app/README.md](app/README.md).
- [DESIGN.md](DESIGN.md): every rule, the order of the checks, the known limits. It's the contract the code and tests follow.
- `programs/agent_wallet/src/`: the program (Anchor 1.2.2).
- `programs/agent_wallet/tests/`: 52 tests in LiteSVM, a fast in-memory Solana, with the clock set by each test. They include the nine "attack rows" from the spec, such as an agent asking for 1,000× too much, a stolen agent key, and a payment just before the window resets.
- `scripts/wsl-run.sh`: runs Anchor commands in a copy of the project inside WSL's own file system. Building there took 5 min 35 s the first time; building from the Windows drive took 42 minutes in the previous project.

## How it was checked

1. Built from a written design.
2. Audited by two independent reviewers: one tried to break the security, the other checked the code against the design and broke the program on purpose 24 ways to see whether the tests noticed. Neither found a critical, high or medium issue. Seven low or info findings and five test gaps came back.
3. Fixed, with a test added for each fix.
4. Verified by a third reviewer: every finding is fixed or accepted on purpose, and every deliberate break of the new code is caught by a test.

The reports are in this workspace at `pipelines/A-build/stages/04_first-project/output/phase1/`. The AI-assisted reviews are not a professional audit.

## Run the tests

You need WSL with Anchor 1.2.2, the Solana CLI 4.1.2 and Node 24 (see the A·03 stage notes for the setup). From the project folder, inside WSL:

```bash
./scripts/wsl-run.sh anchor test
```

Use `anchor test`, not a bare `cargo test`: the tests load the compiled program, and only `anchor test` rebuilds it first.

# Getting devnet SOL (L3) · verified 2026-12-06

Devnet SOL is fake and free, but free faucets are gated because bots drained them. Each one checks "are you a real developer?" in its own way. **Re-check before relying on this:** rules change.

| Option | Requirement | Result for us (2026-12-06) |
|---|---|---|
| [faucet.solana.com](https://faucet.solana.com) (official) | Captcha + **GitHub sign-in required**. 2 requests / 8 hours. GitHub accounts are "validated to ensure fair usage". | **Tried. Rejected:** "too few public repos" (we had 0). Retry now that this repo is public. |
| [solfaucet.com](https://solfaucet.com) | None | **Tried. Dead:** error 410, "The RPC faucet is closed on this cluster." |
| Airdrop through the public devnet RPC / CLI (`solana airdrop`) | None | Closed: same 410 error. Solana's cookbook says public devnet/testnet RPC endpoints no longer serve airdrops. |
| [Helius faucet](https://www.helius.dev/faucet) | **Paid** Helius plan | Not tried. |
| [QuickNode faucet](https://faucet.quicknode.com/solana/devnet) | "A small mainnet balance on the wallet you are using to claim." 12-hour cooldown. | Not tried (no mainnet SOL in the dev wallet, on purpose). |
| [Alchemy faucet](https://www.alchemy.com/faucets/solana-devnet) | Mainnet balance + "sufficient activity". 0.1 SOL / 24 hours. | Not tried. |
| Proof-of-work faucet (`cargo install devnet-pow`) | Rust installed | Later. |
| **Local validator** (`solana-test-validator`) | Solana CLI installed (Windows: WSL first) | Later: unlimited fake SOL on your own machine, no faucet. Most developers test this way day to day. |
| **Ask a person** | A post on X or in a Solana dev Discord | Planned: draft in `pipelines/B-public/stages/02_posts/output/drafts/`. |

## How to check whether SOL arrived
[explorer.solana.com](https://explorer.solana.com) → network dropdown **Devnet** → paste the address → Refresh. Or `npm run balance -- <ADDRESS>` in `projects/01-devnet-basics/`.

## Sources
- [faucet.solana.com](https://faucet.solana.com/) (live page, 2026-12-06)
- [Solana cookbook: airdrops and faucets](https://solana.com/developers/cookbook/development/airdrops-and-faucets)
- [Helius docs: devnet SOL](https://www.helius.dev/docs/rpc/devnet-sol.md)
- [QuickNode faucet](https://faucet.quicknode.com/solana/devnet) · [Alchemy faucet](https://www.alchemy.com/faucets/solana-devnet)

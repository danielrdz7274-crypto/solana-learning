# Setup notes · last updated 2026-12-07

## Environment
| Thing | State |
|---|---|
| OS | Windows 11 |
| Node.js / npm | 24.12 / 11.6 |
| git / GitHub CLI | 2.53 / 2.102, signed in |
| Browser | Edge, separate dev profile (not synced) |
| Wallet | Phantom, dev-only, Testnet Mode → Solana Devnet |
| Solana CLI, Rust, Anchor, WSL | Not installed yet (needed for A·03 local work) |
| Claude Code ↔ Solana AI tools | Not connected yet |

## Addresses (public, safe to share)
| Wallet | Address | Devnet balance |
|---|---|---|
| Phantom Account 1 | `DbNw…XuNh` (full address in Phantom) | Funded 2026-12-07 from the official faucet (owner confirmed in Phantom) |
| Phantom Account 2 | in Phantom | 0 |
| Code wallet (`projects/01-devnet-basics/wallet.json`) | `9BwofMiLKZEvnQjKxjda4NrFJpHcH3K66RTLSBaWgjQk` | 1 SOL (checked on-chain with `npm run balance`, 2026-12-07) |

## What happened getting SOL
- 2026-12-06 · faucet.solana.com: GitHub sign-in required → rejected, "too few public repos" (had 0).
- 2026-12-06 · solfaucet.com: error 410, faucet closed.
- 2026-12-07 · Made the repo public, retried faucet.solana.com: **both requests worked**. Request 1 → Phantom Account 1, request 2 → code wallet.
- Details and other options: `references/devnet-sol.md`.

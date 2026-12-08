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
| Claude Code ↔ Solana AI tools | Set up 2026-12-07. **MCP server:** `.mcp.json` → `solana-mcp-server` at https://mcp.solana.com/mcp (HTTP, no API key). A handshake check returned "solana-mcp" v2.0.0 with 5 read-only tools: Solana_Documentation_Search, Solana_Expert__Ask_For_Help, get_documentation, list_sections, program_autofixer. It loads in the next Claude Code session after the owner approves it. **Skill:** `solana-foundation/solana-dev-skill` v2.9.0 (commit a21c280), copied to `.claude/skills/solana-dev/` with its MIT license; the `npx skills` installer wasn't run. The `claude` CLI isn't on PATH (VS Code extension only), so `.mcp.json` is used instead of `claude mcp add`. |

## Addresses (public, safe to share)
| Wallet | Address | Devnet balance |
|---|---|---|
| Phantom Account 1 | `DbNwXqyhfnbRvcPyVrb18a7y8sLsttpcz91LZwvnXuNh` | 0.499920066 SOL (1 SOL from the faucet, minus 0.5 sent and the fee; checked on-chain 2026-12-07) |
| Phantom Account 2 | `A3Z18faoUeNkLMeaLmrJi1G6Z1p9Y3qVvEaxQyExxAk7` | 0.5 SOL (checked on-chain 2026-12-07) |
| Code wallet (`projects/01-devnet-basics/wallet.json`) | `9BwofMiLKZEvnQjKxjda4NrFJpHcH3K66RTLSBaWgjQk` | 1 SOL (checked on-chain with `npm run balance`, 2026-12-07) |

## What happened getting SOL
- 2026-12-06 · faucet.solana.com: GitHub sign-in required → rejected, "too few public repos" (had 0).
- 2026-12-06 · solfaucet.com: error 410, faucet closed.
- 2026-12-07 · Made the repo public, retried faucet.solana.com: **both requests worked**. Request 1 → Phantom Account 1, request 2 → code wallet.
- Details and other options: `references/devnet-sol.md`.

## First transaction (Phantom, 2026-12-07)
- 0.5 SOL, Account 1 → Account 2. Status: success, finalized. Slot 530623855, 23:13:45 UTC.
- Signature: `5MyNKc8KSYEJNnteLHVczQYeQDRSbYnyLeX8HVZxXapXkwE7TopU376fYwXvPFfXLuQcZGs84tM8CuauhTWQeDLu`
- [View on Solana Explorer (devnet)](https://explorer.solana.com/tx/5MyNKc8KSYEJNnteLHVczQYeQDRSbYnyLeX8HVZxXapXkwE7TopU376fYwXvPFfXLuQcZGs84tM8CuauhTWQeDLu?cluster=devnet)
- Fee: 0.000079934 SOL. That's the 0.000005 base fee plus about 0.000075 of "priority fee", which Phantom added on its own (two Compute Budget instructions before the transfer).
- Solscan showed "$29.68" next to it. That's the **mainnet** price; devnet SOL is worth $0. Don't quote a dollar figure in posts.

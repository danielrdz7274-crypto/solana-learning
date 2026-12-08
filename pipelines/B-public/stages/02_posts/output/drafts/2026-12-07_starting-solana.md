# Starting post · type: Starting (+ receipt) · status: posted on X and LinkedIn, 2026-12-07

## X
Decided to stop overthinking it and practice coding in something I'm into: crypto. Starting with Solana.

Sent SOL two ways on devnet:
Phantom: 0.00008 SOL fee
My own script: 0.000005 SOL fee

Phantom adds a priority fee on its own. My script doesn't.

github.com/danielrdz7274-crypto/solana-learning

## LinkedIn
_Framing: "AI and blockchain", not "crypto" (owner's call, 2026-12-07). AI appears only as a stated interest and the next step; nothing claims AI work that isn't in the build log yet._

I decided to stop overthinking it and practice coding in two areas I'm genuinely interested in: AI and blockchain. Partly to keep sharpening my skills, mostly to understand how the technology works from the inside.

I'm starting with Solana, on devnet (its free test network, so no real money is involved).

First steps: a wallet, some test SOL, and sending it two ways. Once by hand in the Phantom wallet app, once from a small JavaScript script I wrote.

One thing stood out right away. The fees:
• Phantom: 0.00008 SOL
• My script: 0.000005 SOL

Same kind of transfer, but Phantom adds a "priority fee" on its own, a small tip so the network processes it faster. My script only paid the base fee. Small detail, but you only notice it when you build the thing yourself.

Next up: connecting my AI coding tools to Solana's, then writing my first on-chain program.

Everything goes in a public repo, including what breaks:
github.com/danielrdz7274-crypto/solana-learning

## Images (attach both)
1. **Phantom send:** the Solscan fee section ("Fee 0.00007993 SOL" / "Priority Fee 0.00007493 SOL"). Crop out the cookie banner.
2. **Script send:** open the code send on Explorer and screenshot the fee row (0.000005 SOL):
   https://explorer.solana.com/tx/4z8cHF5gGRgrN73ESufnS5iPnjbWehjFMDevdAsdodiL4x23UR4o45v6Wgs3X4nLYjCmFBYy7jtGEji4xBzc5YKm?cluster=devnet
   Or screenshot the terminal output from `npm run send`.

Don't use the Solscan summary screenshot: it shows "$29.68" (the mainnet price; devnet SOL is worth $0) and gambling ads.

## Claim check (against logs/build-log.md, 2026-12-07)
- Phantom send fee 0.000079934 SOL → "0.00008" ✅ · priority fee added by Phantom on its own ✅
- Code send fee 0.000005 SOL ✅ · only a base fee, one instruction ✅
- Devnet, test SOL ✅ · repo is public ✅
- No dollar figures, no keys, no employer info ✅

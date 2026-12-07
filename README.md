# solana-learning

Learning to build on Solana, in public.

Everything here runs on **devnet**: Solana's public test network, where SOL is fake and free. No real money.

## Log

- **2026-12-06 · Day 1.** Set up a dev wallet (Phantom, devnet mode). Tried to get free test SOL: the official faucet turned me down for having too few public GitHub repos, another one is shut down, and the rest are paid or need real SOL first. So: this repo. Wrote scripts to create a code wallet, check balances and send SOL with [`@solana/kit`](https://github.com/anza-xyz/kit). Next: get devnet SOL and send my first transaction from code.

## What's here

| Command | What it does |
|---|---|
| `npm run new-wallet` | Makes a throwaway wallet for the code. Its key is saved to `wallet.json`, which is never committed. |
| `npm run balance` | Shows the code wallet's devnet balance and an Explorer link. |
| `npm run balance -- <ADDRESS>` | Same, for any address. |
| `npm run send -- <TO_ADDRESS> <AMOUNT>` | Sends devnet SOL from the code wallet and prints the transaction's Explorer link. |

## Run it

```bash
git clone https://github.com/danielrdz7274-crypto/solana-learning.git
cd solana-learning
npm install
npm run new-wallet
npm run balance
```

Tested on Node.js 24.

## Safety

- `wallet.json` holds a private key. `.gitignore` keeps it off GitHub. Never commit keys: bots scan public repos for them around the clock.
- The code wallet is separate from my Phantom wallet. A bug in code can't touch Phantom.
- Devnet only.

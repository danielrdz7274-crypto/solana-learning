# 01 · devnet-basics

Talk to Solana from code: make a wallet, check a balance, send SOL. Devnet only.

| Command | What it does |
|---|---|
| `npm run new-wallet` | Makes a throwaway wallet for the code. Its key is saved to `wallet.json`, which is never committed. Refuses to overwrite an existing one. |
| `npm run balance` | Shows the code wallet's devnet balance and an Explorer link. |
| `npm run balance -- <ADDRESS>` | Same, for any address. |
| `npm run send -- <TO_ADDRESS> <AMOUNT>` | Sends devnet SOL from the code wallet, waits for confirmation and prints the Explorer link. |

## Run it

```bash
git clone https://github.com/danielrdz7274-crypto/solana-learning.git
cd solana-learning/projects/01-devnet-basics
npm install
npm run new-wallet
npm run balance
```

To send, the code wallet needs devnet SOL first: see [`references/devnet-sol.md`](../../references/devnet-sol.md).

## How it works
- `solana.js`: shared setup. Devnet connection, SOL ↔ lamports, Explorer links, loading `wallet.json`.
- `new-wallet.js`: generates a key pair and saves it.
- `balance.js`: asks devnet how many lamports an address holds.
- `send.js`: builds a transaction (fee payer + expiry + transfer instruction), signs it, sends it, waits for confirmation.

Built with [`@solana/kit`](https://github.com/anza-xyz/kit) 8.6 and `@solana-program/system` 0.16. Tested on Node.js 24 (Windows).

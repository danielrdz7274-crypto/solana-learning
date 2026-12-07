# @solana/kit cheatsheet (L3) · verified on kit 8.6.0, Node 24, Windows

Every pattern here was run against devnet on 2026-12-06. Kit's API changes between major versions: **if the installed version differs, check the type definitions** (`node_modules/@solana/*/dist/types/*.d.ts`) before trusting this.

## Install
```bash
npm install @solana/kit @solana-program/system
```
Use ES modules (`"type": "module"` in `package.json`).

## Connect
```js
import { createSolanaRpc, createSolanaRpcSubscriptions } from '@solana/kit';
const rpc = createSolanaRpc('https://api.devnet.solana.com');
const rpcSubscriptions = createSolanaRpcSubscriptions('wss://api.devnet.solana.com');
```

## Wallets
```js
import { generateKeyPairSigner, writeKeyPairSigner, createKeyPairSignerFromBytes } from '@solana/kit';
const signer = await generateKeyPairSigner(true);      // true = extractable, so it can be saved
await writeKeyPairSigner(signer, 'wallet.json');       // refuses to overwrite an existing file
const loaded = await createKeyPairSignerFromBytes(new Uint8Array(JSON.parse(raw))); // 64-byte array
```

## Read
```js
import { address } from '@solana/kit';
const { value: lamports } = await rpc.getBalance(address('...')).send(); // BigInt
```

## Send SOL
```js
import { pipe, createTransactionMessage, setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash, appendTransactionMessageInstruction,
  signTransactionMessageWithSigners, sendAndConfirmTransactionFactory, getSignatureFromTransaction } from '@solana/kit';
import { getTransferSolInstruction } from '@solana-program/system';

const { value: latestBlockhash } = await rpc.getLatestBlockhash().send();
const message = pipe(
  createTransactionMessage({ version: 0 }),
  (m) => setTransactionMessageFeePayerSigner(signer, m),
  (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
  (m) => appendTransactionMessageInstruction(
    getTransferSolInstruction({ source: signer, destination: address(to), amount: lamports }), m),
);
const tx = await signTransactionMessageWithSigners(message);
await sendAndConfirmTransactionFactory({ rpc, rpcSubscriptions })(tx, { commitment: 'confirmed' });
const signature = getSignatureFromTransaction(tx);
```

## Dry run (no SOL needed)
```js
import { getBase64EncodedWireTransaction } from '@solana/kit';
const sim = await rpc.simulateTransaction(getBase64EncodedWireTransaction(tx), { encoding: 'base64' }).send();
// sim.value.err === null means it would succeed
```

## Gotchas we hit
| Symptom | Meaning / fix |
|---|---|
| `InvalidAccountForFee` in a simulation | The fee payer has no SOL (its account doesn't exist yet). Fund it. |
| Node crashes on Windows: `Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)` | Calling `process.exit()` while a network connection is closing. Use `process.exitCode = 1; return;` inside a `main()` function instead. |
| `ERR_PACKAGE_PATH_NOT_EXPORTED` when requiring `@solana/kit/package.json` | Kit doesn't export it. Read the version from `node_modules/@solana/kit/package.json` with `grep` instead. |
| Airdrop from code fails with error 410 | Public devnet airdrops are closed. See `devnet-sol.md`. |

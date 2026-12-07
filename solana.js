// Shared setup: how our code talks to Solana.
// We only use DEVNET here: the public test copy of Solana where SOL is fake and free.

import { readFile } from 'node:fs/promises';
import { createSolanaRpc, createSolanaRpcSubscriptions, createKeyPairSignerFromBytes } from '@solana/kit';

// The "phone lines" to devnet: one for questions/requests, one for live updates.
export const rpc = createSolanaRpc('https://api.devnet.solana.com');
export const rpcSubscriptions = createSolanaRpcSubscriptions('wss://api.devnet.solana.com');

// 1 SOL = 1,000,000,000 lamports (like dollars and cents, but with 9 decimal places).
export const LAMPORTS_PER_SOL = 1_000_000_000n;

export const toSol = (lamports) => Number(lamports) / Number(LAMPORTS_PER_SOL);
export const toLamports = (sol) => BigInt(Math.round(Number(sol) * Number(LAMPORTS_PER_SOL)));

// Links to the public ledger (Solana Explorer), set to devnet.
export const explorerAddress = (addr) => `https://explorer.solana.com/address/${addr}?cluster=devnet`;
export const explorerTx = (sig) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;

// The code wallet lives in wallet.json, which .gitignore keeps off GitHub.
export const WALLET_FILE = 'wallet.json';

export async function loadWallet() {
  let raw;
  try {
    raw = await readFile(WALLET_FILE, 'utf8');
  } catch {
    throw new Error(`No ${WALLET_FILE} found. Run "npm run new-wallet" first.`);
  }
  return createKeyPairSignerFromBytes(new Uint8Array(JSON.parse(raw)));
}

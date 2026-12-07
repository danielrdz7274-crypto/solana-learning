// Makes a brand-new wallet for our code to use, and saves its key to wallet.json.
//
// Why not use the Phantom wallet? Phantom's key stays inside Phantom.
// Code gets its own throwaway wallet, so a mistake in code can never touch Phantom.

import { generateKeyPairSigner, writeKeyPairSigner } from '@solana/kit';
import { WALLET_FILE, explorerAddress } from './solana.js';

try {
  // "true" = let us save the key to a file (by default, keys can't leave memory).
  const wallet = await generateKeyPairSigner(true);

  // Refuses to overwrite an existing wallet.json, so you can't wipe a wallet by accident.
  await writeKeyPairSigner(wallet, WALLET_FILE);

  console.log('New code wallet created.');
  console.log(`Address (safe to share): ${wallet.address}`);
  console.log(`Explorer: ${explorerAddress(wallet.address)}`);
  console.log(`Key saved to ${WALLET_FILE}. Never share it or commit it. .gitignore already blocks it.`);
} catch (err) {
  if (/exist/i.test(err.message)) {
    console.log(`${WALLET_FILE} already exists, so I didn't touch it. Run "npm run balance" to see it.`);
  } else {
    throw err;
  }
}

// Sends devnet SOL from the code wallet to another address.
//
//   npm run send -- <TO_ADDRESS> <AMOUNT_IN_SOL>
//   e.g. npm run send -- DbNw...XuNh 0.1

import {
  address,
  pipe,
  createTransactionMessage,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  appendTransactionMessageInstruction,
  signTransactionMessageWithSigners,
  sendAndConfirmTransactionFactory,
  getSignatureFromTransaction,
} from '@solana/kit';
import { getTransferSolInstruction } from '@solana-program/system';
import { rpc, rpcSubscriptions, toSol, toLamports, explorerTx, loadWallet } from './solana.js';

// We stop with "process.exitCode = 1; return" instead of process.exit(1):
// on Windows, process.exit() while a network connection is closing can crash Node.
async function main() {
  const [to, amount] = process.argv.slice(2);
  if (!to || !amount || Number(amount) <= 0) {
    console.log('Usage: npm run send -- <TO_ADDRESS> <AMOUNT_IN_SOL>');
    process.exitCode = 1;
    return;
  }

  const wallet = await loadWallet();
  const amountLamports = toLamports(amount);

  // Check we can afford it first, for a friendly message instead of a scary error.
  const { value: balance } = await rpc.getBalance(wallet.address).send();
  if (balance < amountLamports) {
    console.log(`Not enough SOL. The code wallet has ${toSol(balance)} SOL and you asked to send ${amount}.`);
    console.log(`Fund it first: send devnet SOL to ${wallet.address}`);
    process.exitCode = 1;
    return;
  }

  // A transaction is a signed note: "who pays the fee + valid until when + what to do".
  const { value: latestBlockhash } = await rpc.getLatestBlockhash().send();

  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(wallet, m),                 // who pays the tiny fee
    (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m), // expires in ~1 minute if not sent
    (m) => appendTransactionMessageInstruction(                             // the actual instruction
      getTransferSolInstruction({ source: wallet, destination: address(to), amount: amountLamports }),
      m,
    ),
  );

  // Sign it with the code wallet's key, send it, and wait until the network confirms it.
  const transaction = await signTransactionMessageWithSigners(message);
  const sendAndConfirm = sendAndConfirmTransactionFactory({ rpc, rpcSubscriptions });
  await sendAndConfirm(transaction, { commitment: 'confirmed' });

  const signature = getSignatureFromTransaction(transaction);
  console.log(`Sent ${amount} SOL to ${to}`);
  console.log(`Receipt (signature): ${signature}`);
  console.log(`Explorer: ${explorerTx(signature)}`);
}

await main();

// Checks how much SOL an address holds on devnet.
//
//   npm run balance                  -> checks the code wallet (wallet.json)
//   npm run balance -- <ADDRESS>     -> checks any address, e.g. your Phantom wallet

import { address } from '@solana/kit';
import { rpc, toSol, explorerAddress, loadWallet } from './solana.js';

const target = process.argv[2] ? address(process.argv[2]) : (await loadWallet()).address;

// Ask devnet: "how many lamports does this address hold?"
const { value: lamports } = await rpc.getBalance(target).send();

console.log(`Address:  ${target}`);
console.log(`Balance:  ${toSol(lamports)} SOL (devnet)`);
if (lamports === 0n) {
  console.log('Empty. On Solana an account only "exists" once SOL lands in it.');
}
console.log(`Explorer: ${explorerAddress(target)}`);

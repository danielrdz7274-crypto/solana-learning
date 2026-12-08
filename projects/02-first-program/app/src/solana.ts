// Everything that talks to Solana lives here. Devnet only: the RPC URL is fixed below.
import {
  containsBytes,
  createClient,
  devnet,
  fetchEncodedAccount,
  type Address,
  type Lamports,
} from '@solana/kit';
import { solanaRpc } from '@solana/kit-plugin-rpc';
import { walletSigner } from '@solana/kit-plugin-wallet';
import {
  COUNTER_DISCRIMINATOR,
  COUNTER_PROGRAM_ADDRESS,
  counterProgram,
  decodeCounter,
  findCounterPda,
  getCounterSize,
} from './generated';

export const RPC_URL = devnet('https://api.devnet.solana.com');
export { COUNTER_PROGRAM_ADDRESS };

// 1) The wallet connection. Phantom is the only wallet offered, and it holds the keys:
//    this app never sees a private key, it only asks Phantom to sign.
//    The connected wallet becomes both the fee payer and the signer ("identity").
export const walletClient = createClient().use(
  walletSigner({ chain: 'solana:devnet', filter: (wallet) => wallet.name === 'Phantom' }),
);

// 2) Two senders built on that same connection. v1 is Solana's newer, larger transaction
//    format. We use it when Phantom says it can sign v1, and fall back to v0 otherwise.
//    Our transactions are tiny, so either works. Each sender also gets the generated
//    counter client (client.counter.*), built from the program's IDL by Codama.
const clientV1 = walletClient
  .use(solanaRpc({ rpcUrl: RPC_URL, transactionConfig: { version: 1 } }))
  .use(counterProgram());
const clientV0 = walletClient
  .use(solanaRpc({ rpcUrl: RPC_URL, transactionConfig: { version: 0 } }))
  .use(counterProgram());

export function pickSender() {
  const connected = walletClient.wallet.getState().connected;
  return connected?.supportedTransactionVersions.has(1)
    ? { client: clientV1, version: 'v1' as const }
    : { client: clientV0, version: 'v0' as const };
}

const rpc = clientV1.rpc; // plain reads: any of the two clients will do

// The counter's address: derived from the seed "counter" + the program ID (a PDA).
export const counterAddressPromise: Promise<Address> = findCounterPda().then(([pda]) => pda);

export type CounterState =
  | { status: 'missing' }
  | { status: 'ok'; count: bigint; authority: Address }
  | { status: 'invalid'; reason: string };

// Reads the counter from devnet. Account data comes from the chain, so it's checked
// before we trust it: right owner, right size, right 8-byte type marker (discriminator).
export async function readCounter(counterAddress: Address): Promise<CounterState> {
  const account = await fetchEncodedAccount(rpc, counterAddress, { commitment: 'confirmed' });
  if (!account.exists) return { status: 'missing' };
  if (account.programAddress !== COUNTER_PROGRAM_ADDRESS) {
    return { status: 'invalid', reason: `owned by ${account.programAddress}, not the counter program` };
  }
  if (account.data.length !== getCounterSize()) {
    return { status: 'invalid', reason: `unexpected size: ${account.data.length} bytes` };
  }
  if (!containsBytes(account.data, COUNTER_DISCRIMINATOR, 0)) {
    return { status: 'invalid', reason: 'not a Counter account (discriminator mismatch)' };
  }
  const { data } = decodeCounter(account);
  return { status: 'ok', count: data.count, authority: data.authority };
}

export async function readBalance(owner: Address): Promise<Lamports> {
  const { value } = await rpc.getBalance(owner, { commitment: 'confirmed' }).send();
  return value;
}

// Rent: the deposit Solana requires to keep an account of this size alive.
export async function readCounterRent(): Promise<Lamports> {
  return rpc.getMinimumBalanceForRentExemption(BigInt(getCounterSize())).send();
}

export const explorerTx = (signature: string) =>
  `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
export const explorerAddress = (addr: string) =>
  `https://explorer.solana.com/address/${addr}?cluster=devnet`;

// Exact SOL from lamports (1 SOL = 1,000,000,000 lamports), no float rounding.
export function formatSol(lamports: bigint): string {
  const whole = lamports / 1_000_000_000n;
  const frac = (lamports % 1_000_000_000n).toString().padStart(9, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : `${whole}`;
}

export const short = (addr: string) => `${addr.slice(0, 4)}…${addr.slice(-4)}`;

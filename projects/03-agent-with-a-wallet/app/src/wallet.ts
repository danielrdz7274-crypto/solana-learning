// Browser-only wiring: the Phantom connection and the two senders. Same pattern as the
// A·03 counter app. The pure transaction code lives in src/chain/ (shared with the smoke test).
import { createClient, singleTransactionPlan, type Signature } from '@solana/kit';
import { solanaRpc } from '@solana/kit-plugin-rpc';
import { walletSigner } from '@solana/kit-plugin-wallet';
import { RPC_URL, WALLET_CHAIN } from './chain/config';
import type { PlannedMessage } from './chain/tx';

// 1) The wallet connection. Phantom is the only wallet offered, and it holds the keys:
//    this page never sees a private key, it only asks Phantom to sign.
//    The connected wallet is both the fee payer and the signer ("identity").
export const walletClient = createClient().use(
  walletSigner({ chain: WALLET_CHAIN, filter: (wallet) => wallet.name === 'Phantom' }),
);

// 2) Two senders on that same connection. v1 is Solana's newer transaction format: used
//    when Phantom says it can sign v1, else v0. Our transactions are tiny, so either works.
const clientV1 = walletClient.use(solanaRpc({ rpcUrl: RPC_URL, transactionConfig: { version: 1 } }));
const clientV0 = walletClient.use(solanaRpc({ rpcUrl: RPC_URL, transactionConfig: { version: 0 } }));

export type Sender = { client: typeof clientV1 | typeof clientV0; version: 'v1' | 'v0' };

export function pickSender(): Sender {
  const connected = walletClient.wallet.getState().connected;
  return connected?.supportedTransactionVersions.has(1)
    ? { client: clientV1, version: 'v1' }
    : { client: clientV0, version: 'v0' };
}

/** Plain reads: either client will do. */
export const rpc = clientV1.rpc;

/**
 * Sends the exact message that was simulated. Kit's executor adds a fresh blockhash,
 * re-estimates the compute budget by simulating again (a failure there still stops
 * before Phantom), asks Phantom to sign, sends and waits for confirmation.
 */
export async function signAndSend(sender: Sender, message: PlannedMessage, abortSignal?: AbortSignal): Promise<Signature> {
  const result = await sender.client.sendTransaction(singleTransactionPlan(message), { abortSignal });
  return result.context.signature;
}

// After a send whose confirmation was lost: did it land? Read-only.
//
// The page asks the RPC for the signature's status, and for the block height. A
// transaction can only land while the block height is at most its blockhash's
// lastValidBlockHeight. So "no status yet, and the height is already past that limit"
// means it never landed and never can: nothing moved and no fee was charged.
import type { Address, GetBlockHeightApi, GetSignatureStatusesApi, Rpc, Signature } from '@solana/kit';
import { decodeTransactionError, type DecodedError } from './errors';

export type SignatureCheck =
  | { status: 'confirmed' }
  | { status: 'failed'; error: DecodedError } // landed, refused on-chain: only the fee was charged
  | { status: 'expired' } // never landed and no longer can
  | { status: 'pending' }; // not known yet: ask again later

export type StatusRpc = Rpc<GetSignatureStatusesApi & GetBlockHeightApi>;

/** A receipt saved without an expiry height is checked for this long, then marked "unknown". */
export const NO_HEIGHT_GIVE_UP_MS = 3 * 60_000;

export async function checkSignature(
  rpc: StatusRpc,
  signature: Signature,
  lastValidBlockHeight: bigint | null,
  programs: readonly Address[],
): Promise<SignatureCheck> {
  // Height first, then the status: if the height was already past the limit before the
  // status came back empty, the transaction can't have landed in between.
  const height = lastValidBlockHeight === null ? null : await rpc.getBlockHeight({ commitment: 'confirmed' }).send();
  const {
    value: [status],
  } = await rpc.getSignatureStatuses([signature], { searchTransactionHistory: true }).send();
  if (status && (status.confirmationStatus === 'confirmed' || status.confirmationStatus === 'finalized')) {
    return status.err ? { status: 'failed', error: decodeTransactionError(status.err, programs, []) } : { status: 'confirmed' };
  }
  if (!status && height !== null && lastValidBlockHeight !== null && height > lastValidBlockHeight) {
    return { status: 'expired' };
  }
  return { status: 'pending' };
}

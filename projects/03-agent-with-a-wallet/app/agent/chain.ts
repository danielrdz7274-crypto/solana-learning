// Devnet access for the agent and the sellers: the network check, reads, and one way to
// send a transaction.
//
// Every payment request is sent WITHOUT the RPC's pre-check (skipPreflight). A request that
// breaks a rule then still lands on-chain, fails there, and gets a public Explorer link:
// the refusal itself is the receipt. Only the 5,000-lamport fee is charged. There is no
// simulation at all, so the default compute limit (200,000 units) applies.
//
// Sending: sign once, then send the same signed bytes until they land or their blockhash
// expires. The same bytes carry the same signature, so a payment can never land twice.
// Confirmation is checked by polling the signature's status (no websocket).
//
// The public devnet RPC rate-limits (HTTP 429). Every call here goes through one connection
// that waits and retries when that happens (first seen on 2026-12-14, during row 4).
import {
  appendTransactionMessageInstructions,
  createDefaultRpcTransport,
  createSolanaRpcFromTransport,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  isSolanaError,
  MAX_SUPPORTED_TRANSACTION_VERSION,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR,
  type Address,
  type Instruction,
  type KeyPairSigner,
  type RpcTransport,
  type Signature,
} from '@solana/kit';
import { getTransferSolInstruction } from '@solana-program/system';
import { explorerTx, RPC_URL } from '../src/chain/config';
import { decodeTransactionError, type DecodedError } from '../src/chain/errors';
import { loadVaultData } from '../src/chain/read';
import { summarizeWindow, spendable, type RulesView, type VaultAddresses } from '../src/chain/vault';
import { getPayInstruction } from '../src/generated';

/** Devnet's genesis hash (checked live on 2026-12-11). Anything else is refused before signing. */
export const DEVNET_GENESIS_HASH = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const MAX_RATE_LIMIT_RETRIES = 6;
const baseTransport = createDefaultRpcTransport({ url: RPC_URL });
/** The default transport, plus: on HTTP 429, wait (Retry-After if given, else 2, 4, 8… s) and ask again. */
const retryingTransport = (async (request: Parameters<RpcTransport>[0]) => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await baseTransport(request);
    } catch (e) {
      if (!isSolanaError(e, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR) || e.context.statusCode !== 429 || attempt >= MAX_RATE_LIMIT_RETRIES) throw e;
      const retryAfter = Number(e.context.headers?.get('retry-after'));
      const wait = Math.min(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2000 * 2 ** attempt, 30_000);
      console.log(`  (devnet RPC rate limit: waiting ${wait / 1000} s, then asking again)`);
      await sleep(wait);
    }
  }
}) as RpcTransport;

export const rpc = createSolanaRpcFromTransport(retryingTransport);

let devnetCheck: Promise<void> | null = null;
/** Checked once per process: the genesis hash never changes. */
export function assertDevnet(): Promise<void> {
  devnetCheck ??= (async () => {
    const hash = await rpc.getGenesisHash().send();
    if (hash !== DEVNET_GENESIS_HASH) {
      throw new Error(`The RPC at ${RPC_URL} is not devnet (genesis ${hash}). This project only runs on devnet. Nothing was sent.`);
    }
  })();
  devnetCheck.catch(() => (devnetCheck = null));
  return devnetCheck;
}

// ---------- reads ----------

export type Snapshot = {
  rules: RulesView;
  addresses: VaultAddresses;
  chainTime: bigint;
  vaultBalance: bigint;
  spendable: bigint;
  spentInWindow: bigint;
  /** Seconds until the oldest payment still counting leaves the window (null if none). */
  nextExpiryIn: bigint | null;
  /** Seconds until each counting payment leaves the window, oldest first. */
  expiries: bigint[];
  agentBalance: bigint | null;
};

/** One read of the owner's vault through the owner page's own read code. */
export async function snapshot(owner: Address): Promise<Snapshot> {
  const data = await loadVaultData(rpc, owner);
  if (data.program.status !== 'ok') throw new Error(`The agent_wallet program isn't usable on devnet (${data.program.status}).`);
  const o = data.owner!;
  if (o.rules.status !== 'ok') {
    throw new Error(o.rules.status === 'missing' ? `No vault for owner ${owner} yet: create it on the owner page.` : `The Rules account is invalid: ${o.rules.reason}`);
  }
  if (data.chainTime === null) throw new Error('Couldn’t read the chain clock.');
  const rules = o.rules.rules;
  const w = summarizeWindow(rules.payments, rules.windowSeconds, data.chainTime);
  return {
    rules,
    addresses: o.addresses,
    chainTime: data.chainTime,
    vaultBalance: o.vaultBalance,
    spendable: spendable(o.vaultBalance, data.rentFloor),
    spentInWindow: w.spent,
    nextExpiryIn: w.entries.length ? w.entries[0].expiresInSeconds : null,
    expiries: w.entries.map((e) => e.expiresInSeconds),
    agentBalance: o.agentBalance,
  };
}

// ---------- sending ----------

export type Landed = {
  signature: Signature;
  explorer: string;
  slot: bigint;
  blockTime: bigint | null;
  fee: bigint;
  logs: string[];
};

export type SendOutcome =
  | ({ result: 'paid' } & Landed)
  // Landed and failed. error.kind === 'program' means the vault's own rules said no
  // (6000–6014); any other kind (an account check, out of compute) is not a rule, and the
  // feed and the AI shopper call it "failed". The attack rows compare by error name.
  | ({ result: 'refused'; error: DecodedError } & Landed)
  | { result: 'unconfirmed'; signature: Signature; explorer: string; reason: string }
  | { result: 'not-sent'; reason: string };

type TxResponse = {
  slot: bigint;
  blockTime: bigint | null;
  meta: { err: unknown; fee: bigint; logMessages: readonly string[] | null } | null;
  transaction: { message: { accountKeys: readonly Address[]; instructions: readonly { programIdIndex: number }[] } };
};

/** The confirmed transaction, asked a few times: it can take a moment to be served. Reads v1 too (Phantom sends v1). */
export async function fetchTransaction(signature: Signature, tries = 6): Promise<TxResponse | null> {
  for (let i = 0; i < tries; i++) {
    const tx = (await rpc
      .getTransaction(signature, { commitment: 'confirmed', encoding: 'json', maxSupportedTransactionVersion: MAX_SUPPORTED_TRANSACTION_VERSION })
      .send()) as unknown as TxResponse | null;
    if (tx) return tx;
    await sleep(1_500);
  }
  return null;
}

async function settle(signature: Signature): Promise<SendOutcome> {
  const explorer = explorerTx(signature);
  const tx = await fetchTransaction(signature);
  if (!tx || !tx.meta) {
    return { result: 'unconfirmed', signature, explorer, reason: 'Confirmed, but devnet hasn’t served the transaction yet. Check the Explorer link.' };
  }
  const keys = tx.transaction.message.accountKeys;
  const programs = tx.transaction.message.instructions.map((ix) => keys[ix.programIdIndex]);
  const logs = [...(tx.meta.logMessages ?? [])];
  const landed: Landed = { signature, explorer, slot: tx.slot, blockTime: tx.blockTime, fee: tx.meta.fee, logs };
  if (tx.meta.err) return { result: 'refused', error: decodeTransactionError(tx.meta.err, programs, logs), ...landed };
  return { result: 'paid', ...landed };
}

const STATUS_POLL_MS = 2_000;
const RESEND_EVERY = 3; // polls

/**
 * Signs once, sends, and keeps re-sending the same bytes until the transaction is
 * confirmed or its blockhash has expired. "Expired, no status" means it never landed and
 * never can: nothing moved and no fee was charged.
 */
async function signAndSend(signer: KeyPairSigner, instructions: Instruction[], skipPreflight: boolean): Promise<SendOutcome> {
  await assertDevnet();
  const { value: lifetime } = await rpc.getLatestBlockhash({ commitment: 'confirmed' }).send();
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(signer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(lifetime, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );
  const signed = await signTransactionMessageWithSigners(message);
  const signature = getSignatureFromTransaction(signed);
  const wire = getBase64EncodedWireTransaction(signed);
  const send = () => rpc.sendTransaction(wire, { encoding: 'base64', skipPreflight, preflightCommitment: 'confirmed' }).send();
  try {
    await send();
  } catch (e) {
    // With the pre-check on (sweep only), the RPC refuses a bad transaction here: never forwarded.
    if (!skipPreflight) return { result: 'not-sent', reason: `The RPC refused it before sending: ${e instanceof Error ? e.message : String(e)}` };
    // Otherwise it may still have gone out: the polling below finds out.
  }
  try {
    return await confirm(signature, lifetime.lastValidBlockHeight, send);
  } catch (e) {
    // Signed and possibly sent: keep the signature, so it gets recorded with its link.
    const reason = `Lost contact with devnet while confirming (${e instanceof Error ? e.message : String(e)}). Check the Explorer link.`;
    return { result: 'unconfirmed', signature, explorer: explorerTx(signature), reason };
  }
}

async function confirm(signature: Signature, lastValidBlockHeight: bigint, send: () => Promise<unknown>): Promise<SendOutcome> {
  for (let poll = 1; ; poll++) {
    await sleep(STATUS_POLL_MS);
    const {
      value: [status],
    } = await rpc.getSignatureStatuses([signature], { searchTransactionHistory: true }).send();
    if (status && (status.confirmationStatus === 'confirmed' || status.confirmationStatus === 'finalized')) return settle(signature);
    if (!status) {
      const height = await rpc.getBlockHeight({ commitment: 'confirmed' }).send();
      if (height > lastValidBlockHeight) {
        const {
          value: [late],
        } = await rpc.getSignatureStatuses([signature], { searchTransactionHistory: true }).send();
        if (late) return settle(signature);
        return { result: 'not-sent', reason: 'It expired before it landed: nothing moved and no fee was charged.' };
      }
      if (poll % RESEND_EVERY === 0) await send().catch(() => undefined); // same bytes: can only land once
    }
  }
}

/**
 * The agent asks the program to pay `amount` lamports from the owner's vault to `seller`.
 * Sent without the pre-check, whatever the amount: the program decides. If it expired
 * without landing (nothing moved), it is built and sent once more.
 */
export async function requestPayment(agent: KeyPairSigner, addresses: VaultAddresses, seller: Address, amount: bigint): Promise<SendOutcome> {
  const ix = getPayInstruction({ agent, rules: addresses.rules, vault: addresses.vault, seller, amount });
  const first = await signAndSend(agent, [ix], true);
  if (first.result !== 'not-sent') return first;
  console.log(`  (${first.reason} Sending it once more.)`);
  return signAndSend(agent, [ix], true);
}

/** A plain SOL transfer signed by `from` (used only by sweep). Normal pre-check on. */
export async function transferSol(from: KeyPairSigner, to: Address, amount: bigint): Promise<SendOutcome> {
  return signAndSend(from, [getTransferSolInstruction({ source: from, destination: to, amount })], false);
}

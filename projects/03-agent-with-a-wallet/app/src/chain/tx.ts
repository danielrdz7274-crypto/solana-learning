// Simulate first, sign second.
//
// The page plans each transaction with the same Kit planner that will send it, then
// simulates that exact message here, before Phantom is ever asked. If the simulation
// fails, the page shows the decoded error and the logs, and there is no sign button.
import {
  compileTransaction,
  getBase64Decoder,
  getBase64EncodedWireTransaction,
  pipe,
  setTransactionMessageComputeUnitLimit,
  setTransactionMessageLifetimeUsingBlockhash,
  setTransactionMessageLoadedAccountsDataSizeLimit,
  type Address,
  type Blockhash,
  type GetFeeForMessageApi,
  type GetLatestBlockhashApi,
  type Rpc,
  type SimulateTransactionApi,
  type Transaction,
  type TransactionMessage,
  type TransactionMessageBytesBase64,
  type TransactionMessageWithFeePayer,
} from '@solana/kit';
import { BASE_FEE_PER_SIGNATURE } from './config';
import { decodeTransactionError, type DecodedError } from './errors';

// Same values Kit's own resource-limit estimator simulates with (1.4M compute units,
// 64 MiB of loaded account data), so a simulation never fails for lack of budget.
// (Kit 8.6 doesn't export these two constants from its root.)
const MAX_COMPUTE_UNIT_LIMIT = 1_400_000;
const MAX_LOADED_ACCOUNTS_DATA_SIZE_LIMIT = 64 * 1024 * 1024;

export type PlannedMessage = TransactionMessage & TransactionMessageWithFeePayer;

/** The program called by each instruction of the message, in order (index i ↔ error index i). */
export function programsOf(message: PlannedMessage): Address[] {
  return message.instructions.map((ix) => ix.programAddress);
}

type Lifetime = { blockhash: Blockhash; lastValidBlockHeight: bigint };

/** The message with a recent blockhash and the maximum resource limits, as it gets simulated. */
export function withSimulationLimits(message: PlannedMessage, lifetime: Lifetime) {
  return pipe(
    message,
    (m) => setTransactionMessageLifetimeUsingBlockhash(lifetime, m),
    (m) => setTransactionMessageComputeUnitLimit(MAX_COMPUTE_UNIT_LIMIT, m),
    (m) => (m.version === 1 ? setTransactionMessageLoadedAccountsDataSizeLimit(MAX_LOADED_ACCOUNTS_DATA_SIZE_LIMIT, m) : m),
  );
}

/** The same, compiled and unsigned: what the RPC simulates with signature checks off. */
export function compileForSimulation(message: PlannedMessage, lifetime: Lifetime): Transaction {
  return compileTransaction(withSimulationLimits(message, lifetime));
}

export type SimulationResult =
  | { ok: true; logs: string[]; unitsConsumed: bigint | null }
  | { ok: false; error: DecodedError; logs: string[]; unitsConsumed: bigint | null };

export type FeeEstimate = { lamports: bigint; source: 'rpc' | 'signatures' };

export type Preflight = { simulation: SimulationResult; fee: FeeEstimate; signatures: number };

export type PreflightRpc = Rpc<SimulateTransactionApi & GetLatestBlockhashApi & GetFeeForMessageApi>;

/** Simulates the planned message on devnet (no signature needed) and prices it. Read-only. */
export async function preflightWithRpc(rpc: PreflightRpc, message: PlannedMessage): Promise<Preflight> {
  const { value: lifetime } = await rpc.getLatestBlockhash({ commitment: 'confirmed' }).send();
  const transaction = compileForSimulation(message, lifetime);
  const signatures = Object.keys(transaction.signatures).length;

  const { value } = await rpc
    .simulateTransaction(getBase64EncodedWireTransaction(transaction), {
      encoding: 'base64',
      sigVerify: false,
      replaceRecentBlockhash: true,
      commitment: 'confirmed',
    })
    .send();
  const logs = [...(value.logs ?? [])];
  const unitsConsumed = value.unitsConsumed ?? null;
  const simulation: SimulationResult = value.err
    ? { ok: false, error: decodeTransactionError(value.err, programsOf(message), logs), logs, unitsConsumed }
    : { ok: true, logs, unitsConsumed };

  return { simulation, fee: await estimateFee(rpc, transaction, signatures), signatures };
}

async function estimateFee(rpc: Rpc<GetFeeForMessageApi>, transaction: Transaction, signatures: number): Promise<FeeEstimate> {
  const fallback: FeeEstimate = { lamports: BASE_FEE_PER_SIGNATURE * BigInt(signatures), source: 'signatures' };
  try {
    const messageBase64 = getBase64Decoder().decode(transaction.messageBytes) as TransactionMessageBytesBase64;
    const { value } = await rpc.getFeeForMessage(messageBase64, { commitment: 'confirmed' }).send();
    return value === null ? fallback : { lamports: value, source: 'rpc' };
  } catch {
    return fallback; // e.g. an RPC that can't price this message version yet
  }
}

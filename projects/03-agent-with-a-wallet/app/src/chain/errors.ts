// Turning failures into plain English.
//
// - This program's own errors (6000–6014): name and message straight from the IDL.
//   (The generated getAgentWalletErrorMessage() returns a placeholder in production
//   builds, so the page reads the IDL instead.)
// - Anchor's framework errors (wrong owner, wrong PDA, …): name and message from the
//   "AnchorError … Error Code: … Error Number: … Error Message: …" log line, or from a
//   small fixed table of the common ones when the logs are missing.
// - System Program errors: a small fixed table.
// - Everything else: the runtime's error name.
//
// Each decoded error also gets a `kind`, so the page never blames the program for a
// failure that isn't the program's (not enough SOL, a network problem, the wallet).
import {
  isSolanaError,
  SOLANA_ERROR__BLOCK_HEIGHT_EXCEEDED,
  SOLANA_ERROR__FAILED_TO_SEND_TRANSACTION,
  SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM,
  SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR,
  SOLANA_ERROR__RPC_SUBSCRIPTIONS__CHANNEL_CONNECTION_CLOSED,
  SOLANA_ERROR__RPC_SUBSCRIPTIONS__CHANNEL_FAILED_TO_CONNECT,
  SOLANA_ERROR__TRANSACTION_ERROR__ACCOUNT_NOT_FOUND,
  SOLANA_ERROR__TRANSACTION_ERROR__BLOCKHASH_NOT_FOUND,
  SOLANA_ERROR__TRANSACTION_ERROR__INSUFFICIENT_FUNDS_FOR_FEE,
  SOLANA_ERROR__TRANSACTION_ERROR__INSUFFICIENT_FUNDS_FOR_RENT,
  type Address,
  type Signature,
} from '@solana/kit';
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';
import idl from '../../idl/agent_wallet.json';
import { PROGRAM_ADDRESS } from './config';

export type ErrorInfo = { name: string; message: string };

/** The program's errors, from the IDL: code → { name, message }. */
export const PROGRAM_ERRORS: ReadonlyMap<number, ErrorInfo> = new Map(
  idl.errors.map((e) => [e.code, { name: e.name, message: e.msg }] as const),
);

// From the System Program's SystemError enum (same names as @solana-program/system).
const SYSTEM_ERRORS: ReadonlyMap<number, ErrorInfo> = new Map([
  [0, { name: 'AccountAlreadyInUse', message: 'An account with the same address already exists' }],
  [1, { name: 'ResultWithNegativeLamports', message: 'The account does not have enough SOL for this transfer' }],
  [2, { name: 'InvalidProgramId', message: 'Cannot assign the account to this program' }],
  [3, { name: 'InvalidAccountDataLength', message: 'Cannot allocate account data of this length' }],
]);

// Anchor's own errors that this owner page can realistically hit, from anchor-lang-error
// 1.2.2 (the version the program is built with). Used only when the logs don't say.
export const ANCHOR_ERRORS: ReadonlyMap<number, ErrorInfo> = new Map([
  [101, { name: 'InstructionFallbackNotFound', message: 'Fallback functions are not supported' }],
  [102, { name: 'InstructionDidNotDeserialize', message: 'The program could not deserialize the given instruction' }],
  [2000, { name: 'ConstraintMut', message: 'A mut constraint was violated' }],
  [2001, { name: 'ConstraintHasOne', message: 'A has one constraint was violated' }],
  [2002, { name: 'ConstraintSigner', message: 'A signer constraint was violated' }],
  [2006, { name: 'ConstraintSeeds', message: 'A seeds constraint was violated' }],
  [2012, { name: 'ConstraintAddress', message: 'An address constraint was violated' }],
  [3001, { name: 'AccountDiscriminatorNotFound', message: 'No discriminator was found on the account' }],
  [3002, { name: 'AccountDiscriminatorMismatch', message: 'Account discriminator did not match what was expected' }],
  [3003, { name: 'AccountDidNotDeserialize', message: 'Failed to deserialize the account' }],
  [3005, { name: 'AccountNotEnoughKeys', message: 'Not enough account keys given to the instruction' }],
  [3006, { name: 'AccountNotMutable', message: 'The given account is not mutable' }],
  [3007, { name: 'AccountOwnedByWrongProgram', message: 'The given account is owned by a different program than expected' }],
  [3010, { name: 'AccountNotSigner', message: 'The given account did not sign' }],
  [3011, { name: 'AccountNotSystemOwned', message: 'The given account is not owned by the system program' }],
  [3012, { name: 'AccountNotInitialized', message: 'The program expected this account to be already initialized' }],
  [4100, { name: 'DeclaredProgramIdMismatch', message: 'The declared program id does not match the actual program id' }],
]);

/** Who or what refused: drives the headline, so a failure is never blamed on the wrong party. */
export type ErrorKind = 'program' | 'anchor' | 'funds' | 'network' | 'wallet' | 'system' | 'runtime';

export type DecodedError = ErrorInfo & {
  source: 'agent_wallet program' | 'Anchor framework' | 'System Program' | 'Solana runtime';
  kind: ErrorKind;
  code?: number;
  instructionIndex?: number;
};

/** The panel's headline for a failed simulation. */
export function refusalHeadline(error: DecodedError): string {
  switch (error.kind) {
    case 'program':
      return 'Simulation failed: the agent_wallet program would refuse this.';
    case 'anchor':
      return 'Simulation failed: agent_wallet’s account checks (Anchor) would refuse this.';
    case 'funds':
      return 'Simulation failed: not enough devnet SOL for this (the fee, rent or the transfer itself).';
    case 'network':
      return 'Simulation failed: a network problem, not the program. Try again in a moment.';
    case 'system':
      return 'Simulation failed: the System Program would refuse this.';
    default:
      return 'Simulation failed: the Solana runtime would refuse this.';
  }
}

const ANCHOR_LOG = /AnchorError.*?Error Code: (\w+)\. Error Number: (\d+)\. Error Message: (.*?)\.?$/;

/** Finds Anchor's own description of an error in the program logs. */
export function findAnchorErrorInLogs(logs: readonly string[], code?: number): DecodedError | null {
  for (const line of logs) {
    const m = ANCHOR_LOG.exec(line);
    if (!m) continue;
    const number = Number(m[2]);
    if (code !== undefined && number !== code) continue;
    return { source: 'Anchor framework', kind: 'anchor', name: m[1], message: m[3], code: number };
  }
  return null;
}

function decodeCustom(code: number, programAddress: Address | undefined, logs: readonly string[], index?: number): DecodedError {
  if (programAddress === PROGRAM_ADDRESS) {
    const own = PROGRAM_ERRORS.get(code);
    if (own) return { source: 'agent_wallet program', kind: 'program', ...own, code, instructionIndex: index };
    const anchor = findAnchorErrorInLogs(logs, code);
    if (anchor) return { ...anchor, instructionIndex: index };
    // A System Program error inside the program's own call (e.g. creating an account that
    // already exists) is reported against our instruction. The logs say who failed.
    const systemFailure = `Program ${SYSTEM_PROGRAM_ADDRESS} failed: custom program error: 0x${code.toString(16)}`;
    const sys = SYSTEM_ERRORS.get(code);
    if (sys && logs.some((line) => line.includes(systemFailure))) {
      return { source: 'System Program', kind: systemKind(code), ...sys, code, instructionIndex: index };
    }
    // No logs (e.g. the status check after a reload): Anchor's codes start at 100 and the
    // program's own at 6000, and the only program it calls is the System Program.
    if (sys && logs.length === 0 && code < 100) {
      return { source: 'System Program', kind: systemKind(code), ...sys, code, instructionIndex: index };
    }
    const known = ANCHOR_ERRORS.get(code);
    if (known) return { source: 'Anchor framework', kind: 'anchor', ...known, code, instructionIndex: index };
    return { source: 'Anchor framework', kind: 'anchor', name: `Error ${code}`, message: 'Not in this page’s tables. See the program logs, if any.', code, instructionIndex: index };
  }
  if (programAddress === SYSTEM_PROGRAM_ADDRESS) {
    const sys = SYSTEM_ERRORS.get(code);
    return { source: 'System Program', kind: systemKind(code), ...(sys ?? { name: `Error ${code}`, message: 'System Program error' }), code, instructionIndex: index };
  }
  return { source: 'Solana runtime', kind: 'runtime', name: `Custom error ${code}`, message: `From program ${programAddress ?? 'unknown'}`, code, instructionIndex: index };
}

// System error 1 (ResultWithNegativeLamports) means the sender doesn't hold enough SOL.
const systemKind = (code: number): ErrorKind => (code === 1 ? 'funds' : 'system');

const RUNTIME_KINDS: Record<string, ErrorKind> = {
  AccountNotFound: 'funds',
  InsufficientFundsForFee: 'funds',
  InsufficientFundsForRent: 'funds',
  BlockhashNotFound: 'network',
};

const RUNTIME_HINTS: Record<string, string> = {
  AccountNotFound: 'The fee payer has no SOL on devnet yet.',
  InsufficientFundsForFee: 'Not enough devnet SOL to pay the network fee.',
  InsufficientFundsForRent: 'This would leave an account below its rent minimum.',
  BlockhashNotFound: 'The transaction expired before it reached the network. Try again.',
  AlreadyProcessed: 'This exact transaction was already processed.',
  MissingRequiredSignature: 'A required signature is missing.',
  ProgramAccountNotFound: 'The program isn’t deployed on devnet.',
  InvalidProgramForExecution: 'The program account isn’t executable.',
};

/**
 * Decodes the `err` field of a simulation (RPC shape: "AccountNotFound",
 * { InstructionError: [index, { Custom: code }] }, …). `programs[i]` is the program
 * called by instruction i of the same message.
 */
export function decodeTransactionError(err: unknown, programs: readonly Address[], logs: readonly string[]): DecodedError {
  if (typeof err === 'string') {
    return { source: 'Solana runtime', kind: RUNTIME_KINDS[err] ?? 'runtime', name: err, message: RUNTIME_HINTS[err] ?? 'The network refused the transaction.' };
  }
  if (err && typeof err === 'object') {
    const ie = (err as { InstructionError?: unknown }).InstructionError;
    if (Array.isArray(ie) && ie.length === 2) {
      const index = Number(ie[0]);
      const inner = ie[1];
      const programAddress = programs[index];
      if (inner && typeof inner === 'object' && 'Custom' in inner) {
        return decodeCustom(Number((inner as { Custom: number | bigint }).Custom), programAddress, logs, index);
      }
      const name = typeof inner === 'string' ? inner : JSON.stringify(inner, (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
      return {
        source: 'Solana runtime',
        kind: 'runtime',
        name,
        message: `Instruction ${index + 1} failed${programAddress ? ` (program ${programAddress})` : ''}.`,
        instructionIndex: index,
      };
    }
    const key = Object.keys(err)[0];
    if (key) return { source: 'Solana runtime', kind: RUNTIME_KINDS[key] ?? 'runtime', name: key, message: RUNTIME_HINTS[key] ?? 'The network refused the transaction.' };
  }
  return { source: 'Solana runtime', kind: 'runtime', name: 'Unknown error', message: String(err) };
}

// ---------- errors thrown while sending through Phantom ----------

function* errorChain(error: unknown, seen = new Set<unknown>(), depth = 0): Generator<unknown> {
  if (error == null || typeof error !== 'object' || seen.has(error) || depth > 8) return;
  seen.add(error);
  yield error;
  const e = error as { cause?: unknown; context?: Record<string, unknown> };
  yield* errorChain(e.cause, seen, depth + 1);
  if (e.context && typeof e.context === 'object') {
    for (const value of Object.values(e.context)) yield* errorChain(value, seen, depth + 1);
  }
}

function isUserRejection(error: unknown): boolean {
  const e = error as { code?: unknown; message?: unknown };
  return e.code === 4001 || (typeof e.message === 'string' && /user rejected|rejected the request|declined/i.test(e.message));
}

export function isAbort(error: unknown): boolean {
  return (error as { name?: string } | undefined)?.name === 'AbortError';
}

function logsInChain(error: unknown): string[] {
  for (const e of errorChain(error)) {
    const logs = (e as { context?: { logs?: unknown } }).context?.logs;
    if (Array.isArray(logs) && logs.every((l) => typeof l === 'string')) return logs;
  }
  return [];
}

export type ExplainedError = { text: string; kind: ErrorKind; decoded?: DecodedError; logs: string[] };

function isNetworkError(e: unknown): boolean {
  return (
    isSolanaError(e, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR) ||
    isSolanaError(e, SOLANA_ERROR__RPC_SUBSCRIPTIONS__CHANNEL_CONNECTION_CLOSED) ||
    isSolanaError(e, SOLANA_ERROR__RPC_SUBSCRIPTIONS__CHANNEL_FAILED_TO_CONNECT) ||
    isSolanaError(e, SOLANA_ERROR__TRANSACTION_ERROR__BLOCKHASH_NOT_FOUND) ||
    isSolanaError(e, SOLANA_ERROR__BLOCK_HEIGHT_EXCEEDED) ||
    (e instanceof TypeError && /fetch|network/i.test(e.message))
  );
}

/**
 * One plain-English sentence for a send that stopped BEFORE anything reached the network
 * (no signature: see sentTransaction() for the other case), plus the decoded error and logs.
 */
export function explainSendError(error: unknown, programs: readonly Address[]): ExplainedError {
  const logs = logsInChain(error);
  for (const e of errorChain(error)) {
    if (isUserRejection(e)) return { kind: 'wallet', text: 'You declined in Phantom. Nothing was sent.', logs: [] };
    if (isSolanaError(e, SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM)) {
      const index = Number(e.context.index);
      const decoded = decodeCustom(Number(e.context.code), programs[index], logs, index);
      return {
        kind: decoded.kind,
        text: `Refused in the last check before sending: ${decoded.name}. ${decoded.message}. Nothing was sent.`,
        decoded,
        logs,
      };
    }
    if (
      isSolanaError(e, SOLANA_ERROR__TRANSACTION_ERROR__INSUFFICIENT_FUNDS_FOR_FEE) ||
      isSolanaError(e, SOLANA_ERROR__TRANSACTION_ERROR__ACCOUNT_NOT_FOUND) ||
      isSolanaError(e, SOLANA_ERROR__TRANSACTION_ERROR__INSUFFICIENT_FUNDS_FOR_RENT)
    ) {
      return { kind: 'funds', text: 'Not enough devnet SOL in this wallet for the fee or rent. Nothing was sent. Add some (faucet.solana.com), then try again.', logs };
    }
    if (isNetworkError(e)) {
      return { kind: 'network', text: 'A network problem stopped it before it was sent. Nothing was sent: try again in a moment.', logs };
    }
  }
  const message = error instanceof Error ? error.message : String(error);
  return { kind: 'runtime', text: `Not sent: ${message}`, logs };
}

export type SentTransaction = { signature: Signature; lastValidBlockHeight: bigint | null };

/**
 * Did this failed send actually reach the network? Kit records the signature once Phantom
 * has signed, just before it sends. If a signature is there and the RPC's own preflight
 * didn't refuse it, the transaction may have landed (e.g. the websocket dropped while
 * waiting for the confirmation). The page must then say "sent, not confirmed yet", never
 * "didn't go through". Returns null when nothing can have been sent.
 */
export function sentTransaction(error: unknown): SentTransaction | null {
  for (const e of errorChain(error)) {
    if (!isSolanaError(e, SOLANA_ERROR__FAILED_TO_SEND_TRANSACTION)) continue;
    const ctx = e.context as { preflightData?: unknown; transactionPlanResult?: unknown };
    if (ctx.preflightData) return null; // the RPC refused it in preflight: never forwarded
    // transactionPlanResult is a non-enumerable property, so it's read by name.
    const result = ctx.transactionPlanResult as
      | { context?: { signature?: unknown; message?: { lifetimeConstraint?: { lastValidBlockHeight?: unknown } } } }
      | undefined;
    const signature = result?.context?.signature;
    if (typeof signature !== 'string') return null;
    const lvbh = result?.context?.message?.lifetimeConstraint?.lastValidBlockHeight;
    return { signature: signature as Signature, lastValidBlockHeight: typeof lvbh === 'bigint' ? lvbh : null };
  }
  return null;
}

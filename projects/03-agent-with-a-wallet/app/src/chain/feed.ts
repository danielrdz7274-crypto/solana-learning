// The live feed: every payment request (paid or refused) and every owner action on one
// vault, read straight from devnet. Nothing here comes from the agent: the page asks the
// network which transactions touched this owner's Rules account or vault, then reads each
// one itself. If the agent's own log lies, the feed still shows what happened.
//
// How each transaction is read (DESIGN.md, "Events are log lines, and log lines can be
// imitated"):
// - Event log lines are NOT used at all. Another program in the same transaction could
//   print a line that looks like PaymentMade.
// - Instead, each top-level instruction addressed to agent_wallet is decoded from its own
//   bytes (which instruction, the amount, the seller), and only if its Rules account is
//   this owner's.
// - The result comes from the transaction's status: success, or the error raised by that
//   very instruction, decoded with the page's own error tables only (no log lines: any
//   program, even the Memo program, can print a line that looks like an Anchor error).
// - "Refused" means the vault's own rules said no (errors 6000–6014). Anything else that
//   stops a payment (an account check, running out of compute) is "failed".
// - The key a line names is checked against the transaction's signers. An instruction can
//   list the agent's or the owner's address without their signature: it then fails, and
//   the line names whoever paid the fee instead.
// - A payment shown as paid is also checked against the balance changes: the vault must
//   have gone down by what agent_wallet paid out, and the seller up by the amount.
//
// Limits:
// - An agent_wallet call made from inside another program (a CPI) is not decoded. Alone,
//   such a transaction shows as "touched this vault's accounts (not decoded)". Next to a
//   top-level pay, the extra money out shows as the balance-mismatch warning.
// - Recent activity only: the newest `limit` transactions per account. Older history is
//   on Explorer.
import {
  getBase58Encoder,
  isSolanaError,
  MAX_SUPPORTED_TRANSACTION_VERSION,
  SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR,
  type Address,
  type GetSignaturesForAddressApi,
  type GetTransactionApi,
  type Rpc,
  type Signature,
} from '@solana/kit';
import {
  AgentWalletInstruction,
  getInitializeInstructionDataDecoder,
  getPayInstructionDataDecoder,
  getSetAgentInstructionDataDecoder,
  getSetPausedInstructionDataDecoder,
  getSetRulesInstructionDataDecoder,
  getSetSellersInstructionDataDecoder,
  getWithdrawInstructionDataDecoder,
  identifyAgentWalletInstruction,
} from '../generated';
import { PROGRAM_ADDRESS } from './config';
import { decodeTransactionError, type DecodedError } from './errors';
import { describeSeconds, formatSol, short } from './sol';
import type { VaultAddresses } from './vault';

/** The getTransaction fields the feed reads (encoding "json"). */
export type FeedTxResponse = {
  slot: bigint;
  blockTime: bigint | null;
  meta: {
    err: unknown;
    fee: bigint;
    logMessages: readonly string[] | null;
    preBalances: readonly bigint[];
    postBalances: readonly bigint[];
    loadedAddresses?: { writable: readonly Address[]; readonly: readonly Address[] } | null;
  } | null;
  transaction: {
    message: {
      /** The first numRequiredSignatures static keys are the transaction's signers. */
      header: { numRequiredSignatures: number };
      accountKeys: readonly Address[];
      instructions: readonly { programIdIndex: number; accounts: readonly number[]; data: string }[];
    };
  };
};

export type FeedStatus = 'paid' | 'refused' | 'done' | 'failed' | 'not-run';

export type FeedEntry = {
  /** signature:instruction, unique per entry. */
  id: string;
  signature: Signature;
  slot: bigint;
  blockTime: bigint | null;
  /** Who the line is about: the key the instruction names (agent for pay, owner for the rest) if it signed, else the fee payer. */
  signer: Address;
  /** Set when the instruction named this key but the key didn't sign the transaction. */
  unsignedName?: Address;
  /** The instruction's position in the transaction (-1 for a deposit or an undecoded one): orders entries of one transaction. */
  order: number;
  /** unreadable = devnet wouldn't serve it after a few tries; `signer` is then meaningless. */
  kind: 'payment' | 'owner' | 'deposit' | 'other' | 'unreadable';
  status: FeedStatus;
  /** What it asked for, in words, without the result: "pay 0.001 SOL", "pause payments". */
  action: string;
  /** The same, once done: "paused payments". */
  past: string;
  amount?: bigint;
  seller?: Address;
  /** Plain-English reason for a refusal or failure. */
  reason?: string;
  errorName?: string;
  /** Paid only: do the balance changes match? false = shown with a warning. */
  checked?: boolean;
};

/** Plain English for the refusals a payment request can get (the program's own errors). */
export const PLAIN_REASONS: Readonly<Record<string, string>> = {
  NotTheAgent: 'it was signed by a key that isn’t this vault’s agent',
  Paused: 'the owner has paused payments',
  ZeroAmount: 'it asked to pay nothing',
  OverPerPaymentCap: 'it’s more than the agent may pay at once',
  DailyCapReached: 'it would go over the spending limit for this window',
  SellerNotApproved: 'this seller isn’t on the owner’s approved list',
  TooManyPayments: 'too many payments in this window (the list holds 16)',
  InsufficientVaultFunds: 'the vault doesn’t hold enough SOL for it',
};

export const plainReason = (e: DecodedError): string => PLAIN_REASONS[e.name] ?? `${e.message} (${e.name})`;

const sol = (l: bigint) => `${formatSol(l)} SOL`;
const technical = (e: DecodedError) => `${e.message} (${e.name})`;
const base58 = getBase58Encoder();

/** Every account the transaction loaded, in balance order: static keys, then lookup-table ones. */
function allKeys(tx: FeedTxResponse): Address[] {
  const loaded = tx.meta?.loadedAddresses;
  return [...tx.transaction.message.accountKeys, ...(loaded?.writable ?? []), ...(loaded?.readonly ?? [])];
}

function balanceDelta(tx: FeedTxResponse, keys: Address[], who: Address): bigint | null {
  const i = keys.indexOf(who);
  const pre = tx.meta?.preBalances[i];
  const post = tx.meta?.postBalances[i];
  if (i < 0 || pre === undefined || post === undefined) return null;
  return BigInt(post) - BigInt(pre);
}

type Decoded = { index: number; type: AgentWalletInstruction; signer: Address; action: string; past: string; amount?: bigint; seller?: Address; vaultOut: bigint };

/** One agent_wallet instruction for THIS owner's Rules account, or null (another vault, or unreadable). */
function decodeInstruction(ix: FeedTxResponse['transaction']['message']['instructions'][number], index: number, keys: Address[], rules: Address): Decoded | null {
  if (keys[ix.programIdIndex] !== PROGRAM_ADDRESS) return null;
  const account = (n: number) => keys[ix.accounts[n]];
  if (account(1) !== rules) return null; // every instruction takes Rules as its second account
  let data: Uint8Array;
  let type: AgentWalletInstruction;
  try {
    data = new Uint8Array(base58.encode(ix.data));
    type = identifyAgentWalletInstruction(data);
  } catch {
    return null;
  }
  const signer = account(0);
  try {
    switch (type) {
      case AgentWalletInstruction.Pay: {
        const { amount } = getPayInstructionDataDecoder().decode(data);
        const seller = account(3);
        return { index, type, signer, action: `pay ${sol(amount)}`, past: `paid ${sol(amount)}`, amount, seller, vaultOut: amount };
      }
      case AgentWalletInstruction.Withdraw: {
        const { amount } = getWithdrawInstructionDataDecoder().decode(data);
        return { index, type, signer, action: `withdraw ${sol(amount)} from the vault`, past: `withdrew ${sol(amount)} from the vault`, amount, vaultOut: amount };
      }
      case AgentWalletInstruction.SetPaused: {
        const { paused } = getSetPausedInstructionDataDecoder().decode(data);
        return paused
          ? { index, type, signer, action: 'pause payments', past: 'paused payments', vaultOut: 0n }
          : { index, type, signer, action: 'turn payments back on', past: 'turned payments back on', vaultOut: 0n };
      }
      case AgentWalletInstruction.SetRules: {
        const r = getSetRulesInstructionDataDecoder().decode(data);
        const rules = `the rules: ${sol(r.perPaymentCap)} per payment, ${sol(r.dailyCap)} per ${describeSeconds(r.windowSeconds)}`;
        return { index, type, signer, action: `set ${rules}`, past: `set ${rules}`, vaultOut: 0n };
      }
      case AgentWalletInstruction.SetSellers: {
        const { sellers } = getSetSellersInstructionDataDecoder().decode(data);
        const n = `${sellers.length} seller${sellers.length === 1 ? '' : 's'}`;
        return { index, type, signer, action: `approve ${n}`, past: `approved ${n}`, vaultOut: 0n };
      }
      case AgentWalletInstruction.SetAgent: {
        const { agent } = getSetAgentInstructionDataDecoder().decode(data);
        return agent.__option === 'Some'
          ? { index, type, signer, action: `set the agent key to ${short(agent.value)}`, past: `set the agent key to ${short(agent.value)}`, vaultOut: 0n }
          : { index, type, signer, action: 'remove the agent key', past: 'removed the agent key', vaultOut: 0n };
      }
      case AgentWalletInstruction.Initialize: {
        const r = getInitializeInstructionDataDecoder().decode(data);
        const rules = `(${sol(r.perPaymentCap)} per payment, ${sol(r.dailyCap)} per ${describeSeconds(r.windowSeconds)})`;
        return { index, type, signer, action: `create the vault ${rules}`, past: `created the vault ${rules}`, vaultOut: 0n };
      }
      case AgentWalletInstruction.Close:
        return { index, type, signer, action: 'close the vault', past: 'closed the vault', vaultOut: 0n };
    }
  } catch {
    return null;
  }
  return null;
}

/** Which instruction failed, if the transaction failed inside one. */
function failedIndex(err: unknown): number | null {
  const ie = err && typeof err === 'object' ? (err as { InstructionError?: unknown }).InstructionError : undefined;
  return Array.isArray(ie) && ie.length === 2 ? Number(ie[0]) : null;
}

/**
 * The feed entries for one confirmed transaction: one per agent_wallet instruction for
 * this owner's vault, else a deposit (the vault's balance went up), else one "not decoded".
 */
export function decodeFeedTransaction(signature: Signature, tx: FeedTxResponse, addresses: VaultAddresses): FeedEntry[] {
  if (!tx.meta) return [];
  const keys = allKeys(tx);
  const programs = tx.transaction.message.instructions.map((ix) => keys[ix.programIdIndex]);
  const err = tx.meta.err;
  // Errors are named from the IDL and fixed tables only: never from log lines (see the top).
  const error = err ? decodeTransactionError(err, programs, []) : null;
  // Signer keys are always static keys, never lookup-table ones.
  const message = tx.transaction.message;
  const signers = new Set(message.accountKeys.slice(0, message.header?.numRequiredSignatures ?? 1));
  const payer = keys[0];
  const base = { signature, slot: tx.slot, blockTime: tx.blockTime };
  const decoded = tx.transaction.message.instructions
    .map((ix, i) => decodeInstruction(ix, i, keys, addresses.rules))
    .filter((d): d is Decoded => d !== null);

  if (decoded.length === 0) {
    const vaultDelta = balanceDelta(tx, keys, addresses.vault);
    if (!err && vaultDelta !== null && vaultDelta > 0n) {
      return [{ ...base, id: `${signature}:deposit`, order: -1, signer: payer, kind: 'deposit', status: 'done', action: `deposit ${sol(vaultDelta)} into the vault`, past: `deposited ${sol(vaultDelta)} into the vault`, amount: vaultDelta }];
    }
    const other: FeedEntry = { ...base, id: `${signature}:other`, order: -1, signer: payer, kind: 'other', status: 'done', action: 'send a transaction that touched this vault’s accounts', past: 'sent a transaction that touched this vault’s accounts (not decoded here: see Explorer)' };
    if (error) Object.assign(other, { status: 'failed', reason: technical(error), errorName: error.name });
    return [other];
  }

  const failedAt = err ? failedIndex(err) : null;
  // Paid out of the vault by agent_wallet in this transaction; the balances must agree.
  const vaultOut = decoded.reduce((sum, d) => sum + d.vaultOut, 0n);
  const vaultDelta = balanceDelta(tx, keys, addresses.vault);
  const paySellers = decoded.filter((d) => d.type === AgentWalletInstruction.Pay).map((d) => d.seller);

  return decoded.map((d): FeedEntry => {
    const isPay = d.type === AgentWalletInstruction.Pay;
    const signed = signers.has(d.signer);
    const entry: FeedEntry = {
      ...base,
      id: `${signature}:${d.index}`,
      order: d.index,
      signer: signed ? d.signer : payer,
      ...(signed ? {} : { unsignedName: d.signer }),
      kind: isPay ? 'payment' : 'owner',
      status: 'done',
      action: d.action,
      past: d.past,
      amount: d.amount,
      seller: d.seller,
    };
    if (error) {
      if (failedAt === d.index) {
        // Refused = the vault's own rules said no. Any other failure is not a rule.
        const byRule = isPay && error.kind === 'program';
        entry.status = byRule ? 'refused' : 'failed';
        entry.reason = byRule ? plainReason(error) : technical(error);
        entry.errorName = error.name;
      } else {
        entry.status = 'not-run';
        entry.reason = failedAt === null ? `the network refused the transaction: ${error.message}` : `another step in the same transaction failed (${error.name}), so none of it happened`;
      }
      return entry;
    }
    if (isPay) {
      entry.status = 'paid';
      const sellerDelta = balanceDelta(tx, keys, d.seller!);
      const sellerAlone = paySellers.filter((s) => s === d.seller).length === 1 && d.seller !== keys[0];
      entry.checked = vaultDelta === -vaultOut && (!sellerAlone || sellerDelta === d.amount);
    }
    return entry;
  });
}

// ---------- reading devnet ----------

export type FeedRpc = Rpc<GetSignaturesForAddressApi & GetTransactionApi>;

/**
 * Confirmed transactions never change, so each one is read once and kept in `entries`.
 * `tries` counts reads that threw; after UNREADABLE_AFTER of them the transaction is kept
 * as an "unreadable" entry, so one bad transaction can't stop the feed.
 */
export type FeedCache = { entries: Map<string, FeedEntry[]>; tries: Map<string, number> };

export const newFeedCache = (): FeedCache => ({ entries: new Map(), tries: new Map() });

const UNREADABLE_AFTER = 3;

/** Rate limiting is the network's problem, not the transaction's: it fails the whole read, to be tried again later. */
export function isRateLimited(e: unknown): boolean {
  if (isSolanaError(e, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR)) return e.context.statusCode === 429;
  return /429|Too Many/i.test(e instanceof Error ? e.message : String(e));
}

export type FeedRead = { entries: FeedEntry[]; waiting: number; newCount: number };

export type ReadFeedOptions = {
  /** Signatures asked for, per address. */
  limit?: number;
  /** Transactions read per call; older history fills in over the next calls (public devnet RPC rate-limits). */
  maxReads?: number;
  /** A pause between two transaction reads, in ms. */
  gapMs?: number;
};

/**
 * The newest transactions on this owner's Rules account and vault, decoded. `since` (unix
 * seconds) skips anything older. Only transactions not in `cache` are fetched.
 */
export async function readFeed(rpc: FeedRpc, addresses: VaultAddresses, cache: FeedCache, since: number | null, options: ReadFeedOptions = {}): Promise<FeedRead> {
  const { limit = 40, maxReads = 12, gapMs = 0 } = options;
  const lists = await Promise.all([
    rpc.getSignaturesForAddress(addresses.rules, { limit, commitment: 'confirmed' }).send(),
    rpc.getSignaturesForAddress(addresses.vault, { limit, commitment: 'confirmed' }).send(),
  ]);
  // Owner actions touch only Rules and deposits only the vault, so the two lists can reach
  // back to different times. A full list may be missing older ones: keep only the stretch
  // both lists cover, so nothing in view has a gap (an older history is on Explorer).
  let cutoff = 0n;
  for (const list of lists) {
    if (list.length >= limit && list.length > 0) {
      const oldest = list.reduce((m, s) => (s.slot < m ? s.slot : m), list[0].slot);
      if (oldest > cutoff) cutoff = oldest;
    }
  }
  const seen = new Map<string, { signature: Signature; slot: bigint; blockTime: bigint | null }>();
  for (const s of lists.flat()) {
    if (s.slot < cutoff) continue;
    if (since !== null && s.blockTime !== null && Number(s.blockTime) < since) continue;
    seen.set(s.signature, { signature: s.signature, slot: s.slot, blockTime: s.blockTime });
  }
  const wanted = [...seen.values()].sort((a, b) => (a.slot === b.slot ? 0 : a.slot > b.slot ? -1 : 1));
  let reads = 0;
  let newCount = 0;
  for (const s of wanted) {
    if (cache.entries.has(s.signature)) continue;
    if (reads >= maxReads) break;
    if (reads > 0 && gapMs > 0) await new Promise((r) => setTimeout(r, gapMs));
    reads += 1;
    let tx: FeedTxResponse | null;
    try {
      tx = (await rpc
        .getTransaction(s.signature, { commitment: 'confirmed', encoding: 'json', maxSupportedTransactionVersion: MAX_SUPPORTED_TRANSACTION_VERSION })
        .send()) as unknown as FeedTxResponse | null;
    } catch (e) {
      if (isRateLimited(e)) throw e;
      const tries = (cache.tries.get(s.signature) ?? 0) + 1;
      cache.tries.set(s.signature, tries);
      if (tries >= UNREADABLE_AFTER) {
        const why = e instanceof Error ? e.message : String(e);
        cache.entries.set(s.signature, [unreadableEntry(s, addresses, why)]);
        newCount += 1;
      }
      continue;
    }
    if (!tx) continue; // listed but not served yet: next round
    cache.entries.set(s.signature, decodeFeedTransaction(s.signature, tx, addresses));
    newCount += 1;
  }
  const entries = wanted.flatMap((s) => cache.entries.get(s.signature) ?? []).sort(newestFirst);
  return { entries, waiting: wanted.filter((s) => !cache.entries.has(s.signature)).length, newCount };
}

/** Newest first: by slot, then (same slot) by signature, then by position in the transaction. */
export function newestFirst(a: FeedEntry, b: FeedEntry): number {
  if (a.slot !== b.slot) return a.slot > b.slot ? -1 : 1;
  if (a.signature !== b.signature) return a.signature < b.signature ? 1 : -1;
  return b.order - a.order;
}

function unreadableEntry(s: { signature: Signature; slot: bigint; blockTime: bigint | null }, addresses: VaultAddresses, why: string): FeedEntry {
  return {
    signature: s.signature,
    slot: s.slot,
    blockTime: s.blockTime,
    id: `${s.signature}:unreadable`,
    order: -1,
    signer: addresses.rules, // unknown: not shown for this kind
    kind: 'unreadable',
    status: 'done',
    action: 'read a transaction',
    past: 'could not be read here',
    reason: why.slice(0, 160),
  };
}

// ---------- words ----------

export type Labeller = (address: Address) => string;

/** One sentence for an entry: who, what, and what happened. */
export function describeEntry(e: FeedEntry, label: Labeller): string {
  if (e.kind === 'unreadable') return `A transaction on this vault that devnet wouldn’t serve to this page (${e.reason}): see Explorer`;
  const who = e.unsignedName ? `${label(e.signer)} (naming ${label(e.unsignedName)}, who didn’t sign)` : label(e.signer);
  const what = e.kind === 'payment' ? `${e.action} to ${label(e.seller!)}` : e.action;
  switch (e.status) {
    case 'paid':
      return `${who} paid ${sol(e.amount!)} to ${label(e.seller!)}`;
    case 'refused':
      return `${who} asked to ${what}: refused, ${e.reason}`;
    case 'failed':
      return `${who} tried to ${what}: failed, ${e.reason}`;
    case 'not-run':
      return `${who} asked to ${what}: not done, ${e.reason}`;
    default:
      return `${who} ${e.past}`;
  }
}

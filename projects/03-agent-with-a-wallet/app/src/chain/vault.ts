// Reading the vault: addresses, account checks, decoding and the spent-in-window math.
// Everything read from the chain is untrusted: it's checked before use, and the page only
// ever shows it as React text.
import {
  containsBytes,
  isSome,
  type Address,
  type MaybeEncodedAccount,
} from '@solana/kit';
import { getSysvarClockDecoder } from '@solana/sysvars';
import { findRulesPda, findVaultPda, getRulesDecoder, RULES_DISCRIMINATOR, type PaymentRecord } from '../generated';
import { MAX_PAYMENTS_PER_WINDOW, MAX_SELLERS, PROGRAM_ADDRESS, RULES_ACCOUNT_SIZE } from './config';

export type VaultAddresses = { rules: Address; vault: Address };

/** DESIGN.md: Rules at ["rules", owner], the vault at ["vault", owner], both under this program. */
export async function deriveVaultAddresses(owner: Address): Promise<VaultAddresses> {
  const [[rules], [vault]] = await Promise.all([findRulesPda({ owner }), findVaultPda({ owner })]);
  return { rules, vault };
}

// ---------- the program account ----------

export type ProgramStatus =
  | { status: 'missing' }
  | { status: 'not-executable'; owner: Address }
  | { status: 'ok'; loader: Address };

/** Is the program deployed? Its account must exist and be marked executable. */
export function checkProgramAccount(account: MaybeEncodedAccount): ProgramStatus {
  if (!account.exists) return { status: 'missing' };
  if (!account.executable) return { status: 'not-executable', owner: account.programAddress };
  return { status: 'ok', loader: account.programAddress };
}

// ---------- the Rules account ----------

export type PaymentSlot = { slot: number; timestamp: bigint; amount: bigint };

export type RulesView = {
  owner: Address;
  agent: Address | null;
  paused: boolean;
  perPaymentCap: bigint;
  dailyCap: bigint;
  windowSeconds: bigint;
  sellers: Address[];
  payments: PaymentSlot[];
};

export type RulesState =
  | { status: 'missing' }
  | { status: 'ok'; rules: RulesView }
  | { status: 'invalid'; reason: string };

/**
 * Checks and decodes the Rules account. Refuses anything that isn't exactly what this
 * program writes: owned by the program, the right size, the right 8-byte type marker
 * (discriminator), decodable, and holding the owner we derived it from.
 */
export function readRulesAccount(account: MaybeEncodedAccount, expectedOwner: Address): RulesState {
  if (!account.exists) return { status: 'missing' };
  if (account.programAddress !== PROGRAM_ADDRESS) {
    return { status: 'invalid', reason: `owned by ${account.programAddress}, not the agent_wallet program` };
  }
  if (account.data.length !== RULES_ACCOUNT_SIZE) {
    return { status: 'invalid', reason: `unexpected size: ${account.data.length} bytes, expected ${RULES_ACCOUNT_SIZE}` };
  }
  if (!containsBytes(account.data, RULES_DISCRIMINATOR, 0)) {
    return { status: 'invalid', reason: 'not a Rules account (discriminator mismatch)' };
  }
  let decoded;
  try {
    decoded = getRulesDecoder().decode(account.data);
  } catch (e) {
    return { status: 'invalid', reason: `couldn’t decode it: ${e instanceof Error ? e.message : String(e)}` };
  }
  if (decoded.owner !== expectedOwner) {
    return { status: 'invalid', reason: `it names a different owner (${decoded.owner})` };
  }
  if (decoded.sellers.length > MAX_SELLERS) {
    return { status: 'invalid', reason: `it lists ${decoded.sellers.length} sellers, more than ${MAX_SELLERS}` };
  }
  if (decoded.payments.length !== MAX_PAYMENTS_PER_WINDOW) {
    return { status: 'invalid', reason: `it holds ${decoded.payments.length} payment slots, not ${MAX_PAYMENTS_PER_WINDOW}` };
  }
  return {
    status: 'ok',
    rules: {
      owner: decoded.owner,
      agent: isSome(decoded.agent) ? decoded.agent.value : null,
      paused: decoded.paused,
      perPaymentCap: decoded.perPaymentCap,
      dailyCap: decoded.dailyCap,
      windowSeconds: decoded.windowSeconds,
      sellers: [...decoded.sellers],
      payments: decoded.payments.map((p: PaymentRecord, slot: number) => ({
        slot,
        timestamp: p.timestamp,
        amount: p.amount,
      })),
    },
  };
}

// ---------- spent in the current window ----------

export type WindowEntry = PaymentSlot & {
  /** Seconds until it stops counting: timestamp + window − now. */
  expiresInSeconds: bigint;
  /** True when the timestamp is ahead of the chain clock. It still counts (DESIGN.md). */
  future: boolean;
};

export type WindowSummary = {
  spent: bigint;
  entries: WindowEntry[]; // the records that still count, oldest first
  /** Slots `pay` treats as taken: in the window and amount > 0 (= entries.length). */
  usedSlots: number;
  /** Non-empty but expired: still in the bytes, freed by the next pay (or set_rules). */
  staleSlots: number;
};

/**
 * The program's exact rule (DESIGN.md "The rolling window", state.rs clear_expired_and_sum):
 * a slot with amount 0 is empty; a record counts while now − timestamp < window_seconds;
 * a timestamp in the future gives a negative age, so it counts too.
 */
export function summarizeWindow(payments: PaymentSlot[], windowSeconds: bigint, now: bigint): WindowSummary {
  let spent = 0n;
  let staleSlots = 0;
  const entries: WindowEntry[] = [];
  for (const p of payments) {
    if (p.amount === 0n) continue;
    const age = now - p.timestamp;
    if (age < windowSeconds) {
      spent += p.amount;
      entries.push({ ...p, expiresInSeconds: p.timestamp + windowSeconds - now, future: age < 0n });
    } else {
      staleSlots += 1; // `pay` clears these before it looks for a free slot
    }
  }
  entries.sort((a, b) => (a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : a.slot - b.slot));
  return { spent, entries, usedSlots: entries.length, staleSlots };
}

/** What `pay` and `withdraw` may take out: everything above the rent floor. */
export function spendable(vaultBalance: bigint, rentFloor: bigint): bigint {
  return vaultBalance > rentFloor ? vaultBalance - rentFloor : 0n;
}

const SYSVAR_PROGRAM_ADDRESS = 'Sysvar1111111111111111111111111111111111111';

/** The chain's clock, as programs see it (Clock sysvar → unix_timestamp). */
export function readClockTimestamp(account: MaybeEncodedAccount): bigint | null {
  if (!account.exists || account.programAddress !== SYSVAR_PROGRAM_ADDRESS) return null;
  try {
    return getSysvarClockDecoder().decode(account.data).unixTimestamp;
  } catch {
    return null;
  }
}

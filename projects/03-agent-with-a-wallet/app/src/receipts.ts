// The receipts list: one entry per transaction the owner signed here. Kept in this
// browser's localStorage, keyed by the owner address (the fee payer that signed).
// Links only: action, time, signature, and whether it's confirmed yet.
import { getBase58Encoder, isAddress, type Address } from '@solana/kit';

/**
 * confirmed: landed and succeeded. unconfirmed: sent, but the confirmation was lost, so
 * the page is still checking (the same action is blocked meanwhile). failed: landed but
 * refused on-chain (only the fee was charged). expired: never landed, nothing moved.
 * unknown: the page gave up checking (no expiry height was saved), so only Explorer can say.
 */
export type ReceiptStatus = 'confirmed' | 'unconfirmed' | 'failed' | 'expired' | 'unknown';

export type Receipt = {
  action: string;
  /** The ActionKind, used to block re-sending the same action while one is unconfirmed. */
  kind?: string;
  at: string;
  signature: string;
  status: ReceiptStatus;
  note?: string;
  /** Decimal string: the last block height at which this transaction could still land. */
  lastValidBlockHeight?: string;
  /** The program called by each instruction, in order: decodes an on-chain refusal after a reload. */
  programs?: string[];
};

const MAX_RECEIPTS = 50;
const STATUSES: readonly ReceiptStatus[] = ['confirmed', 'unconfirmed', 'failed', 'expired', 'unknown'];
const MAX_PROGRAMS = 8;
const keyFor = (owner: Address) => `agent-wallet:receipts:v1:${owner}`;

// localStorage can be edited by anyone with this browser, so entries are checked again on load.
function isSignature(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(value)) return false;
  try {
    return getBase58Encoder().encode(value).length === 64;
  } catch {
    return false;
  }
}

export function loadReceipts(owner: Address): Receipt[] {
  try {
    const raw = JSON.parse(localStorage.getItem(keyFor(owner)) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((r) => r && typeof r.action === 'string' && typeof r.at === 'string' && isSignature(r.signature))
      .map(
        (r): Receipt => ({
          action: r.action.slice(0, 80),
          kind: typeof r.kind === 'string' && /^[a-z_]{1,20}$/.test(r.kind) ? r.kind : undefined,
          at: r.at.slice(0, 40),
          signature: r.signature,
          // Entries from before statuses existed were saved only once confirmed.
          status: STATUSES.includes(r.status) ? r.status : 'confirmed',
          note: typeof r.note === 'string' ? r.note.slice(0, 120) : undefined,
          lastValidBlockHeight:
            typeof r.lastValidBlockHeight === 'string' && /^\d{1,20}$/.test(r.lastValidBlockHeight) ? r.lastValidBlockHeight : undefined,
          programs:
            Array.isArray(r.programs) && r.programs.length <= MAX_PROGRAMS && r.programs.every((p: unknown) => typeof p === 'string' && isAddress(p))
              ? r.programs
              : undefined,
        }),
      )
      .slice(0, MAX_RECEIPTS);
  } catch {
    return [];
  }
}

function save(owner: Address, list: Receipt[]): Receipt[] {
  try {
    localStorage.setItem(keyFor(owner), JSON.stringify(list));
  } catch {
    // Storage full or blocked: the list still shows for this session.
  }
  return list;
}

export function addReceipt(owner: Address, receipt: Receipt): Receipt[] {
  return save(owner, [receipt, ...loadReceipts(owner).filter((r) => r.signature !== receipt.signature)].slice(0, MAX_RECEIPTS));
}

export function updateReceipt(owner: Address, signature: string, patch: Pick<Receipt, 'status' | 'note'>): Receipt[] {
  return save(
    owner,
    loadReceipts(owner).map((r) => (r.signature === signature ? { ...r, ...patch } : r)),
  );
}

export function clearReceipts(owner: Address): void {
  try {
    localStorage.removeItem(keyFor(owner));
  } catch {
    // ignore
  }
}

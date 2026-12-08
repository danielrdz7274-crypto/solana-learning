// Turns a failed send into one plain-English sentence.
// Kit wraps errors in layers (send → simulation → instruction), so we walk the chain.
import {
  isSolanaError,
  SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM,
  SOLANA_ERROR__TRANSACTION_ERROR__ACCOUNT_NOT_FOUND,
  SOLANA_ERROR__TRANSACTION_ERROR__INSUFFICIENT_FUNDS_FOR_FEE,
  SOLANA_ERROR__TRANSACTION_ERROR__INSUFFICIENT_FUNDS_FOR_RENT,
} from '@solana/kit';
import { COUNTER_ERROR__COUNTER_OVERFLOW, COUNTER_ERROR__UNAUTHORIZED } from './generated';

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

export function explainError(error: unknown, action: 'create' | 'increment'): string {
  for (const e of errorChain(error)) {
    if (isUserRejection(e)) return 'You declined in Phantom. Nothing was sent.';
    if (isSolanaError(e, SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM)) {
      const code = e.context.code;
      if (code === COUNTER_ERROR__UNAUTHORIZED)
        return 'Only the counter’s owner can press +1, and the connected wallet isn’t the owner (program error 6000, Unauthorized).';
      if (code === COUNTER_ERROR__COUNTER_OVERFLOW)
        return 'The counter is at 10, its maximum. It can’t go higher (program error 6001, CounterOverflow).';
      if (code === 0 && action === 'create')
        return 'The counter already exists, so it can’t be created again (System Program: account already in use).';
      if (code === 1) return 'Not enough devnet SOL in this wallet to cover the rent and fee.';
    }
    if (
      isSolanaError(e, SOLANA_ERROR__TRANSACTION_ERROR__INSUFFICIENT_FUNDS_FOR_FEE) ||
      isSolanaError(e, SOLANA_ERROR__TRANSACTION_ERROR__ACCOUNT_NOT_FOUND) ||
      isSolanaError(e, SOLANA_ERROR__TRANSACTION_ERROR__INSUFFICIENT_FUNDS_FOR_RENT)
    ) {
      return 'Not enough devnet SOL in this wallet. Add some (faucet.solana.com), then try again.';
    }
  }
  const message = error instanceof Error ? error.message : String(error);
  return `It didn’t go through: ${message}`;
}

// Amounts and inputs. All money is a bigint number of lamports (1 SOL = 1,000,000,000
// lamports). No floating point anywhere: SOL strings are parsed digit by digit.
import { isAddress, isOffCurveAddress, type Address } from '@solana/kit';
import { MAX_WINDOW_SECONDS, MIN_WINDOW_SECONDS } from '../generated';

export const LAMPORTS_PER_SOL = 1_000_000_000n;
export const U64_MAX = 18_446_744_073_709_551_615n;
export const I64_MAX = 9_223_372_036_854_775_807n;

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

/**
 * "1.5" → 1_500_000_000n. Accepts plain decimal SOL only: digits, one optional dot, at
 * most 9 digits after it. Rejects empty input, signs, exponents, commas, spaces inside,
 * more than 9 decimals and anything above u64::MAX lamports.
 */
export function parseSol(input: string): Parsed<bigint> {
  const text = input.trim();
  if (text === '') return { ok: false, error: 'Enter an amount in SOL.' };
  if (text.startsWith('-')) return { ok: false, error: 'The amount can’t be negative.' };
  const match = /^(\d*)(?:\.(\d*))?$/.exec(text);
  if (!match || (match[1] === '' && (match[2] ?? '') === '')) {
    return { ok: false, error: 'Use a plain number of SOL, like 0.01.' };
  }
  const whole = match[1] === '' ? '0' : match[1];
  const fraction = match[2] ?? '';
  if (fraction.length > 9) {
    return { ok: false, error: 'At most 9 decimals: 1 lamport is 0.000000001 SOL.' };
  }
  const lamports = BigInt(whole) * LAMPORTS_PER_SOL + BigInt(fraction.padEnd(9, '0') || '0');
  if (lamports > U64_MAX) return { ok: false, error: 'That amount is too large.' };
  return { ok: true, value: lamports };
}

/** Exact SOL text from lamports: 1_500_000_000n → "1.5". */
export function formatSol(lamports: bigint): string {
  const negative = lamports < 0n;
  const abs = negative ? -lamports : lamports;
  const whole = abs / LAMPORTS_PER_SOL;
  const frac = (abs % LAMPORTS_PER_SOL).toString().padStart(9, '0').replace(/0+$/, '');
  return `${negative ? '-' : ''}${groupDigits(whole.toString())}${frac ? `.${frac}` : ''}`;
}

/** 1234567n → "1,234,567". */
export function formatLamports(lamports: bigint): string {
  const negative = lamports < 0n;
  return `${negative ? '-' : ''}${groupDigits((negative ? -lamports : lamports).toString())}`;
}

function groupDigits(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Window length in whole seconds. The program's own range check still applies on-chain. */
export function parseWindowSeconds(input: string): Parsed<bigint> {
  const text = input.trim();
  if (text === '') return { ok: false, error: 'Enter the window length in seconds.' };
  if (!/^\d+$/.test(text)) return { ok: false, error: 'Use a whole number of seconds, like 86400.' };
  const value = BigInt(text);
  if (value > I64_MAX) return { ok: false, error: 'That number is too large.' };
  return { ok: true, value };
}

export function windowWarning(seconds: bigint): string | null {
  if (seconds < MIN_WINDOW_SECONDS || seconds > MAX_WINDOW_SECONDS) {
    return `The program accepts ${MIN_WINDOW_SECONDS} to ${MAX_WINDOW_SECONDS.toLocaleString('en-US')} seconds (30 days). It will refuse this one (InvalidWindow).`;
  }
  return null;
}

export function parseAddress(input: string): Parsed<Address> {
  const text = input.trim();
  if (text === '') return { ok: false, error: 'Enter an address.' };
  if (!isAddress(text)) return { ok: false, error: 'That isn’t a valid Solana address.' };
  return { ok: true, value: text };
}

export const OFF_CURVE_AGENT = 'This address can’t sign, so it can’t be an agent key.';

/**
 * An agent key must be able to sign. Off-curve addresses (PDAs, and about half of all
 * random 32-byte values) have no private key: as the agent they could never pay, and
 * "Fund agent" would strand SOL there. The program doesn't check this, so the page does.
 */
export function parseAgentKey(input: string): Parsed<Address> {
  const parsed = parseAddress(input);
  if (!parsed.ok) return parsed;
  if (isOffCurveAddress(parsed.value)) return { ok: false, error: OFF_CURVE_AGENT };
  return parsed;
}

/** "86400" → "1 day", "120" → "2 min". For labels only. */
export function describeSeconds(seconds: bigint): string {
  const s = Number(seconds);
  if (!Number.isFinite(s)) return `${seconds} s`;
  if (s % 86_400 === 0) return `${s / 86_400} day${s === 86_400 ? '' : 's'}`;
  if (s % 3_600 === 0) return `${s / 3_600} h`;
  if (s % 60 === 0) return `${s / 60} min`;
  return `${s} s`;
}

export const short = (addr: string) => `${addr.slice(0, 4)}…${addr.slice(-4)}`;

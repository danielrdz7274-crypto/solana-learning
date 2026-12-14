// Pre-commit safety check: stops a Solana private key or an Anthropic API key from reaching this public repo.
//
// Runs automatically before every commit (see .githooks/pre-commit).
// Run it by hand to scan every tracked file:   node .githooks/check-secrets.mjs --all
//
// It blocks:
//   1. Key-like FILE NAMES: wallet.json, id.json, *keypair*.json, *.key, *.pem, .env, .env.*
//      (these are refused by name; their contents are never opened)
//   2. Private keys INSIDE any text file, in the two formats Solana uses:
//      - a list of 64 numbers, e.g. [12,250,...]        (Solana CLI / wallet.json format)
//      - an 87-88 character base58 string                (Phantom's "export private key" format)
//      A transaction signature looks exactly like format 2, so each candidate is tested:
//      a real Solana private key is 32 secret bytes + the public key they produce.
//      Signatures and random numbers fail that test, so they don't trigger false alarms.
//   3. An Anthropic API key (sk-ant-...) INSIDE any text file: a pasted log, a README, a saved run.
//
// It can't catch a recovery (seed) phrase written out as words. That one stays on paper only.
// It never prints what it found, only where, so the key doesn't end up in your terminal history.

import { execFileSync } from 'node:child_process';
import { createPrivateKey, createPublicKey } from 'node:crypto';
import path from 'node:path';

const scanAll = process.argv.includes('--all');

const git = (args) => execFileSync('git', args, { maxBuffer: 64 * 1024 * 1024 });

// Staged files that are being added or changed (or every tracked file with --all).
const files = (scanAll
  ? git(['ls-files', '-z'])
  : git(['diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR'])
).toString('utf8').split('\0').filter(Boolean);

const BAD_NAME = /^(wallet\.json|id\.json|.*keypair.*\.json|.*\.key|.*\.pem|\.env(\..+)?)$/i;
const ALLOWED_NAME = /^\.env\.example$/i;

const BYTE_LIST = /\[\s*(?:\d{1,3}\s*,\s*){63}\d{1,3}\s*\]/g;
const BASE58_64B = /(?<![1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{86,90}(?![1-9A-HJ-NP-Za-km-z])/g;
const ANTHROPIC_KEY = /sk-ant-[A-Za-z0-9_-]{20,}/g;

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58Decode(str) {
  let n = 0n;
  for (const ch of str) n = n * 58n + BigInt(B58.indexOf(ch));
  const bytes = [];
  while (n > 0n) { bytes.unshift(Number(n % 256n)); n /= 256n; }
  for (const ch of str) { if (ch === '1') bytes.unshift(0); else break; }
  return Buffer.from(bytes);
}

// True if these 64 bytes are a real Solana keypair: secret seed (32) + its own public key (32).
const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');
function isSolanaKeypair(bytes) {
  if (bytes.length !== 64) return false;
  try {
    const priv = createPrivateKey({
      key: Buffer.concat([ED25519_PKCS8_PREFIX, bytes.subarray(0, 32)]),
      format: 'der',
      type: 'pkcs8',
    });
    const pub = Buffer.from(createPublicKey(priv).export({ format: 'jwk' }).x, 'base64url');
    return pub.equals(bytes.subarray(32));
  } catch {
    return false;
  }
}

const problems = [];
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

for (const file of files) {
  const name = path.posix.basename(file);
  if (BAD_NAME.test(name) && !ALLOWED_NAME.test(name)) {
    problems.push(`${file}: file name looks like a key or secrets file`);
    continue; // refuse by name, never open it
  }

  let buf;
  try { buf = git(['show', `:${file}`]); } catch { continue; } // e.g. a file deleted from the index
  if (buf.length > 5 * 1024 * 1024 || buf.includes(0)) continue; // skip big or binary files (screenshots)
  const text = buf.toString('utf8');

  for (const m of text.matchAll(BYTE_LIST)) {
    const nums = m[0].slice(1, -1).split(',').map((s) => Number(s.trim()));
    if (nums.every((x) => x <= 255) && isSolanaKeypair(Buffer.from(nums))) {
      problems.push(`${file}:${lineOf(text, m.index)}: Solana private key (list of 64 numbers)`);
    }
  }
  for (const m of text.matchAll(BASE58_64B)) {
    if (isSolanaKeypair(base58Decode(m[0]))) {
      problems.push(`${file}:${lineOf(text, m.index)}: Solana private key (base58 text)`);
    }
  }
  for (const m of text.matchAll(ANTHROPIC_KEY)) {
    problems.push(`${file}:${lineOf(text, m.index)}: Anthropic API key (sk-ant-...)`);
  }
}

if (problems.length) {
  console.error('\n  COMMIT BLOCKED: this would publish a secret (a private key or an API key) to a public repo.\n');
  for (const p of problems) console.error(`  - ${p}`);
  console.error('\n  Unstage it:  git restore --staged <file>');
  console.error('  If a key was ever pushed before, treat it as stolen: move any funds and make a new one');
  console.error('  (an Anthropic API key: delete it in the Claude Console and make a new one).\n');
  process.exitCode = 1;
} else if (scanAll) {
  console.log(`Scanned ${files.length} tracked files: no key files or private keys found.`);
}

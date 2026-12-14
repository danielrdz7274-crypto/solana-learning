// Key files for the agent and the sellers. They live OUTSIDE the repo, in a folder of their
// own, and nothing here ever prints, logs or copies a key's bytes. Only public addresses
// are shown, and only public addresses are written inside the project
// (.local/devnet-addresses.json, git-ignored).
//
//   agent      the AI's key: it can only ASK the vault to pay. Holds a little SOL for fees.
//   seller-a…d the four sellers' payout addresses. Kept so their devnet SOL can be swept
//              back to the owner afterwards (npm run agent -- sweep).
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve, isAbsolute, sep } from 'node:path';
import {
  address,
  createKeyPairSignerFromBytes,
  generateKeyPairSigner,
  isAddress,
  writeKeyPairSigner,
  type Address,
  type KeyPairSigner,
} from '@solana/kit';

export const KEY_NAMES = ['agent', 'seller-a', 'seller-b', 'seller-c', 'seller-d'] as const;
export type KeyName = (typeof KEY_NAMES)[number];
export type SellerId = 'a' | 'b' | 'c' | 'd';
export const SELLER_IDS: readonly SellerId[] = ['a', 'b', 'c', 'd'];

/** npm runs scripts from the app folder; everything else is found from there. */
export const APP_DIR = (() => {
  const dir = process.cwd();
  const pkg = join(dir, 'package.json');
  if (!existsSync(pkg) || JSON.parse(readFileSync(pkg, 'utf8')).name !== 'agent-wallet-owner-page') {
    throw new Error('Run this through npm from the app folder: cd projects/03-agent-with-a-wallet/app && npm run agent -- <command>');
  }
  return dir;
})();

const ADDRESSES_FILE = join(APP_DIR, '.local', 'devnet-addresses.json');

function repoRoot(from: string): string | null {
  let dir = from;
  for (;;) {
    if (existsSync(join(dir, '.git'))) return dir;
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

/** The key folder. Refused if it sits inside the git repo, where a commit could pick it up. */
export const KEYS_DIR = (() => {
  const dir = resolve(process.env.AGENT_WALLET_KEYS_DIR ?? join(homedir(), '.config', 'agent-with-a-wallet'));
  const root = repoRoot(APP_DIR);
  if (root) {
    // Real paths, so a junction or symlink can't hide the repo (review F5).
    const real = (p: string) => (existsSync(p) ? realpathSync.native(p) : p);
    const rel = relative(real(root), real(dir));
    const outside = rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel);
    if (!outside) {
      throw new Error(`The key folder ${dir} is inside the repo. Keys must live outside it (set AGENT_WALLET_KEYS_DIR to a folder elsewhere).`);
    }
  }
  return dir;
})();

const keyPath = (name: KeyName) => join(KEYS_DIR, `${name}.json`);

/**
 * Loads a key file into a signer. Errors never include the file's contents. The signer is
 * created non-extractable, so its private key can't be read back out of memory either.
 */
export async function loadSigner(name: KeyName): Promise<KeyPairSigner> {
  const path = keyPath(name);
  if (!existsSync(path)) throw new Error(`No ${name} key yet. Run: npm run agent -- setup --owner <your Phantom address>`);
  let bytes: Uint8Array;
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
    if (!Array.isArray(parsed) || parsed.length !== 64 || !parsed.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) throw new Error();
    bytes = new Uint8Array(parsed);
  } catch {
    throw new Error(`The ${name} key file isn't a 64-byte Solana key file (contents not shown).`);
  }
  try {
    return await createKeyPairSignerFromBytes(bytes, false);
  } finally {
    bytes.fill(0);
  }
}

/** Creates any key file that doesn't exist yet (never overwrites) and returns every address. */
export async function ensureKeys(): Promise<{ created: KeyName[]; addresses: Record<KeyName, Address> }> {
  mkdirSync(KEYS_DIR, { recursive: true });
  const created: KeyName[] = [];
  const addresses = {} as Record<KeyName, Address>;
  for (const name of KEY_NAMES) {
    if (!existsSync(keyPath(name))) {
      const signer = await generateKeyPairSigner(true); // extractable only so it can be saved once
      await writeKeyPairSigner(signer, keyPath(name)); // refuses to overwrite an existing file
      created.push(name);
    }
    addresses[name] = (await loadSigner(name)).address;
  }
  return { created, addresses };
}

// ---------- public addresses (safe to show and to keep in the project) ----------

export type DevnetAddresses = {
  owner: Address;
  agent: Address;
  sellers: Record<SellerId, Address>;
};

export function saveAddresses(a: DevnetAddresses): void {
  mkdirSync(dirname(ADDRESSES_FILE), { recursive: true });
  writeFileSync(ADDRESSES_FILE, JSON.stringify(a, null, 2) + '\n');
}

export function loadAddresses(): DevnetAddresses {
  if (!existsSync(ADDRESSES_FILE)) throw new Error('No addresses yet. Run: npm run agent -- setup --owner <your Phantom address>');
  const raw = JSON.parse(readFileSync(ADDRESSES_FILE, 'utf8'));
  const check = (v: unknown, what: string): Address => {
    if (typeof v !== 'string' || !isAddress(v)) throw new Error(`.local/devnet-addresses.json: ${what} isn't an address`);
    return address(v);
  };
  return {
    owner: check(raw.owner, 'owner'),
    agent: check(raw.agent, 'agent'),
    sellers: { a: check(raw.sellers?.a, 'seller a'), b: check(raw.sellers?.b, 'seller b'), c: check(raw.sellers?.c, 'seller c'), d: check(raw.sellers?.d, 'seller d') },
  };
}

/** Loads a signer and makes sure it is the key the addresses file names. */
export async function loadCheckedSigner(name: KeyName, expected: Address): Promise<KeyPairSigner> {
  const signer = await loadSigner(name);
  if (signer.address !== expected) {
    throw new Error(`The ${name} key on disk is ${signer.address}, but .local/devnet-addresses.json says ${expected}. Run setup again.`);
  }
  return signer;
}

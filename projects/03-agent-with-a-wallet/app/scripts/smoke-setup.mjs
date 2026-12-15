// Prepares the two local-only files the end-to-end smoke test needs. Both go to .local/,
// which is git-ignored. Safe to run again: it refreshes the program copy each time.
//
// 1. agent_wallet.so, the compiled program, copied from the WSL build mirror
//    (~/build/agent-with-a-wallet/target/deploy/). Only that one file is read: the
//    program's keypair file next to it is never touched.
// 2. LiteSVM's native module for Linux. LiteSVM publishes no Windows build, so on Windows
//    the end-to-end part runs inside WSL (see smoke-run.mjs). `npm pack` downloads the
//    package from the npm registry; this script then checks the tarball's sha512 against
//    the `integrity` pinned in package-lock.json, and refuses it if they differ.
//
// Pass --no-e2e to skip both (the unit checks need neither): `npm run smoke:unit` does that.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const appDir = fileURLToPath(new URL('..', import.meta.url));
const localDir = join(appDir, '.local');
mkdirSync(localDir, { recursive: true });

if (process.argv.includes('--no-e2e') || process.env.SMOKE_NO_E2E === '1') {
  console.log('smoke-setup: --no-e2e, nothing to prepare');
  process.exit(0);
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

// ---- 1. the program binary ----
const SO_IN_MIRROR = 'build/agent-with-a-wallet/target/deploy/agent_wallet.so';
const soOut = join(localDir, 'agent_wallet.so');
const part = `${soOut}.part`;
let copied = false;
if (process.platform === 'win32') {
  const fd = openSync(part, 'w');
  const r = spawnSync('wsl', ['-e', 'bash', '-lc', `cat $HOME/${SO_IN_MIRROR}`], { stdio: ['ignore', fd, 'pipe'] });
  closeSync(fd);
  if (r.status === 0) {
    renameSync(part, soOut);
    copied = true;
  } else {
    rmSync(part, { force: true });
    console.error(`smoke-setup: couldn't read ~/${SO_IN_MIRROR} in WSL: ${String(r.stderr ?? r.error ?? '').trim()}`);
  }
} else {
  // The WSL-style mirror first, then this repo's own build (`anchor test` from the repo on Linux).
  const source = [join(homedir(), SO_IN_MIRROR), join(appDir, '..', 'target', 'deploy', 'agent_wallet.so')].find((p) => existsSync(p));
  if (source) {
    copyFileSync(source, soOut);
    copied = true;
  }
}
if (!existsSync(soOut)) {
  console.error('smoke-setup: no program binary. Build it first (`anchor build`, or scripts/wsl-run.sh anchor build on Windows), or run the unit checks only: npm run smoke:unit');
  process.exit(1);
}
const so = readFileSync(soOut);
if (so.length < 4 || so[0] !== 0x7f || so[1] !== 0x45 || so[2] !== 0x4c || so[3] !== 0x46) {
  console.error('smoke-setup: .local/agent_wallet.so is not an ELF file');
  process.exit(1);
}
console.log(`smoke-setup: agent_wallet.so ${copied ? 'copied' : 'kept (copy failed, using the previous one)'}: ${so.length} bytes, sha256 ${sha256(so).slice(0, 16)}…`);

// ---- 2. LiteSVM's Linux native module ----
const version = JSON.parse(readFileSync(join(appDir, 'node_modules/litesvm/package.json'), 'utf8')).version;
const pkg = `litesvm-linux-x64-gnu`;
const nativeDir = join(localDir, `${pkg}-${version}`);
const nodeFile = join(nativeDir, 'litesvm.linux-x64-gnu.node');
if (!existsSync(nodeFile)) {
  const r = spawnSync(`npm pack ${pkg}@${version} --pack-destination .local --silent`, {
    cwd: appDir,
    shell: true, // npm is npm.cmd on Windows
    encoding: 'utf8',
  });
  const tgz = join(localDir, `${pkg}-${version}.tgz`);
  if (r.status !== 0 || !existsSync(tgz)) {
    console.error(`smoke-setup: npm pack ${pkg}@${version} failed: ${r.stderr}`);
    process.exit(1);
  }
  const bytes = readFileSync(tgz);
  rmSync(tgz, { force: true });
  const lock = JSON.parse(readFileSync(join(appDir, 'package-lock.json'), 'utf8'));
  const pinned = lock.packages?.[`node_modules/${pkg}`];
  const got = `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
  if (!pinned || pinned.version !== version || pinned.integrity !== got) {
    console.error(`smoke-setup: ${pkg}@${version} doesn't match package-lock.json (pinned ${pinned?.integrity ?? 'nothing'}, got ${got}). Not extracted.`);
    process.exit(1);
  }
  extractTarGz(bytes, nativeDir);
}
if (!existsSync(nodeFile)) {
  console.error(`smoke-setup: ${nodeFile} missing after extraction`);
  process.exit(1);
}
const extractedVersion = JSON.parse(readFileSync(join(nativeDir, 'package.json'), 'utf8')).version;
if (extractedVersion !== version) {
  console.error(`smoke-setup: native module is ${extractedVersion}, litesvm is ${version}`);
  process.exit(1);
}
console.log(`smoke-setup: ${pkg}@${version} ready (sha256 ${sha256(readFileSync(nodeFile)).slice(0, 16)}…)`);

// Minimal .tar.gz reader for npm tarballs: regular files under package/, written to `dest`
// without the package/ prefix. Refuses backslashes, colons, absolute paths and "..", and
// checks that every resolved path stays inside `dest` (this runs in Windows Node, where
// "\\" is a separator too).
function safeEntryPath(dest, name) {
  if (!name || name.includes('\\') || name.includes(':') || name.startsWith('/') || isAbsolute(name)) return null;
  if (name.split('/').includes('..')) return null;
  const root = resolve(dest);
  const out = resolve(root, name);
  return out.startsWith(root + sep) ? out : null;
}

function extractTarGz(gz, dest) {
  const tar = gunzipSync(gz);
  const text = (b, s, e) => tar.subarray(b + s, b + e).toString('utf8').replace(/\0.*$/s, '');
  for (let off = 0; off + 512 <= tar.length; ) {
    const name = text(off, 0, 100);
    if (!name) break;
    const size = parseInt(text(off, 124, 136).trim() || '0', 8);
    const type = String.fromCharCode(tar[off + 156] || 48);
    const prefix = text(off, 345, 500);
    const full = (prefix ? `${prefix}/${name}` : name).replace(/^package\//, '');
    const body = off + 512;
    if (type === '0' || type === '\0') {
      const out = safeEntryPath(dest, full);
      if (!out) {
        console.error(`smoke-setup: refusing tar entry ${JSON.stringify(full)}`);
        process.exit(1);
      }
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, tar.subarray(body, body + size));
    }
    off = body + Math.ceil(size / 512) * 512;
  }
}

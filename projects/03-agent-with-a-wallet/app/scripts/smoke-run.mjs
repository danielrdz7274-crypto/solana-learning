// Runs the bundled smoke test (.local/smoke-build/smoke.js, built by `npm run smoke`).
// The unit checks run right here. The end-to-end part needs LiteSVM's native module, which
// has no Windows build: on Windows it runs inside WSL with WSL's Node (nvm), on Linux here.
// Pass --no-e2e (or SMOKE_NO_E2E=1) to run the unit checks only: `npm run smoke:unit` does that.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = fileURLToPath(new URL('..', import.meta.url));
const bundle = '.local/smoke-build/smoke.js';
if (!existsSync(join(appDir, bundle))) {
  console.error(`smoke-run: ${bundle} not found. Use npm run smoke.`);
  process.exit(1);
}

const unit = spawnSync(process.execPath, [bundle, '--unit'], { cwd: appDir, stdio: 'inherit' });
if (unit.status !== 0) process.exit(unit.status ?? 1);

if (process.argv.includes('--no-e2e') || process.env.SMOKE_NO_E2E === '1') {
  console.log('\nEnd-to-end part SKIPPED (--no-e2e): the program itself was not run.');
  process.exit(0);
}

const version = JSON.parse(readFileSync(join(appDir, 'node_modules/litesvm/package.json'), 'utf8')).version;
const nativeRel = `.local/litesvm-linux-x64-gnu-${version}/litesvm.linux-x64-gnu.node`;

let e2e;
if (process.platform === 'linux') {
  e2e = spawnSync(process.execPath, [bundle, '--e2e'], {
    cwd: appDir,
    stdio: 'inherit',
    env: { ...process.env, NAPI_RS_NATIVE_LIBRARY_PATH: join(appDir, nativeRel) },
  });
} else if (process.platform === 'win32') {
  // The script goes in on stdin, so no quoting crosses the Windows/WSL boundary.
  const script = [
    'set -e',
    '[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1 || true',
    'major=$(node -p "process.versions.node.split(\'.\')[0]")',
    'if [ "$major" -lt 20 ]; then echo "smoke-run: WSL has Node $(node --version); need 20 or newer (nvm install 24)" >&2; exit 1; fi',
    `export NAPI_RS_NATIVE_LIBRARY_PATH="$PWD/${nativeRel}"`,
    `exec node ${bundle} --e2e`,
  ].join('\n');
  e2e = spawnSync('wsl', ['--cd', appDir, '-e', 'bash', '-l', '-s'], { input: script, stdio: ['pipe', 'inherit', 'inherit'] });
  if (e2e.error) console.error(`smoke-run: couldn't start WSL: ${e2e.error.message}`);
} else {
  console.error(`smoke-run: LiteSVM has no build for ${process.platform} here. Run the unit checks only: npm run smoke:unit`);
  process.exit(1);
}
process.exit(e2e.status ?? 1);

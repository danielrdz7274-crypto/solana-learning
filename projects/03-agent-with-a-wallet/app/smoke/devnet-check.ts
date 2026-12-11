// npm run devnet-check -- <owner address>
//
// Read-only check of the page's code against the real devnet program. It never signs and
// never sends: the owner is a "noop" signer (an address that can't sign anything), and the
// only network calls are reads plus simulateTransaction with signature checks off.
//
// 1. The page's read path (src/chain/read.ts): program account, PDAs, Rules, vault, clock.
// 2. If the owner has no vault yet: the page's `initialize` (default form values, no agent),
//    planned by the same Kit planner and simulated by the same preflight as the page, as a
//    v1 and a v0 transaction. Plus one expected refusal, decoded.
//    If the vault exists: withdraw(0), which must be refused with ZeroAmount.
import { address, createClient, createNoopSigner, createSolanaRpc, isAddress, type Instruction } from '@solana/kit';
import { rpcTransactionPlanner } from '@solana/kit-plugin-rpc';
import { buildInitialize, buildSetPaused, buildWithdraw, type OwnerContext } from '../src/chain/actions';
import { NETWORK_LABEL, PROGRAM_ADDRESS, RPC_URL } from '../src/chain/config';
import { loadVaultData } from '../src/chain/read';
import { formatLamports, formatSol } from '../src/chain/sol';
import { preflightWithRpc, programsOf } from '../src/chain/tx';

const arg = process.argv[2];
if (!arg || !isAddress(arg)) {
  console.error('usage: npm run devnet-check -- <owner wallet address>');
  process.exit(2);
}
const ownerAddress = address(arg);
const rpc = createSolanaRpc(RPC_URL);
const sol = (l: bigint) => `${formatSol(l)} SOL (${formatLamports(l)} lamports)`;
let failed = 0;
const expect = (ok: boolean, what: string) => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${what}`);
  if (!ok) failed += 1;
};

console.log(`Read-only check against ${NETWORK_LABEL} (${RPC_URL}). Nothing is signed or sent.\n`);
const data = await loadVaultData(rpc, ownerAddress);
console.log(`Program ${PROGRAM_ADDRESS}: ${data.program.status}${data.program.status === 'ok' ? ` (loader ${data.program.loader})` : ''}`);
expect(data.program.status === 'ok', 'the program account exists and is executable');
const owner = data.owner!;
console.log(`Owner ${ownerAddress}: ${sol(owner.ownerBalance)}`);
console.log(`Rules PDA ${owner.addresses.rules}: ${owner.rules.status}`);
console.log(`Vault PDA ${owner.addresses.vault}: ${owner.vaultExists ? sol(owner.vaultBalance) : 'no account yet'}`);
console.log(`Rent floor (0 bytes): ${sol(data.rentFloor)} · Rules rent (616 bytes): ${sol(data.rulesRent)}`);
console.log(`Chain clock: ${data.chainTime} (${data.chainTime === null ? '?' : new Date(Number(data.chainTime) * 1000).toISOString()})`);

const noop = createNoopSigner(ownerAddress);
const ctx: OwnerContext = { owner: noop, addresses: owner.addresses };
const planner = (version: 0 | 1) =>
  createClient()
    .use(<T extends object>(c: T) => ({ ...c, payer: noop, identity: noop }))
    .use(rpcTransactionPlanner(version === 1 ? { version: 1 } : { version: 0 }));

async function simulate(label: string, instructions: Instruction[], version: 0 | 1) {
  const message = await planner(version).planTransaction(instructions);
  const { simulation, fee, signatures } = await preflightWithRpc(rpc, message);
  console.log(`\n${label} (v${version}): ${simulation.ok ? 'simulation PASSED' : `simulation REFUSED: ${simulation.error.name}${simulation.error.code !== undefined ? ` (${simulation.error.code})` : ''}: ${simulation.error.message} [${simulation.error.source}]`}`);
  console.log(`  programs: ${programsOf(message).join(', ')}`);
  console.log(`  compute units consumed: ${simulation.unitsConsumed ?? '?'} · fee: ${sol(fee.lamports)} (${fee.source === 'rpc' ? 'priced by the RPC' : `estimate, ${signatures} signature(s)`})`);
  console.log('  logs:');
  for (const line of simulation.logs) console.log(`    ${line}`);
  return simulation;
}

if (owner.rules.status === 'missing') {
  const init = buildInitialize(
    ctx,
    { agent: null, perPaymentCap: 10_000_000n, dailyCap: 30_000_000n, windowSeconds: 86_400n },
    { rulesRent: data.rulesRent, vaultFloor: data.rentFloor, vaultBalance: owner.vaultBalance },
  );
  for (const version of [1, 0] as const) {
    const sim = await simulate('initialize (0.01 / 0.03 SOL per 86,400 s, no agent)', init.instructions, version);
    expect(sim.ok, `initialize v${version} passes simulation against the deployed program`);
  }
  const refused = await simulate('set_paused(true) before the vault exists (expected refusal)', buildSetPaused(ctx, true).instructions, 1);
  expect(!refused.ok && refused.error.name === 'AccountNotInitialized', 'refusal decoded as Anchor AccountNotInitialized');
} else if (owner.rules.status === 'ok') {
  const sim = await simulate('withdraw(0) (expected refusal)', buildWithdraw(ctx, 0n, { balance: owner.vaultBalance, rentFloor: data.rentFloor }).instructions, 1);
  expect(!sim.ok && sim.error.name === 'ZeroAmount', 'withdraw(0) refused with ZeroAmount');
} else {
  expect(false, `Rules account is invalid: ${owner.rules.reason}`);
}
console.log(`\n${failed === 0 ? 'All devnet checks passed.' : `${failed} devnet check(s) failed.`}`);
process.exit(failed === 0 ? 0 : 1);

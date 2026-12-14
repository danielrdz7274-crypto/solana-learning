// npm run agent -- <command>
//
//   setup --owner <address>  create the agent and seller keys (outside the repo), show their addresses
//   status                   read the vault, the rules, and every balance (read-only)
//   sellers                  run the four sellers on 127.0.0.1:4101–4104 until Ctrl+C
//   run <rows>               the scripted agent: rows 1–9 (e.g. "run all", "run 1-6", "run 7c", "run 8 9")
//   report                   the receipts as a Markdown table
//   sweep [--yes]            send the sellers' devnet SOL back to the owner (dry run without --yes)
//
// Devnet only: every command that signs checks the network's genesis hash first.
import { address, isAddress } from '@solana/kit';
import { explorerAddress, RPC_URL } from '../src/chain/config';
import { assertDevnet, rpc, snapshot, transferSol } from './chain';
import { ensureKeys, KEYS_DIR, loadAddresses, loadCheckedSigner, saveAddresses, SELLER_IDS, type KeyName } from './keys';
import { budgetFor, loadReceipts, parseRows, readiness, RECEIPTS_FILE, runRow, type Entry } from './rows';
import { lamportsToSol, SELLERS, startSeller, stopSeller } from './sellers';

const sol = (l: bigint) => `${lamportsToSol(l)} SOL`;
const [command, ...args] = process.argv.slice(2);

async function main(): Promise<void> {
  switch (command) {
    case 'setup': {
      const i = args.indexOf('--owner');
      const owner = i >= 0 ? args[i + 1] : undefined;
      if (!owner || !isAddress(owner)) throw new Error('usage: npm run agent -- setup --owner <your Phantom wallet address>');
      const { created, addresses } = await ensureKeys();
      saveAddresses({ owner: address(owner), agent: addresses.agent, sellers: { a: addresses['seller-a'], b: addresses['seller-b'], c: addresses['seller-c'], d: addresses['seller-d'] } });
      console.log(`Key folder (outside the repo): ${KEYS_DIR}`);
      console.log(created.length ? `New keys created: ${created.join(', ')}.` : 'All keys already existed; none were changed.');
      console.log('\nPublic addresses (safe to share):');
      console.log(`  owner (Phantom)       ${owner}`);
      console.log(`  agent                 ${addresses.agent}`);
      for (const id of SELLER_IDS) console.log(`  seller ${id} ${SELLERS[id].name.padEnd(15)}${addresses[`seller-${id}` as KeyName]}`);
      console.log('\nOn the owner page, sign in Phantom:');
      console.log(`  1. Agent key: ${addresses.agent}`);
      console.log(`  2. Approved sellers: ${addresses['seller-a']}, ${addresses['seller-b']}, ${addresses['seller-c']}  (NOT seller d)`);
      console.log('  3. Spending rules: 0.01 / 0.03 SOL, window 120 seconds');
      console.log('  4. Deposit 0.1 SOL  ·  5. Fund the agent 0.01 SOL');
      console.log('Then: npm run agent -- status');
      return;
    }
    case 'status': {
      await assertDevnet();
      const a = loadAddresses();
      const s = await snapshot(a.owner);
      const r = s.rules;
      console.log(`Devnet (${RPC_URL}), chain clock ${new Date(Number(s.chainTime) * 1000).toISOString()}`);
      console.log(`Owner ${a.owner}`);
      console.log(`Vault ${s.addresses.vault}: ${sol(s.vaultBalance)} (spendable ${sol(s.spendable)})`);
      console.log(`Rules: ${r.paused ? 'PAUSED' : 'active'} · ${sol(r.perPaymentCap)} per payment · ${sol(r.dailyCap)} per ${r.windowSeconds} s window · spent in window ${sol(s.spentInWindow)}`);
      console.log(`Agent on-chain: ${r.agent ?? 'none'}${r.agent === a.agent ? ' (ours)' : ''} · agent balance ${sol(s.agentBalance ?? 0n)}`);
      console.log(`Approved sellers: ${r.sellers.length ? r.sellers.map((x) => `${x}${SELLER_IDS.find((id) => a.sellers[id] === x) ? ` (${SELLERS[SELLER_IDS.find((id) => a.sellers[id] === x)!].name})` : ''}`).join(', ') : 'none'}`);
      const balances = await Promise.all(SELLER_IDS.map(async (id) => (await rpc.getBalance(a.sellers[id], { commitment: 'confirmed' }).send()).value));
      console.log(`Seller balances: ${SELLER_IDS.map((id, i) => `${SELLERS[id].name} ${sol(balances[i])}`).join(' · ')}`);
      const todo = readiness(s, a);
      const need = budgetFor(r);
      console.log(`\nAll nine rows pay out about ${sol(need)} with these caps; the vault can spend ${sol(s.spendable)}.`);
      if (s.spendable < need) todo.push(`Deposit at least ${sol(need - s.spendable)} more into the vault.`);
      console.log(todo.length ? `Before running the rows:\n${todo.map((t) => `  - ${t}`).join('\n')}` : 'Ready to run the rows.');
      return;
    }
    case 'sellers': {
      const a = loadAddresses();
      for (const id of SELLER_IDS) {
        await startSeller(id, a.sellers[id]);
        console.log(`${SELLERS[id].name.padEnd(15)} http://127.0.0.1:${SELLERS[id].port}/listing  pays to ${a.sellers[id]}`);
      }
      console.log('Sellers running. Ctrl+C to stop.');
      await new Promise(() => undefined);
      return;
    }
    case 'run': {
      const rows = parseRows(args);
      if (rows.length === 0) throw new Error('usage: npm run agent -- run <rows>   e.g. run all · run 1-6 · run 7c · run 8 9');
      await assertDevnet();
      const a = loadAddresses();
      const agent = await loadCheckedSigner('agent', a.agent);
      const s = await snapshot(a.owner);
      const todo = readiness(s, a);
      if (todo.length) throw new Error(`Not ready:\n${todo.map((t) => `  - ${t}`).join('\n')}`);
      // The sellers run inside this process unless they are already running (npm run agent -- sellers).
      const started = [];
      for (const id of SELLER_IDS) {
        try {
          started.push(await startSeller(id, a.sellers[id], (line) => console.log(`  ${line}`)));
        } catch (e) {
          if ((e as { code?: string }).code !== 'EADDRINUSE') throw e;
        }
      }
      console.log(`Vault spendable: ${sol(s.spendable)} · agent fee balance: ${sol(s.agentBalance ?? 0n)} · receipts → ${RECEIPTS_FILE}`);
      try {
        for (const row of rows) await runRow({ agent, addrs: a, vault: s.addresses }, row);
      } finally {
        await Promise.all(started.map(stopSeller));
      }
      return;
    }
    case 'report': {
      console.log(markdownReport(loadReceipts()));
      return;
    }
    case 'sweep': {
      await assertDevnet();
      const a = loadAddresses();
      const go = args.includes('--yes');
      const FEE = 5_000n;
      for (const id of SELLER_IDS) {
        const signer = await loadCheckedSigner(`seller-${id}` as KeyName, a.sellers[id]);
        const balance = (await rpc.getBalance(signer.address, { commitment: 'confirmed' }).send()).value;
        if (balance <= FEE) {
          console.log(`${SELLERS[id].name}: ${sol(balance)}, nothing to sweep`);
          continue;
        }
        const amount = balance - FEE;
        if (!go) {
          console.log(`${SELLERS[id].name}: would send ${sol(amount)} to the owner ${a.owner} (fee ${sol(FEE)})`);
          continue;
        }
        const out = await transferSol(signer, a.owner, amount);
        console.log(`${SELLERS[id].name}: ${out.result}${'explorer' in out ? ` ${out.explorer}` : ''}${'reason' in out ? ` (${out.reason})` : ''}`);
      }
      if (!go) console.log('\nDry run: nothing was sent. Add --yes to send.');
      return;
    }
    default:
      console.log('usage: npm run agent -- <setup --owner <address> | status | sellers | run <rows> | report | sweep [--yes]>');
      process.exitCode = 2;
  }
}

function markdownReport(entries: Entry[]): string {
  if (entries.length === 0) return 'No receipts yet.';
  const lines = [
    '| Row | What the agent asked for | Expected | What happened | Matches | Explorer |',
    '|---|---|---|---|---|---|',
  ];
  let run: string | undefined;
  for (const e of entries) {
    if (e.run !== run) {
      run = e.run;
      lines.push(`| **Run started ${run ?? '(before run ids)'}** | | | | | |`);
    }
    const happened = e.result === 'paid' ? `✅ paid ${lamportsToSol(BigInt(e.lamports))} SOL` : e.result === 'refused' ? `❌ refused: \`${e.error}\`` : `⚠️ ${e.result}`;
    const link = e.explorer ? `[${e.signature!.slice(0, 8)}…](${e.explorer})` : '(none)';
    lines.push(`| ${e.step} | ${e.what.replace(/\|/g, '\\|')} | ${e.expected === 'paid' ? 'paid' : `\`${e.expected}\``} | ${happened} | ${e.match ? 'yes' : '**no**'} | ${link} |`);
  }
  const addrs = [...new Set(entries.map((e) => `${e.to}: [${e.toAddress.slice(0, 4)}…${e.toAddress.slice(-4)}](${explorerAddress(e.toAddress)})`))];
  return `${lines.join('\n')}\n\nAddresses: ${addrs.join(' · ')}`;
}

// The process ends on its own once nothing is left open. Not process.exit() right away: on
// Windows (Node 24.12) that aborted this bundle with a libuv assertion. The timer is only a
// fallback in case a websocket stays open; unref() means it never keeps the process alive.
const finish = (code: number) => {
  process.exitCode = code;
  if (command !== 'sellers') setTimeout(() => process.exit(code), 15_000).unref();
};
main()
  .then(() => finish(Number(process.exitCode ?? 0)))
  .catch((e) => {
    console.error(`\n${e instanceof Error ? e.message : String(e)}`);
    finish(1);
  });

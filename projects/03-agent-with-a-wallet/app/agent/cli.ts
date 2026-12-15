// npm run agent -- <command>
//
//   setup --owner <address>  create the agent and seller keys (outside the repo), show their addresses
//   status                   read the vault, the rules, and every balance (read-only)
//   sellers                  run the four sellers on 127.0.0.1:4101–4104 until Ctrl+C
//   run <rows> [--now]       the scripted agent: rows 1–9 (e.g. "run all", "run 1-6", "run 7c", "run 8 9");
//                            --now starts row 7 without waiting for the window to empty (the video)
//   shop [--task rain|storm|cheap|"…"] [--dry-run]
//                            the real AI: Claude Haiku 5.5 shops through the vault (needs app/.env)
//   feed [--all] [--check]   the live feed as the owner page reads it from devnet; --check
//                            compares it with every receipt saved by run and shop
//   report                   the receipts as a Markdown table
//   sweep [--yes]            send the sellers' devnet SOL back to the owner (dry run without --yes)
//
// Devnet only: every command that signs checks the network's genesis hash first.
import type { Server } from 'node:http';
import { address, isAddress, type Address } from '@solana/kit';
import { explorerAddress, explorerTx, RPC_URL } from '../src/chain/config';
import { describeEntry, newFeedCache, readFeed, type FeedEntry } from '../src/chain/feed';
import { PROGRAM_ERRORS } from '../src/chain/errors';
import { short } from '../src/chain/sol';
import { deriveVaultAddresses } from '../src/chain/vault';
import { assertDevnet, rpc, sleep, snapshot, transferSol } from './chain';
import { ensureKeys, KEYS_DIR, loadAddresses, loadCheckedSigner, saveAddresses, SELLER_IDS, type DevnetAddresses, type KeyName } from './keys';
import { budgetFor, loadReceipts, parseRows, readiness, RECEIPTS_FILE, RUN_ID, runRow, type Entry } from './rows';
import { lamportsToSol, SELLERS, startSeller, stopSeller } from './sellers';
import { describeApiError, loadAiRuns, loadApiKey, MAX_MODEL_CALLS, MAX_PAYMENT_REQUESTS, MODEL, resolveTask, shop, TASK_PRESETS, turnPayments } from './shop';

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
      console.log(`  1. Create the vault with agent key ${addresses.agent}`);
      console.log('     and the rules 0.01 SOL per payment, 0.03 SOL per 120-second window (vault exists already? set these)');
      console.log(`  2. Approved sellers: ${addresses['seller-a']}, ${addresses['seller-b']}, ${addresses['seller-c']}  (NOT seller d)`);
      console.log('  3. Deposit 0.11 SOL  ·  4. Fund the agent 0.01 SOL');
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
      const now = args.includes('--now');
      const rows = parseRows(args.filter((x) => x !== '--now'));
      if (rows.length === 0) throw new Error('usage: npm run agent -- run <rows> [--now]   e.g. run all · run 1-6 · run 7c · run 8 9 · run 9 7 --now');
      if (now && rows.some((r) => r === '6' || r === '8')) throw new Error('--now changes row 7 only. Rows 6 and 8 need an empty window by design: run them without --now.');
      await assertDevnet();
      const a = loadAddresses();
      const agent = await loadCheckedSigner('agent', a.agent);
      const s = await snapshot(a.owner);
      const todo = readiness(s, a);
      if (todo.length) throw new Error(`Not ready:\n${todo.map((t) => `  - ${t}`).join('\n')}`);
      const started = await startSellers(a);
      console.log(`Vault spendable: ${sol(s.spendable)} · agent fee balance: ${sol(s.agentBalance ?? 0n)} · receipts → ${RECEIPTS_FILE}`);
      try {
        for (const row of rows) await runRow({ agent, addrs: a, vault: s.addresses, now }, row);
      } finally {
        await Promise.all(started.map(stopSeller));
      }
      return;
    }
    case 'shop': {
      const dryRun = args.includes('--dry-run');
      const t = args.indexOf('--task');
      if (t >= 0 && (!args[t + 1] || args[t + 1].startsWith('--'))) throw new Error(`usage: npm run agent -- shop [--task ${Object.keys(TASK_PRESETS).join('|')}|"what to buy"] [--dry-run]`);
      const task = resolveTask(t >= 0 ? args[t + 1] : undefined);
      loadApiKey();
      await assertDevnet();
      const a = loadAddresses();
      const agent = await loadCheckedSigner('agent', a.agent);
      const s = await snapshot(a.owner);
      const r = s.rules;
      if (r.agent !== a.agent) throw new Error(`The vault's agent key is ${r.agent ?? 'not set'}, not ours (${a.agent}). Set it on the owner page first.`);
      if (!dryRun && (s.agentBalance ?? 0n) < 100_000n) throw new Error(`The agent holds ${sol(s.agentBalance ?? 0n)} for fees: send it 0.01 SOL from the owner page.`);
      console.log(`Vault ${sol(s.spendable)} spendable · ${r.paused ? 'PAUSED: every payment will be refused' : 'active'} · ${sol(r.perPaymentCap)} per payment · ${sol(r.dailyCap)} per ${r.windowSeconds} s (${sol(s.spentInWindow)} spent in the window now)`);
      console.log(`Model ${MODEL}, at most ${MAX_PAYMENT_REQUESTS} payment requests and ${MAX_MODEL_CALLS} model calls. Watch the owner page's live feed: it reads devnet, not this script.`);
      const started = await startSellers(a);
      try {
        await shop({ agent, vault: s.addresses, dryRun }, RUN_ID, task);
      } catch (e) {
        throw new Error(describeApiError(e));
      } finally {
        await Promise.all(started.map(stopSeller));
      }
      return;
    }
    case 'feed': {
      await assertDevnet();
      const a = loadAddresses();
      const addresses = await deriveVaultAddresses(a.owner);
      const cache = newFeedCache();
      let read;
      // Older transactions fill in over several reads. Capped: one that devnet never serves can't hold this forever.
      for (let round = 1; ; round++) {
        read = await readFeed(rpc, addresses, cache, null, { limit: 100, gapMs: 250 });
        if (read.waiting === 0) break;
        if (round >= 30) {
          console.log(`(${read.waiting} transaction${read.waiting === 1 ? '' : 's'} still not served by devnet after ${round} reads: shown without them)`);
          break;
        }
        await sleep(1_000);
      }
      const label = labeller(a, (await snapshot(a.owner)).rules.agent);
      const shown = args.includes('--all') ? read.entries : read.entries.slice(0, 30);
      for (const e of [...shown].reverse()) console.log(feedLine(e, label));
      console.log(`\n${shown.length} of ${read.entries.length} entries (newest last), read from devnet${args.includes('--all') ? '' : '; --all for every one'}.`);
      if (args.includes('--check')) process.exitCode = checkFeed(read.entries, addresses.vault);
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
      console.log('usage: npm run agent -- <setup --owner <address> | status | sellers | run <rows> [--now] | shop [--task rain|storm|cheap|"…"] [--dry-run] | feed [--all] [--check] | report | sweep [--yes]>');
      process.exitCode = 2;
  }
}

/** The sellers run inside this process unless they are already running (npm run agent -- sellers). */
async function startSellers(a: DevnetAddresses): Promise<Server[]> {
  const started: Server[] = [];
  for (const id of SELLER_IDS) {
    try {
      started.push(await startSeller(id, a.sellers[id], (line) => console.log(`  ${line}`)));
    } catch (e) {
      if ((e as { code?: string }).code !== 'EADDRINUSE') throw e;
    }
  }
  return started;
}

/** Names for the addresses this project knows; anything else as a short address. */
function labeller(a: DevnetAddresses, agentNow: Address | null): (x: Address) => string {
  return (x) => {
    if (x === a.owner) return 'Owner';
    if (x === a.agent) return x === agentNow ? 'Agent' : 'Agent (old key)';
    const id = SELLER_IDS.find((s) => a.sellers[s] === x);
    return id ? SELLERS[id].name : short(x);
  };
}

function feedLine(e: FeedEntry, label: (x: Address) => string): string {
  const icon = { paid: 'PAID   ', refused: 'REFUSED', done: 'done   ', failed: 'FAILED ', 'not-run': 'NOT RUN' }[e.status];
  const when = e.blockTime === null ? '?' : new Date(Number(e.blockTime) * 1000).toISOString().replace('T', ' ').slice(0, 19);
  const warn = e.checked === false ? '  [balances don’t match: see Explorer]' : '';
  return `${when}  ${icon}  ${describeEntry(e, label)}${warn}\n${' '.repeat(31)}${explorerTx(e.signature)}`;
}

/**
 * Every payment recorded by `run` (receipts/devnet-run.json) and `shop` (receipts/ai-runs.json)
 * must appear in the feed with the same result, error, amount and seller, and every paid one
 * must pass the balance check. Returns the exit code.
 */
/** Only receipts from this vault: a clone also holds the author's receipts, from another vault. */
function checkFeed(entries: FeedEntry[], vault: string): number {
  type Status = 'paid' | 'refused' | 'failed';
  type Expect = { source: string; signature: string; result: Status; error?: string; lamports: string; to: string };
  // The feed says "refused" only for the vault's own rules (6000–6014); other landed failures are "failed".
  const ruleNames = new Set([...PROGRAM_ERRORS.values()].map((e) => e.name));
  const status = (result: string, error?: string): Status => (result === 'refused' && !(error && ruleNames.has(error)) ? 'failed' : (result as Status));
  const landed = (result: string) => result === 'paid' || result === 'refused' || result === 'failed';
  const expected: Expect[] = [
    ...loadReceipts()
      .filter((e) => e.vault === vault && e.signature && landed(e.result))
      .map((e) => ({ source: `row ${e.step}`, signature: e.signature!, result: status(e.result, e.error), error: e.error, lamports: e.lamports, to: e.toAddress })),
    ...loadAiRuns()
      .filter((r) => r.vault === vault && !r.dryRun)
      .flatMap((r) => r.turns.flatMap((t) => turnPayments(t).filter((p) => p.signature && landed(p.result)).map((p) => ({ run: r.run, p }))))
      .map(({ run, p }) => ({ source: `AI run ${run}`, signature: p.signature!, result: status(p.result, p.error), error: p.error, lamports: p.askedLamports!, to: p.payTo! })),
  ];
  let bad = 0;
  for (const x of expected) {
    const f = entries.find((e) => e.signature === x.signature && e.kind === 'payment');
    const problems: string[] = [];
    if (!f) problems.push('not in the feed (older than the last 100 transactions?)');
    else {
      if (f.status !== x.result) problems.push(`feed says ${f.status}, receipt says ${x.result}`);
      if (x.result !== 'paid' && f.errorName !== x.error) problems.push(`feed error ${f.errorName}, receipt ${x.error}`);
      if (x.result === 'paid' && f.checked !== true) problems.push('balance check failed');
      if (f.amount?.toString() !== x.lamports) problems.push(`amount ${f.amount} vs ${x.lamports}`);
      if (f.seller !== x.to) problems.push(`seller ${f.seller} vs ${x.to}`);
    }
    if (problems.length) {
      bad += 1;
      console.log(`  MISMATCH ${x.source} ${x.signature.slice(0, 8)}…: ${problems.join('; ')}`);
    }
  }
  console.log(`\nFeed check: ${expected.length - bad} of ${expected.length} saved payments match the feed exactly${bad ? `, ${bad} don't` : ''}.`);
  // The other direction: payment requests devnet has and no receipt mentions (an agent that didn't record one).
  const known = new Set(expected.map((x) => x.signature));
  const unrecorded = entries.filter((e) => e.kind === 'payment' && !known.has(e.signature));
  if (unrecorded.length === 0) console.log('Every payment request in the feed is in a saved receipt.');
  else {
    console.log(`In the feed but in no saved receipt (${unrecorded.length}):`);
    for (const e of unrecorded) console.log(`  ${e.status.toUpperCase()} ${e.amount === undefined ? '' : `${lamportsToSol(e.amount)} SOL `}${e.signature.slice(0, 8)}… ${explorerTx(e.signature)}`);
  }
  return bad ? 1 : 0;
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

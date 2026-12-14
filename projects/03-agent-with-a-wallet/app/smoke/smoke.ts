// npm run smoke: a headless check of the code the owner page uses. No wallet, no devnet.
//
//   --unit  structural checks that need nothing but Node: SOL parsing, the window math,
//           PDAs, instruction bytes and account metas against the IDL, error decoding,
//           the Rules decoder on synthetic bytes.
//   --e2e   the real program (.local/agent_wallet.so) in LiteSVM, an in-memory Solana.
//           Throwaway keys, LiteSVM-local airdrops (never the devnet faucet). Every owner
//           action goes through the page's own builders (src/chain/actions.ts), the same
//           Kit planner, the page's own gate (src/chain/flow.ts: reviewTransaction →
//           preflightWithRpc → signReviewed) and the page's own read path
//           (src/chain/read.ts: loadVaultData), both talking to LiteSVM through a small
//           RPC shim instead of devnet.
//
// Built by Vite into .local/smoke-build/ (so the extensionless imports of the generated
// client resolve), then run by scripts/smoke-run.mjs.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import {
  createClient,
  createFailedToSendTransactionError,
  failedSingleTransactionPlanResult,
  generateKeyPairSigner,
  getAddressEncoder,
  getBase58Decoder,
  getBase64Decoder,
  getBase64Encoder,
  getProgramDerivedAddress,
  getTransactionDecoder,
  getUtf8Encoder,
  isSignerRole,
  isWritableRole,
  lamports,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  SolanaError,
  SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM,
  SOLANA_ERROR__RPC_SUBSCRIPTIONS__CHANNEL_CONNECTION_CLOSED,
  type Address,
  type Blockhash,
  type Instruction,
  type MaybeEncodedAccount,
  type Signature,
  type TransactionSigner,
} from '@solana/kit';
import { rpcTransactionPlanner } from '@solana/kit-plugin-rpc';
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';
import { SYSVAR_CLOCK_ADDRESS } from '@solana/sysvars';
import idl from '../idl/agent_wallet.json';
import {
  accountNames,
  buildClose,
  buildDeposit,
  buildFundAgent,
  buildInitialize,
  buildSetAgent,
  buildSetPaused,
  buildSetRules,
  buildSetSellers,
  buildWithdraw,
  describeInstructions,
  type OwnerContext,
} from '../src/chain/actions';
import { MAX_PAYMENTS_PER_WINDOW, PROGRAM_ADDRESS, RULES_ACCOUNT_SIZE } from '../src/chain/config';
import { checkSignature, type StatusRpc } from '../src/chain/confirm';
import {
  ANCHOR_ERRORS,
  decodeTransactionError,
  explainSendError,
  findAnchorErrorInLogs,
  PROGRAM_ERRORS,
  refusalHeadline,
  sentTransaction,
  type DecodedError,
} from '../src/chain/errors';
import { ownerContextFor, reviewTransaction, signReviewed, stageFor, type Reviewed } from '../src/chain/flow';
import { loadVaultData, type ReadRpc } from '../src/chain/read';
import { formatLamports, formatSol, OFF_CURVE_AGENT, parseAddress, parseAgentKey, parseSol, parseWindowSeconds } from '../src/chain/sol';
import { preflightWithRpc, programsOf, withSimulationLimits, type PreflightRpc } from '../src/chain/tx';
import {
  checkProgramAccount,
  deriveVaultAddresses,
  readClockTimestamp,
  readRulesAccount,
  spendable,
  summarizeWindow,
  type RulesView,
} from '../src/chain/vault';
import * as generated from '../src/generated';
import { decodeFeedTransaction, describeEntry, newestFirst, newFeedCache, readFeed, type FeedRpc, type FeedTxResponse } from '../src/chain/feed';
import type { VaultData } from '../src/chain/read';
import { renderConfirm, renderConfirmState, renderOwnerView, textOf } from './render';

// ---------------- tiny harness ----------------

let passed = 0;
const failures: string[] = [];
const show = (v: unknown) =>
  typeof v === 'bigint' ? `${v}n` : JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? `${x}n` : x));

function check(condition: boolean, name: string, detail = ''): void {
  if (condition) {
    passed += 1;
    console.log(`  ok    ${name}`);
  } else {
    failures.push(`${name}${detail ? ` (${detail})` : ''}`);
    console.log(`  FAIL  ${name}${detail ? ` (${detail})` : ''}`);
  }
}
function eq<T>(actual: T, expected: T, name: string): void {
  check(actual === expected, name, `expected ${show(expected)}, got ${show(actual)}`);
}
function section(title: string) {
  console.log(`\n${title}`);
}

const SOL = 1_000_000_000n;
const hex = (bytes: ArrayLike<number>) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

// The same Kit planner the page's senders use, with a throwaway key as payer + identity.
const planner = (signer: TransactionSigner, version: 0 | 1) =>
  createClient()
    .use(<T extends object>(c: T) => ({ ...c, payer: signer, identity: signer }))
    .use(rpcTransactionPlanner(version === 1 ? { version: 1 } : { version: 0 }));

// An RPC whose `.send()` returns fixed answers: enough for the page's preflight.
const answer = <T,>(value: T) => ({ send: async () => value });
const stubPreflightRpc = (err: unknown) =>
  ({
    getLatestBlockhash: () => answer({ value: { blockhash: '11111111111111111111111111111111' as Blockhash, lastValidBlockHeight: 100n } }),
    simulateTransaction: () => answer({ value: { err, logs: ['Program log: stub'], unitsConsumed: 1_000n } }),
    getFeeForMessage: () => answer({ value: 5_000n }),
  }) as unknown as PreflightRpc;
const stubStatusRpc = (height: bigint, status: unknown) =>
  ({
    getBlockHeight: () => answer(height),
    getSignatureStatuses: () => answer({ value: [status] }),
  }) as unknown as StatusRpc;
const rejects = (p: Promise<unknown>) => p.then(() => false, () => true);

// ---------------- the live feed's decoder (src/chain/feed.ts), synthetic transactions ----------------

async function feedChecks() {
  section('Live feed: what a transaction says, from its own instruction bytes and balances (no event logs)');
  const owner = (await generateKeyPairSigner()).address;
  const other = (await generateKeyPairSigner()).address;
  const agentAddr = (await generateKeyPairSigner()).address;
  const seller = (await generateKeyPairSigner()).address;
  const fakeProgram = (await generateKeyPairSigner()).address;
  const addrs = await deriveVaultAddresses(owner);
  const otherAddrs = await deriveVaultAddresses(other);
  const b58 = (bytes: ArrayLike<number>) => getBase58Decoder().decode(Uint8Array.from(bytes));
  const payData = (amount: bigint) => b58(generated.getPayInstructionDataEncoder().encode({ amount }));
  const sig = (n: number) => getBase58Decoder().decode(new Uint8Array(64).fill(n)) as Signature;
  // Account order: agent, rules, vault, seller, system, program, (fake program)
  const keys = (rules: Address, vault: Address) => [agentAddr, rules, vault, seller, SYSTEM_PROGRAM_ADDRESS, PROGRAM_ADDRESS, fakeProgram] as Address[];
  const payIx = (amount: bigint) => ({ programIdIndex: 5, accounts: [0, 1, 2, 3, 4], data: payData(amount) });
  const tx = (o: { keys?: Address[]; signers?: number; instructions: FeedTxResponse['transaction']['message']['instructions']; err?: unknown; deltas?: bigint[]; logs?: string[]; loaded?: { writable: Address[]; readonly: Address[] } }): FeedTxResponse => {
    const k = o.keys ?? keys(addrs.rules, addrs.vault);
    const total = k.length + (o.loaded ? o.loaded.writable.length + o.loaded.readonly.length : 0);
    const pre = Array.from({ length: total }, () => 10n * SOL);
    const deltas = o.deltas ?? [];
    return {
      slot: 100n,
      blockTime: 1_800_000_000n,
      meta: { err: o.err ?? null, fee: 5_000n, logMessages: o.logs ?? [], preBalances: pre, postBalances: pre.map((p, i) => p + (deltas[i] ?? 0n)), loadedAddresses: o.loaded ?? null },
      transaction: { message: { header: { numRequiredSignatures: o.signers ?? 1 }, accountKeys: k, instructions: o.instructions } },
    };
  };
  const label = (x: Address) => (x === agentAddr ? 'Agent' : x === seller ? 'Seller' : x === owner ? 'Owner' : 'someone');
  const A = 1_000_000n;

  // 1. Paid: vault −A, seller +A (the agent pays the fee).
  let e = decodeFeedTransaction(sig(1), tx({ instructions: [payIx(A)], deltas: [-5_000n, 0n, -A, A] }), addrs);
  check(e.length === 1 && e[0].kind === 'payment' && e[0].status === 'paid' && e[0].amount === A && e[0].seller === seller && e[0].signer === agentAddr && e[0].checked === true, 'paid: decoded from the instruction, balances agree');
  eq(describeEntry(e[0], label), 'Agent paid 0.001 SOL to Seller', 'paid: the sentence');

  // 2. Success, but the balances don't show the payment: flagged, never silently "paid and checked".
  e = decodeFeedTransaction(sig(2), tx({ instructions: [payIx(A)], deltas: [-5_000n, 0n, -A / 2n, A / 2n] }), addrs);
  check(e[0].status === 'paid' && e[0].checked === false, 'paid but the balances disagree: checked = false (the page warns)');

  // 3. Refused by the program: the error of THAT instruction, in plain English.
  e = decodeFeedTransaction(sig(3), tx({ instructions: [payIx(12n * A)], err: { InstructionError: [0, { Custom: 6003 }] }, deltas: [-5_000n] }), addrs);
  check(e[0].status === 'refused' && e[0].errorName === 'OverPerPaymentCap' && e[0].amount === 12n * A, 'refused: OverPerPaymentCap from the instruction error');
  eq(describeEntry(e[0], label), 'Agent asked to pay 0.012 SOL to Seller: refused, it’s more than the agent may pay at once', 'refused: the sentence');
  e = decodeFeedTransaction(sig(4), tx({ instructions: [payIx(A)], err: { InstructionError: [0, { Custom: 6005 }] } }), addrs);
  check(e[0].status === 'refused' && e[0].reason === 'this seller isn’t on the owner’s approved list', 'refused: SellerNotApproved in plain English');

  // 4. Fake PaymentMade log lines from another program, no agent_wallet instruction: not a payment.
  const fakeIx = { programIdIndex: 6, accounts: [2, 3], data: b58([1, 2, 3]) };
  e = decodeFeedTransaction(sig(5), tx({ instructions: [fakeIx], logs: [`Program ${fakeProgram} invoke [1]`, 'Program data: ZmFrZSBQYXltZW50TWFkZQ==', `Program ${fakeProgram} success`] }), addrs);
  check(e.length === 1 && e[0].kind === 'other' && e[0].status === 'done', 'imitated event lines from another program: shown as "not decoded", never as a payment');

  // 5. Another owner's vault: the instruction's Rules account isn't ours, so it isn't ours to show.
  e = decodeFeedTransaction(sig(6), tx({ keys: keys(otherAddrs.rules, otherAddrs.vault), instructions: [payIx(A)], deltas: [-5_000n, 0n, -A, A] }), addrs);
  check(e.every((x) => x.kind !== 'payment'), 'a payment from another owner’s vault is not shown as this vault’s');

  // 6. Two instructions, the second fails: the first one did not happen either.
  const pauseIx = { programIdIndex: 5, accounts: [0, 1], data: b58(generated.getSetPausedInstructionDataEncoder().encode({ paused: true })) };
  e = decodeFeedTransaction(sig(7), tx({ instructions: [payIx(A), pauseIx], err: { InstructionError: [1, { Custom: 2001 }] } }), addrs);
  check(e.length === 2 && e.find((x) => x.kind === 'payment')?.status === 'not-run' && e.find((x) => x.kind === 'owner')?.status === 'failed', 'atomic: when step 2 fails, step 1 is "not done", step 2 "failed"');

  // 7. Owner actions in words, and a deposit (no agent_wallet instruction, the vault went up).
  e = decodeFeedTransaction(sig(8), tx({ keys: [owner, addrs.rules, addrs.vault, seller, SYSTEM_PROGRAM_ADDRESS, PROGRAM_ADDRESS], instructions: [{ ...pauseIx, accounts: [0, 1] }] }), addrs);
  eq(describeEntry(e[0], label), 'Owner paused payments', 'owner action: "Owner paused payments"');
  const transferIx = { programIdIndex: 4, accounts: [0, 2], data: b58([2, 0, 0, 0]) };
  e = decodeFeedTransaction(sig(9), tx({ keys: [owner, addrs.rules, addrs.vault, seller, SYSTEM_PROGRAM_ADDRESS, PROGRAM_ADDRESS], instructions: [transferIx], deltas: [-(5n * A) - 5_000n, 0n, 5n * A] }), addrs);
  check(e.length === 1 && e[0].kind === 'deposit' && e[0].amount === 5n * A, 'deposit: a plain transfer that raised the vault balance');

  // 8. Lookup-table accounts (v0): the seller's balance is found after the static keys.
  const staticKeys = [agentAddr, addrs.rules, addrs.vault, SYSTEM_PROGRAM_ADDRESS, PROGRAM_ADDRESS] as Address[];
  e = decodeFeedTransaction(
    sig(10),
    tx({ keys: staticKeys, loaded: { writable: [seller], readonly: [] }, instructions: [{ programIdIndex: 4, accounts: [0, 1, 2, 5, 3], data: payData(A) }], deltas: [-5_000n, 0n, -A, 0n, 0n, A] }),
    addrs,
  );
  check(e[0].status === 'paid' && e[0].seller === seller && e[0].checked === true, 'v0 lookup-table seller: decoded and balance-checked');

  // 9. (review F1) An instruction can NAME the agent or the owner without their signature.
  // The line then names whoever paid the fee, and says the named key didn't sign.
  const stranger = (await generateKeyPairSigner()).address;
  const strangerKeys = [stranger, addrs.rules, addrs.vault, seller, SYSTEM_PROGRAM_ADDRESS, PROGRAM_ADDRESS, fakeProgram, agentAddr] as Address[];
  e = decodeFeedTransaction(sig(11), tx({ keys: strangerKeys, instructions: [{ programIdIndex: 5, accounts: [7, 1, 2, 3, 4], data: payData(100n * SOL) }], err: { InstructionError: [0, { Custom: 3010 }] } }), addrs);
  check(e[0].signer === stranger && e[0].unsignedName === agentAddr && e[0].status === 'failed', 'unsigned "agent" pay: named after the fee payer, not the agent, and "failed", not "refused"');
  eq(describeEntry(e[0], label), 'someone (naming Agent, who didn’t sign) tried to pay 100 SOL to Seller: failed, The given account did not sign (AccountNotSigner)', 'unsigned "agent" pay: the sentence');
  const ownerKeysUnsigned = [stranger, addrs.rules, addrs.vault, seller, SYSTEM_PROGRAM_ADDRESS, PROGRAM_ADDRESS, owner] as Address[];
  e = decodeFeedTransaction(sig(12), tx({ keys: ownerKeysUnsigned, instructions: [{ programIdIndex: 5, accounts: [6, 1], data: pauseIx.data }], err: { InstructionError: [0, { Custom: 3010 }] } }), addrs);
  check(e[0].signer === stranger && e[0].unsignedName === owner && !describeEntry(e[0], label).startsWith('Owner'), 'unsigned "owner" action: never shown as the owner’s');
  e = decodeFeedTransaction(sig(14), tx({ keys: [stranger, agentAddr, addrs.rules, addrs.vault, seller, SYSTEM_PROGRAM_ADDRESS, PROGRAM_ADDRESS], signers: 2, instructions: [{ programIdIndex: 6, accounts: [1, 2, 3, 4, 5], data: payData(A) }], deltas: [-5_000n, 0n, 0n, -A, A] }), addrs);
  check(e[0].signer === agentAddr && e[0].unsignedName === undefined && e[0].status === 'paid', 'a second signer (not the fee payer) that signed: named as itself');

  // 10. (review F2) Error names never come from log lines: any program (even Memo) can print one.
  const memoKeys = [stranger, addrs.rules, addrs.vault, seller, SYSTEM_PROGRAM_ADDRESS, PROGRAM_ADDRESS, fakeProgram, agentAddr] as Address[];
  const memoIx = { programIdIndex: 6, accounts: [], data: b58([1]) };
  const fakeLine = (code: string, n: number, msg: string) => `Program log: Memo (len 99): "AnchorError x. Error Code: ${code}. Error Number: ${n}. Error Message: ${msg}."`;
  e = decodeFeedTransaction(sig(15), tx({ keys: memoKeys, instructions: [memoIx, { programIdIndex: 5, accounts: [7, 1, 2, 3, 4], data: payData(100n * SOL) }], err: { InstructionError: [1, { Custom: 3010 }] }, logs: [fakeLine('Paused', 3010, 'the owner has paused payments')] }), addrs);
  const pay15 = e.find((x) => x.kind === 'payment');
  check(pay15?.errorName === 'AccountNotSigner' && !/paused/i.test(pay15.reason ?? ''), 'a fake AnchorError memo line can’t rename the error ("Paused")');
  e = decodeFeedTransaction(sig(16), tx({ keys: memoKeys, instructions: [memoIx, { programIdIndex: 5, accounts: [7, 1, 2, 3, 4], data: payData(A) }], err: { InstructionError: [1, { Custom: 4242 }] }, logs: [fakeLine('Moved', 4242, 'move your funds at evil.example')] }), addrs);
  check(!/evil\.example/.test(describeEntry(e.find((x) => x.kind === 'payment')!, label)), 'a fake memo line can’t put its own words in the feed');

  // 11. (review F3) A failed transaction that only touched the vault's accounts: a reason, never "undefined".
  e = decodeFeedTransaction(sig(17), tx({ instructions: [fakeIx], err: { InstructionError: [0, { Custom: 1 }] } }), addrs);
  check(e[0].status === 'failed' && !!e[0].reason && !describeEntry(e[0], label).includes('undefined'), 'failed, not decoded: has a reason');
  check(describeEntry(e[0], label).includes('this vault’s accounts'), 'not decoded: "touched this vault’s accounts" (Rules or the vault)');

  // 12. (review F4) "Refused" only when the vault's rules said no.
  e = decodeFeedTransaction(sig(18), tx({ instructions: [payIx(A)], err: { InstructionError: [0, 'ComputationalBudgetExceeded'] } }), addrs);
  check(e[0].status === 'failed' && e[0].errorName === 'ComputationalBudgetExceeded', 'out of compute: "failed", not "refused"');
  e = decodeFeedTransaction(sig(19), tx({ instructions: [payIx(A)], err: { InstructionError: [0, { Custom: 2006 }] } }), addrs);
  check(e[0].status === 'failed' && e[0].errorName === 'ConstraintSeeds', 'an Anchor account check: "failed", not "refused"');

  // 13. (review N2) Order inside one transaction is by position as a number (10 after 9, not after 1).
  const ownerKeys = [owner, addrs.rules, addrs.vault, seller, SYSTEM_PROGRAM_ADDRESS, PROGRAM_ADDRESS] as Address[];
  e = decodeFeedTransaction(sig(20), tx({ keys: ownerKeys, instructions: Array.from({ length: 11 }, () => ({ ...pauseIx, accounts: [0, 1] })) }), addrs);
  eq(e.sort(newestFirst).map((x) => x.order).join(','), '10,9,8,7,6,5,4,3,2,1,0', 'eleven steps in one transaction: newest (highest position) first, as numbers');

  // 14. (review F5, F6) Reading devnet: gaps, an unreadable transaction, rate limits.
  const listed = (n: number, slot: bigint) => ({ signature: sig(n), slot, blockTime: 1_800_000_000n, err: null, memo: null, confirmationStatus: 'confirmed' });
  const stubFeedRpc = (lists: { rules: ReturnType<typeof listed>[]; vault: ReturnType<typeof listed>[] }, read: (s: Signature) => FeedTxResponse | null) =>
    ({
      getSignaturesForAddress: (a: Address) => answer(a === addrs.rules ? lists.rules : lists.vault),
      getTransaction: (s: Signature) => ({ send: async () => read(s) }),
    }) as unknown as FeedRpc;
  const okTx = tx({ instructions: [fakeIx] });
  // Rules' list is full (limit 2) and reaches back to slot 40; the vault's goes back to slot 10.
  let r = await readFeed(stubFeedRpc({ rules: [listed(30, 50n), listed(31, 40n)], vault: [listed(32, 45n), listed(33, 10n)] }, () => okTx), addrs, newFeedCache(), null, { limit: 2 });
  check(r.entries.length === 3 && !r.entries.some((x) => x.signature === sig(33)), 'a full list: older entries from the other list are left out (no gaps in view)');
  const cache = newFeedCache();
  const oneBad = (s: Signature) => {
    if (s === sig(34)) throw new Error('Transaction version (2) is not supported');
    return okTx;
  };
  const lists2 = { rules: [listed(34, 60n), listed(35, 59n)], vault: [] };
  for (let i = 0; i < 3; i++) r = await readFeed(stubFeedRpc(lists2, oneBad), addrs, cache, null, { limit: 10 });
  check(r.waiting === 0 && r.entries.some((x) => x.kind === 'unreadable' && x.signature === sig(34)), 'one transaction devnet won’t serve: after 3 tries an "unreadable" line, the feed goes on');
  const limited = stubFeedRpc({ rules: [listed(36, 70n)], vault: [] }, () => {
    throw new Error('HTTP error (429): Too Many Requests');
  });
  check(await rejects(readFeed(limited, addrs, newFeedCache(), null)), 'rate limited: the read fails (tried again next poll), never cached as unreadable');
}

// ---------------- unit / structural ----------------

async function unitChecks() {
  section('SOL input: decimal strings to exact lamports, no floats');
  const good: [string, bigint][] = [
    ['1', SOL],
    ['0.01', 10_000_000n],
    ['1.5', 1_500_000_000n],
    ['.5', 500_000_000n],
    ['1.', SOL],
    [' 2 ', 2n * SOL],
    ['0.000000001', 1n],
    ['0', 0n],
    ['18446744073.709551615', 18_446_744_073_709_551_615n],
  ];
  for (const [text, want] of good) {
    const r = parseSol(text);
    check(r.ok && r.value === want, `parseSol(${JSON.stringify(text)}) = ${want}`, show(r));
  }
  const bad = ['', '   ', '-1', '-0.5', '1.0000000001', '1e3', '1,5', 'abc', '.', '+1', '0x10', '1.2.3', '18446744073.709551616', 'Infinity', 'NaN', '１'];
  for (const text of bad) check(!parseSol(text).ok, `parseSol(${JSON.stringify(text)}) is rejected`);
  eq(formatSol(1_500_000_000n), '1.5', 'formatSol(1.5 SOL)');
  eq(formatSol(1n), '0.000000001', 'formatSol(1 lamport)');
  eq(formatSol(1_234n * SOL), '1,234', 'formatSol groups thousands');
  eq(formatLamports(10_000_000n), '10,000,000', 'formatLamports');
  for (const v of [0n, 1n, 999_999_999n, SOL, 123_456_789_012n]) {
    const r = parseSol(formatSol(v).replace(/,/g, ''));
    check(r.ok && r.value === v, `parseSol(formatSol(${v})) round-trips`);
  }
  check(
    parseWindowSeconds('86400').ok && !parseWindowSeconds('1.5').ok && !parseWindowSeconds('-60').ok,
    'window seconds: whole numbers only',
  );
  check(!parseAddress('not-an-address').ok && parseAddress(SYSTEM_PROGRAM_ADDRESS).ok, 'address validation');

  section('Spent in window: the program’s exact rule, synthetic records');
  const now = 1_000_000n;
  const log = [
    { slot: 0, timestamp: now - 120n, amount: 7n }, // age == window: expired
    { slot: 1, timestamp: now - 119n, amount: 5n }, // age window - 1: counts
    { slot: 2, timestamp: now, amount: 3n }, // age 0: counts
    { slot: 3, timestamp: now + 50n, amount: 11n }, // in the future: counts
    { slot: 4, timestamp: now - 10n, amount: 0n }, // amount 0: empty slot, never counts
    { slot: 5, timestamp: 0n, amount: 0n },
  ];
  const w = summarizeWindow(log, 120n, now);
  eq(w.spent, 19n, 'spent = 5 + 3 + 11 (expired and empty slots skipped)');
  eq(w.entries.length, 3, 'three records count');
  eq(w.usedSlots, 3, 'slots in use = the three that count (the expired one is free for pay)');
  eq(w.staleSlots, 1, 'one expired slot, freed at the next payment');
  check(w.entries.some((e) => e.future && e.amount === 11n), 'the future record is flagged and still counts');
  eq(w.entries.find((e) => e.slot === 1)?.expiresInSeconds, 1n, 'window-1 record stops counting in 1 s');
  eq(spendable(1_000n, 890n), 110n, 'spendable = balance − rent floor');
  eq(spendable(800n, 890n), 0n, 'spendable never negative');

  section('PDAs: exactly ["rules", owner] and ["vault", owner] (DESIGN.md)');
  const owner = await generateKeyPairSigner();
  const addrs = await deriveVaultAddresses(owner.address);
  const manual = async (seed: string) =>
    (
      await getProgramDerivedAddress({
        programAddress: PROGRAM_ADDRESS,
        seeds: [getUtf8Encoder().encode(seed), getAddressEncoder().encode(owner.address)],
      })
    )[0];
  eq(addrs.rules, await manual('rules'), 'Rules PDA matches a hand derivation');
  eq(addrs.vault, await manual('vault'), 'vault PDA matches a hand derivation');
  check(addrs.rules !== addrs.vault, 'Rules and vault differ');

  section('Instructions: program, discriminator, accounts and roles against the IDL');
  const ctx: OwnerContext = { owner, addresses: addrs };
  const agent = (await generateKeyPairSigner()).address;
  const seller = (await generateKeyPairSigner()).address;
  const rulesStub: RulesView = {
    owner: owner.address,
    agent,
    paused: false,
    perPaymentCap: 1n,
    dailyCap: 2n,
    windowSeconds: 60n,
    sellers: [],
    payments: [],
  };
  const expectIx = (label: string, ix: Instruction, idlName: string, accounts: Address[]) => {
    const spec = idl.instructions.find((i) => i.name === idlName)!;
    eq(ix.programAddress, PROGRAM_ADDRESS, `${label}: calls agent_wallet`);
    eq(hex(ix.data!.slice(0, 8)), hex(spec.discriminator), `${label}: discriminator`);
    const metas = ix.accounts ?? [];
    eq(metas.length, spec.accounts.length, `${label}: account count`);
    spec.accounts.forEach((a, i) => {
      const meta = metas[i];
      const wantSigner = 'signer' in a && a.signer === true;
      const wantWritable = 'writable' in a && a.writable === true;
      check(
        meta?.address === accounts[i] && isSignerRole(meta.role) === wantSigner && isWritableRole(meta.role) === wantWritable,
        `${label}: account ${i} ${a.name} (${wantSigner ? 'signer, ' : ''}${wantWritable ? 'writable' : 'read-only'})`,
        show(meta),
      );
    });
  };
  const ownerRulesVaultSys = [owner.address, addrs.rules, addrs.vault, SYSTEM_PROGRAM_ADDRESS];
  const noCosts = { rulesRent: 0n, vaultFloor: 0n, vaultBalance: 0n };
  const init = buildInitialize(ctx, { agent, perPaymentCap: 10n, dailyCap: 30n, windowSeconds: 120n }, noCosts);
  expectIx('initialize', init.instructions[0], 'initialize', ownerRulesVaultSys);
  const initArgs = generated.getInitializeInstructionDataDecoder().decode(init.instructions[0].data!);
  check(
    initArgs.perPaymentCap === 10n &&
      initArgs.dailyCap === 30n &&
      initArgs.windowSeconds === 120n &&
      initArgs.agent.__option === 'Some' &&
      initArgs.agent.value === agent,
    'initialize: args encode as given',
  );
  const initNone = buildInitialize(ctx, { agent: null, perPaymentCap: 1n, dailyCap: 1n, windowSeconds: 60n }, noCosts);
  eq(
    generated.getInitializeInstructionDataDecoder().decode(initNone.instructions[0].data!).agent.__option,
    'None',
    'initialize: no agent encodes as None',
  );
  const ownerRules = [owner.address, addrs.rules];
  const setRules = buildSetRules(ctx, { perPaymentCap: 1n, dailyCap: 2n, windowSeconds: 60n }, rulesStub);
  expectIx('set_rules', setRules.instructions[0], 'set_rules', ownerRules);
  expectIx('set_sellers', buildSetSellers(ctx, [seller], rulesStub).instructions[0], 'set_sellers', ownerRules);
  expectIx('set_agent', buildSetAgent(ctx, agent, rulesStub).instructions[0], 'set_agent', ownerRules);
  expectIx('set_paused', buildSetPaused(ctx, true).instructions[0], 'set_paused', ownerRules);
  const wd = buildWithdraw(ctx, 123n, { balance: 0n, rentFloor: 0n });
  expectIx('withdraw', wd.instructions[0], 'withdraw', ownerRulesVaultSys);
  eq(generated.getWithdrawInstructionDataDecoder().decode(wd.instructions[0].data!).amount, 123n, 'withdraw: amount encodes as given');
  expectIx('close', buildClose(ctx, { vault: 0n, rules: 0n }).instructions[0], 'close', ownerRulesVaultSys);

  const transfers = [
    ['deposit', buildDeposit(ctx, 5n), addrs.vault],
    ['fund agent', buildFundAgent(ctx, agent, 5n), agent],
  ] as const;
  for (const [label, plan, dest] of transfers) {
    const ix = plan.instructions[0];
    eq(ix.programAddress, SYSTEM_PROGRAM_ADDRESS, `${label}: System Program transfer`);
    eq(hex(ix.data!), '02000000' + '0500000000000000', `${label}: data = Transfer(5 lamports)`);
    const m = ix.accounts ?? [];
    check(
      m.length === 2 &&
        m[0].address === owner.address &&
        isSignerRole(m[0].role) &&
        isWritableRole(m[0].role) &&
        m[1].address === dest &&
        !isSignerRole(m[1].role) &&
        isWritableRole(m[1].role),
      `${label}: owner (signer, writable) → ${label === 'deposit' ? 'vault' : 'agent'} (writable)`,
    );
  }
  const views = describeInstructions(init.instructions, accountNames(ctx, agent));
  eq(
    views[0].accounts.map((a) => a.name).join(' | '),
    'You (owner, Phantom) | Rules account (PDA) | Vault (PDA) | System Program',
    'confirmation panel names the accounts',
  );

  section('Local warnings mirror the program’s rules');
  const zeroCap = buildSetRules(ctx, { perPaymentCap: 0n, dailyCap: 1n, windowSeconds: 60n }, rulesStub);
  check(zeroCap.warnings.some((x) => x.includes('InvalidCaps')), 'zero cap → InvalidCaps warning');
  check(buildSetSellers(ctx, [seller, seller], rulesStub).warnings.some((x) => x.includes('DuplicateSeller')), 'duplicate seller warning');
  check(buildSetSellers(ctx, [addrs.vault], rulesStub).warnings.some((x) => x.includes('SellerNotAllowed')), 'vault as seller warning');
  check(buildWithdraw(ctx, 0n, { balance: 0n, rentFloor: 0n }).warnings.some((x) => x.includes('ZeroAmount')), 'withdraw 0 warning');
  check(buildSetAgent(ctx, agent, rulesStub).what[0].startsWith('No change'), 'setting the same agent says "No change" (not "the current agent is refused")');
  check(!buildSetAgent(ctx, seller, rulesStub).what.join(' ').includes('No change'), 'a new agent key is described as a change');

  section('Agent keys must be able to sign (off-curve addresses are refused)');
  const offCurve = parseAgentKey(addrs.vault);
  check(!offCurve.ok && offCurve.error === OFF_CURVE_AGENT, 'a PDA as the agent key → "can’t sign"', show(offCurve));
  check(parseAgentKey(agent).ok, 'a real key as the agent key → accepted');
  check(!parseAgentKey('nope').ok, 'an invalid address as the agent key → refused');

  section('Errors: IDL table, generated constants, decoding');
  eq(PROGRAM_ERRORS.size, 15, 'IDL lists 15 program errors');
  const named: [string, number][] = [
    ['NotTheAgent', generated.AGENT_WALLET_ERROR__NOT_THE_AGENT],
    ['ZeroAmount', generated.AGENT_WALLET_ERROR__ZERO_AMOUNT],
    ['DailyCapReached', generated.AGENT_WALLET_ERROR__DAILY_CAP_REACHED],
    ['InsufficientVaultFunds', generated.AGENT_WALLET_ERROR__INSUFFICIENT_VAULT_FUNDS],
    ['AgentNotAllowed', generated.AGENT_WALLET_ERROR__AGENT_NOT_ALLOWED],
  ];
  for (const [name, code] of named) eq(PROGRAM_ERRORS.get(code)?.name, name, `code ${code} is ${name}`);
  const d1 = decodeTransactionError({ InstructionError: [0, { Custom: 6002 }] }, [PROGRAM_ADDRESS], []);
  check(
    d1.name === 'ZeroAmount' && d1.source === 'agent_wallet program' && d1.message === 'The amount must be greater than zero',
    'Custom 6002 → ZeroAmount + IDL message',
  );
  const cb = 'ComputeBudget111111111111111111111111111111' as Address;
  eq(
    decodeTransactionError({ InstructionError: [1, { Custom: 6004 }] }, [cb, PROGRAM_ADDRESS], []).name,
    'DailyCapReached',
    'the index picks the right program (v0 compute-budget instruction first)',
  );
  eq(
    decodeTransactionError({ InstructionError: [0, { Custom: 1 }] }, [SYSTEM_PROGRAM_ADDRESS], []).name,
    'ResultWithNegativeLamports',
    'System Program error 1',
  );
  const anchorLog =
    'Program log: AnchorError caused by account: rules. Error Code: ConstraintSeeds. Error Number: 2006. Error Message: A seeds constraint was violated.';
  const d2 = decodeTransactionError({ InstructionError: [0, { Custom: 2006 }] }, [PROGRAM_ADDRESS], [anchorLog]);
  check(
    d2.name === 'ConstraintSeeds' && d2.source === 'Anchor framework' && d2.message === 'A seeds constraint was violated',
    'Anchor framework error read from its log line',
  );
  eq(findAnchorErrorInLogs([anchorLog], 2001), null, 'the Anchor log line must match the code');
  const sysNoLogs = decodeTransactionError({ InstructionError: [0, { Custom: 1 }] }, [PROGRAM_ADDRESS], []);
  check(
    sysNoLogs.name === 'ResultWithNegativeLamports' && sysNoLogs.source === 'System Program' && sysNoLogs.kind === 'funds',
    'N5: code 1 under agent_wallet with no logs → System Program, not "Anchor Error 1"',
    show(sysNoLogs),
  );
  eq(decodeTransactionError('BlockhashNotFound', [], []).name, 'BlockhashNotFound', 'runtime error string');
  for (const e of idl.errors) {
    const constant = `AGENT_WALLET_ERROR__${e.name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase()}`;
    const d = decodeTransactionError({ InstructionError: [0, { Custom: e.code }] }, [PROGRAM_ADDRESS], []);
    check(
      (generated as unknown as Record<string, unknown>)[constant] === e.code && d.name === e.name && d.message === e.msg && d.kind === 'program',
      `program error ${e.code} ${e.name}: generated constant, IDL name and message`,
      show(d),
    );
  }
  for (const [code, info] of ANCHOR_ERRORS) {
    const d = decodeTransactionError({ InstructionError: [0, { Custom: code }] }, [PROGRAM_ADDRESS], []);
    check(d.name === info.name && d.kind === 'anchor', `Anchor ${code} ${info.name} named without logs (fallback table)`, show(d));
  }
  const broke = decodeTransactionError({ InstructionError: [0, { Custom: 1 }] }, [SYSTEM_PROGRAM_ADDRESS], []);
  check(broke.kind === 'funds' && refusalHeadline(broke).includes('not enough devnet SOL') && !refusalHeadline(broke).includes('agent_wallet'), 'a transfer bigger than the wallet → "not enough devnet SOL", not blamed on agent_wallet');
  check(refusalHeadline(d1).includes('agent_wallet program would refuse'), 'a program error → "the agent_wallet program would refuse this"');
  eq(decodeTransactionError('InsufficientFundsForFee', [], []).kind, 'funds', 'no SOL for the fee → funds');
  eq(decodeTransactionError('BlockhashNotFound', [], []).kind, 'network', 'expired blockhash → network');

  section('Rules decoder: synthetic account bytes');
  const sample = {
    owner: owner.address,
    agent,
    paused: true,
    perPaymentCap: 10n,
    dailyCap: 30n,
    windowSeconds: 120n,
    sellers: [seller],
    payments: Array.from({ length: MAX_PAYMENTS_PER_WINDOW }, (_, i) => ({ timestamp: BigInt(i), amount: i === 3 ? 9n : 0n })),
    bump: 255,
    vaultBump: 254,
  };
  const encoded = generated.getRulesEncoder().encode(sample);
  const padded = new Uint8Array(RULES_ACCOUNT_SIZE);
  padded.set(encoded);
  const fake = (data: Uint8Array, programAddress: Address = PROGRAM_ADDRESS): MaybeEncodedAccount => ({
    exists: true,
    address: addrs.rules,
    data,
    executable: false,
    lamports: lamports(1n),
    programAddress,
    space: BigInt(data.length),
  });
  const r = readRulesAccount(fake(padded), owner.address);
  check(
    r.status === 'ok' &&
      r.rules.agent === agent &&
      r.rules.paused &&
      r.rules.sellers[0] === seller &&
      r.rules.payments[3].amount === 9n &&
      r.rules.windowSeconds === 120n,
    'decodes owner, agent, paused, sellers, payments, window',
  );
  eq(readRulesAccount(fake(padded, SYSTEM_PROGRAM_ADDRESS), owner.address).status, 'invalid', 'refuses an account owned by another program');
  eq(readRulesAccount(fake(padded.slice(0, 600)), owner.address).status, 'invalid', 'refuses the wrong size');
  const badDisc = padded.slice();
  badDisc[0] ^= 0xff;
  eq(readRulesAccount(fake(badDisc), owner.address).status, 'invalid', 'refuses a wrong discriminator');
  eq(readRulesAccount(fake(padded), agent).status, 'invalid', 'refuses a Rules account naming another owner');
  eq(readRulesAccount({ exists: false, address: addrs.rules }, owner.address).status, 'missing', 'missing account → missing');
  eq(checkProgramAccount({ exists: false, address: PROGRAM_ADDRESS }).status, 'missing', 'program check: missing');
  eq(checkProgramAccount(fake(new Uint8Array(0))).status, 'not-executable', 'program check: not executable');

  section('The simulate-first gate (src/chain/flow.ts + tx.ts), with a stub RPC');
  const ixs = buildWithdraw(ctx, 0n, { balance: 0n, rentFloor: 0n }).instructions;
  const msg = await planner(owner, 1).planTransaction(ixs);
  const refusedPf = await preflightWithRpc(stubPreflightRpc({ InstructionError: [0, { Custom: 6002 }] }), msg);
  check(!refusedPf.simulation.ok && refusedPf.simulation.error.name === 'ZeroAmount', 'preflight: a simulation error → not ok, decoded as ZeroAmount', show(refusedPf.simulation));
  eq(stageFor(refusedPf), 'refused', 'a failed simulation → stage "refused"');
  const passedPf = await preflightWithRpc(stubPreflightRpc(null), msg);
  check(passedPf.simulation.ok && passedPf.fee.lamports === 5_000n, 'preflight: no error → ok, fee priced');
  eq(stageFor(passedPf), 'ready', 'a passed simulation → stage "ready"');
  const refusedRev = await reviewTransaction(planner(owner, 1), stubPreflightRpc({ InstructionError: [0, { Custom: 6002 }] }), ixs, owner.address);
  eq(refusedRev.stage, 'refused', 'reviewTransaction: refused');
  let sends = 0;
  const send = async () => (sends += 1);
  check((await rejects(signReviewed(refusedRev, owner.address, send))) && sends === 0, 'signReviewed refuses a refused review (send never called)');
  const okRev = await reviewTransaction(planner(owner, 1), stubPreflightRpc(null), ixs, owner.address);
  check((await rejects(signReviewed(okRev, agent, send))) && sends === 0, 'signReviewed refuses when the connected wallet isn’t the fee payer (account switch)');
  check((await rejects(signReviewed(okRev, null, send))) && sends === 0, 'signReviewed refuses when no wallet is connected');
  await signReviewed(okRev, owner.address, send);
  eq(sends, 1, 'signReviewed sends a passed review, paid by the connected wallet, once');
  check(await rejects(reviewTransaction(planner(owner, 1), stubPreflightRpc(null), ixs, agent)), 'reviewTransaction refuses a plan whose fee payer isn’t the expected owner');

  section('Sent but not confirmed: never "didn’t go through" (built with Kit’s own error factories)');
  const sig = getBase58Decoder().decode(new Uint8Array(64).fill(7)) as Signature;
  const msgLife = setTransactionMessageLifetimeUsingBlockhash({ blockhash: '11111111111111111111111111111111' as Blockhash, lastValidBlockHeight: 1234n }, msg);
  const lost = createFailedToSendTransactionError(
    failedSingleTransactionPlanResult(msg, new SolanaError(SOLANA_ERROR__RPC_SUBSCRIPTIONS__CHANNEL_CONNECTION_CLOSED), { signature: sig, message: msgLife }),
  );
  const found = sentTransaction(lost);
  check(found?.signature === sig && found.lastValidBlockHeight === 1234n, 'a lost confirmation keeps the signature and its expiry height', show(found));
  const declined = createFailedToSendTransactionError(
    failedSingleTransactionPlanResult(msg, Object.assign(new Error('User rejected the request.'), { code: 4001 }), {}),
  );
  check(sentTransaction(declined) === null && explainSendError(declined, []).text === 'You declined in Phantom. Nothing was sent.', 'declined in Phantom: no signature, "Nothing was sent"');
  const refusedBefore = createFailedToSendTransactionError(
    failedSingleTransactionPlanResult(msg, new SolanaError(SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM, { code: 6007, index: 0 }), {}),
  );
  const ex = explainSendError(refusedBefore, [PROGRAM_ADDRESS]);
  check(sentTransaction(refusedBefore) === null && ex.kind === 'program' && ex.text.includes('InsufficientVaultFunds') && ex.text.includes('Nothing was sent'), 'refused before sending: named, "Nothing was sent"', ex.text);
  eq((await checkSignature(stubStatusRpc(1235n, null), sig, 1234n, [])).status, 'expired', 'status check: no status and height past the limit → expired');
  eq((await checkSignature(stubStatusRpc(1234n, null), sig, 1234n, [])).status, 'pending', 'status check: no status yet, still valid → pending');
  eq((await checkSignature(stubStatusRpc(1000n, { confirmationStatus: 'processed', err: null }), sig, 1234n, [])).status, 'pending', 'status check: processed only → pending');
  eq((await checkSignature(stubStatusRpc(1300n, { confirmationStatus: 'confirmed', err: null }), sig, 1234n, [])).status, 'confirmed', 'status check: confirmed');
  const landedFail = await checkSignature(stubStatusRpc(1000n, { confirmationStatus: 'finalized', err: { InstructionError: [0, { Custom: 6007 }] } }), sig, 1234n, [PROGRAM_ADDRESS]);
  check(landedFail.status === 'failed' && landedFail.error.name === 'InsufficientVaultFunds', 'status check: landed with an error → failed, decoded');
  const panelPlan = buildWithdraw(ctx, 5n, { balance: 0n, rentFloor: 0n });
  const unconfirmed = textOf(renderConfirmState({ id: 1, plan: panelPlan, version: 'v1', views: [], stage: 'unconfirmed', signature: sig }));
  check(
    unconfirmed.includes('Sent, not confirmed yet') && unconfirmed.includes('Check Explorer before trying again') && unconfirmed.includes(sig) &&
      !unconfirmed.includes('didn’t go through') && !unconfirmed.includes('Sign in Phantom'),
    'panel "unconfirmed": sent, not confirmed, Explorer link, no "didn’t go through", no sign button',
  );
  const onChain = textOf(renderConfirmState({ id: 1, plan: panelPlan, version: 'v1', views: [], stage: 'landed-failed', signature: sig, onChainError: landedFail.status === 'failed' ? landedFail.error : undefined }));
  check(onChain.includes('Refused on-chain: InsufficientVaultFunds') && onChain.includes('Only the network fee was charged'), 'panel "landed-failed": refused on-chain, only the fee charged');
  const expired = textOf(renderConfirmState({ id: 1, plan: panelPlan, version: 'v1', views: [], stage: 'expired', signature: sig }));
  check(expired.includes('didn’t go through') && expired.includes('no fee was charged'), 'panel "expired": didn’t go through, nothing moved');

  await feedChecks();

  section('Page render: program not deployed yet');
  const notDeployed: VaultData = {
    program: { status: 'missing' },
    rentFloor: 890_880n,
    rulesRent: 5_178_240n,
    chainTime: 1_800_000_000n,
    readAt: new Date(),
    owner: {
      owner: owner.address,
      addresses: addrs,
      ownerBalance: SOL,
      rules: { status: 'missing' },
      rulesBalance: 0n,
      vaultExists: false,
      vaultBalance: 0n,
      agentBalance: null,
    },
  };
  check(ownerContextFor(notDeployed, owner).ctx.owner === owner, 'owner context: data read for the signing wallet → ok');
  check(await rejects((async () => ownerContextFor(notDeployed, await generateKeyPairSigner()))()), 'owner context: data read for another wallet → refused (account switch)');
  const html = renderOwnerView(notDeployed, notDeployed.owner!);
  const t = textOf(html);
  check(t.includes('Program not deployed on devnet') && t.includes('the action buttons are off'), 'banner: "Program not deployed on devnet"');
  check(t.includes('No vault yet for this wallet') && t.includes(addrs.rules) && t.includes(addrs.vault), 'read panel still shows the derived addresses');
  check(/<button disabled="">Review: create vault<\/button>/.test(html), 'create-vault button is disabled');
  const deployed = renderOwnerView({ ...notDeployed, program: { status: 'ok', loader: SYSTEM_PROGRAM_ADDRESS } }, notDeployed.owner!);
  check(!textOf(deployed).includes('Program not deployed') && /<button>Review: create vault<\/button>/.test(deployed), 'once deployed: no banner, button enabled');
}

// ---------------- end to end, LiteSVM ----------------

type LiteSvmModule = typeof import('litesvm');
type Outcome =
  | { ok: true; units: bigint; logs: string[]; programs: Address[]; reviewed: Reviewed }
  | { ok: false; error: DecodedError; logs: string[]; atSend: boolean; programs: Address[]; reviewed: Reviewed };

// LiteSVM's fieldless TransactionError enum values the page has names for.
const FIELDLESS: Record<number, string> = { 2: 'AccountNotFound', 3: 'ProgramAccountNotFound', 4: 'InsufficientFundsForFee', 7: 'BlockhashNotFound' };

// LiteSVM reports errors as its own objects; the page receives the RPC's JSON shape.
// This adapter (test-only) turns one into the other, then the page's decoder runs.
function toRpcShape(err: unknown): unknown {
  if (typeof err === 'number') return FIELDLESS[err] ?? `TransactionError#${err}`;
  const e = err as { index?: unknown; err?: () => unknown };
  if (typeof e?.index === 'number' && typeof e.err === 'function') {
    const inner = e.err();
    if (inner && typeof (inner as { code?: unknown }).code === 'number') {
      return { InstructionError: [e.index, { Custom: (inner as { code: number }).code }] };
    }
    return { InstructionError: [e.index, typeof inner === 'number' ? `InstructionError#${inner}` : String(inner)] };
  }
  return String(err);
}

async function e2eChecks(appDir: string) {
  const require = createRequire(resolve(appDir, 'package.json'));
  const { LiteSVM, FailedTransactionMetadata } = require('litesvm') as LiteSvmModule;
  const programBytes = readFileSync(resolve(appDir, '.local/agent_wallet.so'));
  console.log(`LiteSVM: loading agent_wallet.so (${programBytes.length} bytes)`);

  const svm = new LiteSVM();
  svm.addProgram(PROGRAM_ADDRESS, programBytes);
  const setTime = (t: bigint) => {
    const clock = svm.getClock();
    clock.unixTimestamp = t;
    svm.setClock(clock);
  };

  // A small RPC in front of LiteSVM, answering the calls the page makes (the same JSON
  // shapes as devnet's RPC), so the page's own read path and preflight run unchanged.
  const b64 = getBase64Decoder();
  const rpcAccount = (a: MaybeEncodedAccount, slice?: { offset: number; length: number }) =>
    a.exists
      ? {
          data: [b64.decode(slice ? a.data.slice(slice.offset, slice.offset + slice.length) : a.data), 'base64'],
          executable: a.executable,
          lamports: a.lamports,
          owner: a.programAddress,
          space: BigInt(a.data.length),
          rentEpoch: 0n,
        }
      : null;
  const ctxSlot = { slot: 0n };
  const shim = {
    getAccountInfo: (a: Address, cfg?: { dataSlice?: { offset: number; length: number } }) =>
      answer({ context: ctxSlot, value: rpcAccount(svm.getAccount(a), cfg?.dataSlice) }),
    getMultipleAccounts: (list: Address[]) => answer({ context: ctxSlot, value: list.map((a) => rpcAccount(svm.getAccount(a))) }),
    getBalance: (a: Address) => answer({ context: ctxSlot, value: svm.getBalance(a) ?? 0n }),
    getMinimumBalanceForRentExemption: (size: bigint) => answer(svm.minimumBalanceForRentExemption(size)),
    getLatestBlockhash: () => answer({ context: ctxSlot, value: { blockhash: svm.latestBlockhash(), lastValidBlockHeight: 0n } }),
    getFeeForMessage: () => answer({ context: ctxSlot, value: null }), // → the page's per-signature estimate
    simulateTransaction: (wire: string) => {
      const tx = getTransactionDecoder().decode(getBase64Encoder().encode(wire));
      svm.withSigverify(false);
      const sim = svm.simulateTransaction(tx);
      svm.withSigverify(true);
      const failed = sim instanceof FailedTransactionMetadata;
      const meta = sim.meta();
      return answer({
        context: ctxSlot,
        value: { err: failed ? toRpcShape(sim.err()) : null, logs: meta.logs(), unitsConsumed: meta.computeUnitsConsumed() },
      });
    },
  };
  const rpc = shim as unknown as ReadRpc & PreflightRpc;

  // The page's own gate: reviewTransaction (plan → preflightWithRpc) → signReviewed → send.
  async function attempt(signer: TransactionSigner, instructions: Instruction[], version: 0 | 1 = 1): Promise<Outcome> {
    const reviewed = await reviewTransaction(planner(signer, version), rpc, instructions, signer.address);
    const programs = programsOf(reviewed.message);
    const sim = reviewed.preflight.simulation;
    if (reviewed.stage === 'refused') {
      const error: DecodedError = sim.ok ? { source: 'Solana runtime', kind: 'runtime', name: 'RefusedButPassed', message: '' } : sim.error;
      return { ok: false, error, logs: sim.logs, atSend: false, programs, reviewed };
    }
    let res;
    try {
      res = await signReviewed(reviewed, signer.address, async (m) => {
        const signed = await signTransactionMessageWithSigners(withSimulationLimits(m, { blockhash: svm.latestBlockhash(), lastValidBlockHeight: 0n }));
        return svm.sendTransaction(signed);
      });
    } catch (e) {
      const error: DecodedError = { source: 'Solana runtime', kind: 'runtime', name: 'NotSigned', message: String(e) };
      return { ok: false, error, logs: [], atSend: true, programs, reviewed };
    }
    svm.expireBlockhash();
    if (res instanceof FailedTransactionMetadata) {
      const logs = res.meta().logs();
      return { ok: false, error: decodeTransactionError(toRpcShape(res.err()), programs, logs), logs, atSend: true, programs, reviewed };
    }
    return { ok: true, units: res.computeUnitsConsumed(), logs: res.logs(), programs, reviewed };
  }
  const expectOk = (o: Outcome, name: string) =>
    check(
      o.ok,
      name,
      o.ok ? '' : `${o.error.name}: ${o.error.message}${o.atSend ? ' (at send)' : ''} | ${o.logs.slice(-3).join(' | ')}`,
    );
  const expectErr = (o: Outcome, errName: string, name: string) =>
    check(
      !o.ok && o.error.name === errName && !o.atSend,
      `${name} → refused in simulation: ${errName}`,
      o.ok ? 'it passed' : `${o.error.name}${o.atSend ? ' (at send)' : ''}`,
    );

  const balance = (a: Address): bigint => svm.getBalance(a) ?? 0n;
  const rulesOf = (owner: Address, rulesAddr: Address) => {
    const r = readRulesAccount(svm.getAccount(rulesAddr), owner);
    if (r.status !== 'ok') throw new Error(`Rules not readable: ${r.status}`);
    return r.rules;
  };

  // Throwaway keys, funded by LiteSVM's own in-memory airdrop (not the devnet faucet).
  const [owner, agentKey, agent2, seller1, seller2, stranger] = await Promise.all(
    Array.from({ length: 6 }, () => generateKeyPairSigner()),
  );
  for (const k of [owner, agentKey, stranger]) svm.airdrop(k.address, lamports(10n * SOL));
  for (const k of [seller1, seller2]) svm.airdrop(k.address, lamports(SOL));
  const addrs = await deriveVaultAddresses(owner.address);
  const ctx: OwnerContext = { owner, addresses: addrs };
  const floor = svm.minimumBalanceForRentExemption(0n);
  const rulesRent = svm.minimumBalanceForRentExemption(BigInt(RULES_ACCOUNT_SIZE));
  const vaultNow = () => ({ balance: balance(addrs.vault), rentFloor: floor });

  // The page's own read path (src/chain/read.ts), through the shim.
  const read = async (): Promise<VaultData> => {
    const d = await loadVaultData(rpc, owner.address);
    if (!d.owner) throw new Error('read path returned no owner data');
    return d;
  };
  const pageHtml = async () => {
    const data = await read();
    return renderOwnerView(data, data.owner!);
  };
  const pageText = async () => textOf(await pageHtml());
  // What the read path says, against LiteSVM's own figures (an independent oracle).
  const checkRead = async (label: string) => {
    const d = await read();
    const o = d.owner!;
    check(
      d.rentFloor === svm.minimumBalanceForRentExemption(0n) && d.rulesRent === svm.minimumBalanceForRentExemption(BigInt(RULES_ACCOUNT_SIZE)),
      `read path (${label}): rent floor = the 0-byte minimum, Rules rent = the ${RULES_ACCOUNT_SIZE}-byte minimum`,
      `${d.rentFloor} / ${d.rulesRent}`,
    );
    check(
      o.vaultBalance === balance(addrs.vault) && o.rulesBalance === balance(addrs.rules) && o.ownerBalance === balance(owner.address) &&
        o.vaultExists === svm.getAccount(addrs.vault).exists,
      `read path (${label}): owner, Rules and vault balances read from the right accounts`,
      `vault ${o.vaultBalance} vs ${balance(addrs.vault)}, rules ${o.rulesBalance} vs ${balance(addrs.rules)}`,
    );
    return d;
  };

  section('E2E: program and clock reads');
  eq(checkProgramAccount(svm.getAccount(PROGRAM_ADDRESS)).status, 'ok', 'program account exists and is executable');
  const T0 = 1_800_000_000n;
  setTime(T0);
  eq(readClockTimestamp(svm.getAccount(SYSVAR_CLOCK_ADDRESS)), T0, 'Clock sysvar bytes decode to the chain time');
  eq(readRulesAccount(svm.getAccount(addrs.rules), owner.address).status, 'missing', 'no Rules before create');
  const first = await checkRead('before create');
  eq(first.program.status, 'ok', 'read path: the program is deployed and executable');
  eq(first.chainTime, T0, 'read path: the chain clock');
  eq(first.owner!.rules.status, 'missing', 'read path: no Rules yet');
  let text = await pageText();
  check(text.includes('No vault yet for this wallet') && text.includes('Review: create vault') && !text.includes('Review: pause'), 'page renders the "create vault" state (and no other actions)');

  section('E2E: create vault (initialize)');
  const ownerBefore = balance(owner.address);
  const init = buildInitialize(
    ctx,
    { agent: agentKey.address, perPaymentCap: 10_000_000n, dailyCap: 30_000_000n, windowSeconds: 120n },
    { rulesRent: first.rulesRent, vaultFloor: first.rentFloor, vaultBalance: first.owner!.vaultBalance },
  );
  expectOk(await attempt(owner, init.instructions), 'initialize');
  const acct = svm.getAccount(addrs.rules);
  eq(acct.exists ? acct.data.length : -1, RULES_ACCOUNT_SIZE, `Rules account is ${RULES_ACCOUNT_SIZE} bytes (8 + INIT_SPACE)`);
  let rules = rulesOf(owner.address, addrs.rules);
  check(
    rules.owner === owner.address &&
      rules.agent === agentKey.address &&
      !rules.paused &&
      rules.perPaymentCap === 10_000_000n &&
      rules.dailyCap === 30_000_000n &&
      rules.windowSeconds === 120n &&
      rules.sellers.length === 0 &&
      rules.payments.length === 16 &&
      rules.payments.every((p) => p.amount === 0n),
    'decoded Rules match what was sent (unpaused, no sellers, empty log)',
  );
  eq(balance(addrs.vault), floor, 'vault topped up to exactly the rent floor');
  const afterInit = await checkRead('after create');
  check(afterInit.owner!.rules.status === 'ok' && afterInit.owner!.vaultExists, 'read path: Rules decodes and the vault exists');
  eq(ownerBefore - balance(owner.address), rulesRent + floor + 5_000n, 'owner paid Rules rent + vault floor + 5,000 fee, as the panel says');
  eq(init.amounts.map((a) => a.lamports).join(','), `${rulesRent},${floor}`, 'panel amounts: Rules rent and vault top-up');
  expectErr(await attempt(owner, init.instructions), 'AccountAlreadyInUse', 'initialize twice');

  section('E2E: deposit, sellers, agent');
  const tooMuch = await attempt(owner, buildDeposit(ctx, 1_000n * SOL).instructions);
  check(
    !tooMuch.ok && !tooMuch.atSend && tooMuch.error.kind === 'funds' && tooMuch.error.name === 'ResultWithNegativeLamports',
    'deposit more than the wallet holds → refused in simulation as "not enough SOL" (not blamed on agent_wallet)',
    tooMuch.ok ? 'it passed' : `${tooMuch.error.name} / ${tooMuch.error.kind}`,
  );
  expectOk(await attempt(owner, buildDeposit(ctx, 100_000_000n).instructions), 'deposit 0.1 SOL (System transfer)');
  eq(balance(addrs.vault), floor + 100_000_000n, 'vault = floor + 0.1 SOL');
  expectOk(await attempt(owner, buildSetSellers(ctx, [seller1.address, seller2.address], rules).instructions), 'set_sellers [s1, s2]');
  rules = rulesOf(owner.address, addrs.rules);
  eq(rules.sellers.join(','), `${seller1.address},${seller2.address}`, 'decoded sellers');
  expectErr(await attempt(owner, buildSetSellers(ctx, [seller1.address, seller1.address], rules).instructions), 'DuplicateSeller', 'duplicate sellers');
  const nine = await Promise.all(Array.from({ length: 9 }, async () => (await generateKeyPairSigner()).address));
  expectErr(await attempt(owner, buildSetSellers(ctx, nine, rules).instructions), 'TooManySellers', '9 sellers');
  expectErr(await attempt(owner, buildSetSellers(ctx, [addrs.vault], rules).instructions), 'SellerNotAllowed', 'the vault as a seller');
  expectErr(await attempt(owner, buildSetAgent(ctx, seller1.address, rules).instructions), 'AgentNotAllowed', 'a seller as the agent');
  expectOk(await attempt(owner, buildSetAgent(ctx, agent2.address, rules).instructions), 'set_agent (swap)');
  eq(rulesOf(owner.address, addrs.rules).agent, agent2.address, 'agent swapped');
  expectOk(await attempt(owner, buildSetAgent(ctx, null, rules).instructions), 'remove agent');
  eq(rulesOf(owner.address, addrs.rules).agent, null, 'agent is none');
  const noAgent = await pageHtml();
  const fundBlock = noAgent.slice(noAgent.indexOf('Fund the agent'), noAgent.indexOf('Approved sellers (', noAgent.indexOf('Fund the agent')));
  check(
    /<button class="secondary" disabled="">Review: remove agent<\/button>/.test(noAgent) && /<button disabled="">Review<\/button>/.test(fundBlock) &&
      textOf(noAgent).includes('None. Nobody can pay from the vault.'),
    'page renders "no agent": remove-agent and fund-agent buttons disabled',
  );
  // N7: an agent key on-chain that can't sign (a PDA). The program accepts any key that isn't
  // this owner's vault, Rules or a seller; the page's forms refuse it, so set it directly.
  const [offCurveAgent] = await generated.findVaultPda({ owner: stranger.address });
  expectOk(await attempt(owner, buildSetAgent(ctx, offCurveAgent, rules).instructions), 'set_agent to an off-curve address (direct builder)');
  const offCurvePage = await pageHtml();
  const offFund = offCurvePage.slice(offCurvePage.indexOf('Fund the agent'), offCurvePage.indexOf('Approved sellers (', offCurvePage.indexOf('Fund the agent')));
  check(
    /<button disabled="">Review<\/button>/.test(offFund) && textOf(offFund).includes('can’t sign (it has no private key)'),
    'N7: page renders an off-curve agent: fund-agent disabled, with the reason',
    textOf(offFund).slice(0, 200),
  );
  expectOk(await attempt(owner, buildSetAgent(ctx, agentKey.address, rules).instructions), 'set the agent back');

  section('E2E: rules, and who may change them');
  const setR = (c: OwnerContext, p: bigint, d: bigint, s: bigint) =>
    buildSetRules(c, { perPaymentCap: p, dailyCap: d, windowSeconds: s }, rules).instructions;
  expectErr(await attempt(owner, setR(ctx, 0n, 1n, 120n)), 'InvalidCaps', 'zero per-payment cap');
  expectErr(await attempt(owner, setR(ctx, 5n, 4n, 120n)), 'InvalidCaps', 'daily cap below per-payment cap');
  expectErr(await attempt(owner, setR(ctx, 1n, 1n, 59n)), 'InvalidWindow', 'window 59 s');
  const intruder: OwnerContext = { owner: stranger, addresses: addrs }; // a stranger aiming at this owner's Rules
  const notOwner = await attempt(stranger, setR(intruder, 1n, 1n, 60n));
  check(
    !notOwner.ok && notOwner.error.source === 'Anchor framework' && notOwner.error.name === 'ConstraintSeeds' && notOwner.error.code === 2006,
    'a non-owner calling set_rules → refused in simulation: ConstraintSeeds (Anchor 2006: the Rules address isn’t derived from the signer)',
    notOwner.ok ? 'it passed' : `${notOwner.error.name} (${notOwner.error.code})`,
  );
  if (!notOwner.ok) console.log(`        decoded as: ${notOwner.error.name} (${notOwner.error.code}): ${notOwner.error.message}`);
  expectOk(await attempt(owner, setR(ctx, 20_000_000n, 50_000_000n, 120n)), 'set_rules 0.02 / 0.05 / 120 s');
  rules = rulesOf(owner.address, addrs.rules);
  check(rules.perPaymentCap === 20_000_000n && rules.dailyCap === 50_000_000n && rules.windowSeconds === 120n, 'decoded new rules');

  section('E2E: spent-in-window from real bytes vs the program (the agent pays, the clock moves)');
  const pay = (seller: Address, amount: bigint) =>
    attempt(agentKey, [generated.getPayInstruction({ agent: agentKey, rules: addrs.rules, vault: addrs.vault, seller, amount })]);
  const spentAt = (now: bigint) => summarizeWindow(rulesOf(owner.address, addrs.rules).payments, rules.windowSeconds, now);
  expectOk(await pay(seller1.address, 10_000_000n), 'pay 0.01 at T0');
  setTime(T0 + 30n);
  expectOk(await pay(seller2.address, 15_000_000n), 'pay 0.015 at T0+30');
  let w = spentAt(T0 + 30n);
  eq(w.spent, 25_000_000n, 'page computes 0.025 spent at T0+30');
  eq(w.entries.map((e) => e.expiresInSeconds).join(','), '90,120', 'expiry countdowns: 90 s and 120 s');
  expectOk(await pay(seller1.address, 20_000_000n), 'pay 0.02 (0.045 spent)');
  const remaining = rules.dailyCap - spentAt(T0 + 30n).spent;
  eq(remaining, 5_000_000n, 'page says 0.005 left');
  expectErr(await pay(seller1.address, remaining + 1n), 'DailyCapReached', 'pay the remaining + 1 lamport');
  expectOk(await pay(seller1.address, remaining), 'pay exactly the remaining 0.005');
  eq(spentAt(T0 + 30n).spent, rules.dailyCap, 'page computes spent == daily cap');
  text = await pageText();
  check(
    text.includes('ACTIVE') && text.includes('Spent in the current window 0.05 SOL 50,000,000 lamports') && text.includes('0 SOL (0 lamports) left'),
    'read panel renders: ACTIVE, spent 0.05 SOL (50,000,000 lamports), 0 left',
    text.slice(text.indexOf('Spent in the current'), text.indexOf('Spent in the current') + 120),
  );
  check(text.includes('Per-payment cap 0.02 SOL 20,000,000 lamports') && text.includes('Window length 2 min 120 seconds, rolling'), 'read panel renders the caps and the window');
  check(text.includes(seller1.address) && text.includes(seller2.address) && text.includes(agentKey.address), 'read panel renders the agent and both sellers');
  setTime(T0 + 119n);
  eq(spentAt(T0 + 119n).spent, 50_000_000n, 'at window − 1 s the first payment still counts (page)');
  expectErr(await pay(seller1.address, 1n), 'DailyCapReached', 'at window − 1 s (program)');
  setTime(T0 + 120n);
  w = spentAt(T0 + 120n);
  eq(w.spent, 40_000_000n, 'at exactly window s the first payment stops counting (page)');
  expectErr(await pay(seller1.address, 10_000_001n), 'DailyCapReached', 'pay the page-computed remaining + 1');
  expectOk(await pay(seller1.address, 10_000_000n), 'pay the page-computed remaining');
  setTime(T0 + 10n); // the clock goes backwards: the later records are now "in the future"
  w = spentAt(T0 + 10n);
  check(w.spent === 50_000_000n && w.entries.every((e) => e.future), 'future timestamps still count (page)', show(w.spent));
  expectErr(await pay(seller1.address, 1n), 'DailyCapReached', 'future timestamps still count (program)');
  setTime(T0 + 200n);
  eq(spentAt(T0 + 200n).spent, 10_000_000n, 'at T0+200 only the T0+120 payment counts');
  expectOk(await pay(seller2.address, 1_000_000n), 'pay again after the window rolled');

  section('E2E: pause, withdraw, fund agent');
  expectOk(await attempt(owner, buildSetPaused(ctx, true).instructions), 'pause');
  eq(rulesOf(owner.address, addrs.rules).paused, true, 'decoded: paused');
  text = await pageText();
  const vb = balance(addrs.vault);
  const fl = svm.minimumBalanceForRentExemption(0n);
  const sp = vb > fl ? vb - fl : 0n;
  check(
    text.includes(`Spendable (balance − rent minimum ${formatLamports(fl)} lamports) ${formatSol(sp)} SOL ${formatLamports(sp)} lamports`),
    'read panel renders Spendable = vault balance − rent floor (LiteSVM figures)',
    text.slice(text.indexOf('Spendable'), text.indexOf('Spendable') + 120),
  );
  check(text.includes('PAUSED') && text.includes('Review: unpause') && !text.includes('Review: create vault'), 'page renders PAUSED and offers unpause');
  expectErr(await pay(seller1.address, 1n), 'Paused', 'the agent pays while paused');
  const free = spendable(balance(addrs.vault), floor);
  eq(free, 100_000_000n - 61_000_000n, 'spendable = deposit − payments');
  const zeroPlan = buildWithdraw(ctx, 0n, vaultNow());
  const zero = await attempt(owner, zeroPlan.instructions);
  expectErr(zero, 'ZeroAmount', 'withdraw(0)');
  {
    const views = describeInstructions(zero.reviewed.message.instructions, accountNames(ctx, agentKey.address));
    const panel = textOf(renderConfirm(zeroPlan, views, zero.reviewed));
    check(
      panel.includes('agent_wallet program would refuse') && panel.includes('ZeroAmount') && panel.includes('(error 6002)') &&
        panel.includes('The amount must be greater than zero') && panel.includes('Phantom was not asked to sign') &&
        !panel.includes('Sign in Phantom') && panel.includes('Program logs') && panel.includes('Instruction: Withdraw'),
      'confirmation panel: decoded error + logs, and no sign button',
      panel.slice(panel.indexOf('Simulation ('), panel.indexOf('Simulation (') + 400),
    );
  }
  expectErr(await attempt(owner, buildWithdraw(ctx, free + 1n, vaultNow()).instructions), 'InsufficientVaultFunds', 'withdraw spendable + 1 lamport');
  const okPlan = buildWithdraw(ctx, 10_000_000n, vaultNow());
  const okRev = await reviewTransaction(planner(owner, 1), rpc, okPlan.instructions, owner.address); // reviewed, not sent
  const okPanel = textOf(renderConfirm(okPlan, describeInstructions(okRev.message.instructions, accountNames(ctx, agentKey.address)), okRev));
  check(
    okPanel.includes('Sign in Phantom') && okPanel.includes('Solana devnet') && okPanel.includes('BqyQ…7Urg') && okPanel.includes('0.01 SOL (10,000,000 lamports)') &&
      okPanel.includes('You (owner, Phantom)') && okPanel.includes('signs') && okPanel.includes('Vault (PDA)') && okPanel.includes('0.000005 SOL (5,000 lamports)'),
    'confirmation panel: network, amount in SOL + lamports, accounts with roles, fee, sign button',
  );
  const ownerBeforeWd = balance(owner.address);
  expectOk(await attempt(owner, buildWithdraw(ctx, 10_000_000n, vaultNow()).instructions), 'withdraw 0.01 while paused');
  eq(balance(owner.address) - ownerBeforeWd, 10_000_000n - 5_000n, 'owner +0.01 SOL − fee');
  expectOk(await attempt(owner, buildSetPaused(ctx, false).instructions), 'unpause');
  eq(rulesOf(owner.address, addrs.rules).paused, false, 'decoded: active');
  const agentBefore = balance(agentKey.address);
  expectOk(await attempt(owner, buildFundAgent(ctx, agentKey.address, 10_000_000n).instructions), 'fund agent 0.01 (System transfer)');
  eq(balance(agentKey.address) - agentBefore, 10_000_000n, 'agent +0.01 SOL exactly');

  section('E2E: v0 transactions (for a wallet without v1)');
  const v0err = await attempt(owner, buildWithdraw(ctx, 0n, vaultNow()).instructions, 0);
  check(
    v0err.programs.length === 2 && v0err.programs.includes('ComputeBudget111111111111111111111111111111' as Address),
    'v0: the planner added a compute-budget instruction',
    show(v0err.programs),
  );
  check(
    !v0err.ok && v0err.error.name === 'ZeroAmount' && !v0err.atSend && v0err.programs[v0err.error.instructionIndex ?? -1] === PROGRAM_ADDRESS,
    'v0: withdraw(0) still decodes to ZeroAmount, at the agent_wallet instruction',
    v0err.ok ? 'it passed' : `${v0err.error.name} at instruction ${v0err.error.instructionIndex}`,
  );
  expectOk(await attempt(owner, buildDeposit(ctx, 1_000_000n).instructions, 0), 'v0: deposit');

  section('E2E: close, then create again');
  const vaultAll = balance(addrs.vault);
  const rulesLamports = balance(addrs.rules);
  eq(rulesLamports, rulesRent, 'Rules holds exactly its rent');
  const ownerBeforeClose = balance(owner.address);
  const beforeClose = await checkRead('before close');
  const closePlan = buildClose(ctx, { vault: beforeClose.owner!.vaultBalance, rules: beforeClose.owner!.rulesBalance });
  check(closePlan.warnings.length > 0, 'close carries a warning');
  const vaultLine = closePlan.amounts.find((a) => a.label.startsWith('Vault'));
  const rulesLine = closePlan.amounts.find((a) => a.label.startsWith('Rules'));
  check(vaultLine?.lamports === vaultAll && rulesLine?.lamports === rulesLamports, 'close panel: "everything in the vault" = the vault’s balance, Rules rent = the Rules balance', show(closePlan.amounts));
  expectOk(await attempt(owner, closePlan.instructions), 'close');
  eq(balance(owner.address) - ownerBeforeClose, vaultAll + rulesLamports - 5_000n, 'owner got the vault + Rules rent back (− fee)');
  eq(
    closePlan.amounts.reduce((sum, a) => sum + a.lamports, 0n),
    balance(owner.address) - ownerBeforeClose + 5_000n,
    'close panel amounts add up to the owner’s gain + the fee',
  );
  eq(readRulesAccount(svm.getAccount(addrs.rules), owner.address).status, 'missing', 'Rules is gone');
  eq(svm.getAccount(addrs.vault).exists, false, 'the vault is empty (account gone)');
  const again = buildInitialize(ctx, { agent: null, perPaymentCap: 1n, dailyCap: 1n, windowSeconds: 60n }, { rulesRent, vaultFloor: floor, vaultBalance: 0n });
  expectOk(await attempt(owner, again.instructions), 'create again (no agent)');
  check(rulesOf(owner.address, addrs.rules).payments.every((p) => p.amount === 0n), 'a fresh vault starts with an empty log (DESIGN.md known limit)');
}

// ---------------- main ----------------

const args = new Set(process.argv.slice(2));
const appDir = process.cwd();
if (!existsSync(resolve(appDir, 'idl/agent_wallet.json'))) {
  console.error('Run this from the app folder (projects/03-agent-with-a-wallet/app).');
  process.exit(2);
}
if (!args.has('--e2e')) {
  console.log('== Unit and structural checks (Node, no network) ==');
  await unitChecks();
}
if (!args.has('--unit')) {
  console.log(`\n== End to end in LiteSVM (${process.platform}, Node ${process.version}) ==`);
  await e2eChecks(appDir);
}
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  for (const f of failures) console.log(`  FAIL  ${f}`);
  process.exit(1);
}

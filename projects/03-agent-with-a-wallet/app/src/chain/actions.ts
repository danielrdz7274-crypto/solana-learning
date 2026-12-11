// One builder per owner action. Each returns the exact instructions to send, plus the
// plain-English description the confirmation panel shows before anything is signed.
//
// These builders are pure: they take the owner's signer (Phantom in the page, a throwaway
// key in the smoke test) and the addresses, and return data. The page and `npm run smoke`
// call the very same functions.
import {
  isOffCurveAddress,
  isSignerRole,
  isWritableRole,
  type Address,
  type Instruction,
  type TransactionSigner,
} from '@solana/kit';
import { getTransferSolInstruction, SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';
import {
  getCloseInstruction,
  getInitializeInstruction,
  getSetAgentInstruction,
  getSetPausedInstruction,
  getSetRulesInstruction,
  getSetSellersInstruction,
  getWithdrawInstruction,
  MAX_WINDOW_SECONDS,
  MIN_WINDOW_SECONDS,
} from '../generated';
import { MAX_SELLERS, PROGRAM_ADDRESS } from './config';
import { describeSeconds, formatSol } from './sol';
import { spendable, type RulesView, type VaultAddresses } from './vault';

export type ActionKind =
  | 'initialize'
  | 'set_rules'
  | 'set_sellers'
  | 'set_agent'
  | 'pause'
  | 'unpause'
  | 'deposit'
  | 'fund_agent'
  | 'withdraw'
  | 'close';

export type AmountLine = { label: string; lamports: bigint };

export type ActionPlan = {
  kind: ActionKind;
  /** Short label for the receipts list, e.g. "Withdraw 0.1 SOL". */
  label: string;
  title: string;
  /** What the transaction does, in plain English, one line each. */
  what: string[];
  amounts: AmountLine[];
  /** Things the owner should know before signing (local checks that mirror the program's rules, the close warning, …). */
  warnings: string[];
  instructions: Instruction[];
};

export type OwnerContext = {
  /** Signs as the owner. The page passes Phantom; the smoke test passes a throwaway key. */
  owner: TransactionSigner;
  addresses: VaultAddresses;
};

const sol = (lamports: bigint) => `${formatSol(lamports)} SOL`;

function capWarnings(perPaymentCap: bigint, dailyCap: bigint, windowSeconds: bigint): string[] {
  const w: string[] = [];
  if (perPaymentCap === 0n) w.push('The per-payment cap is 0. The program will refuse this (InvalidCaps).');
  if (dailyCap < perPaymentCap) w.push('The daily cap is below the per-payment cap. The program will refuse this (InvalidCaps).');
  if (windowSeconds < MIN_WINDOW_SECONDS || windowSeconds > MAX_WINDOW_SECONDS) {
    w.push(`The window must be ${MIN_WINDOW_SECONDS} s to 30 days. The program will refuse this (InvalidWindow).`);
  }
  return w;
}

function agentWarnings(agent: Address | null, ctx: OwnerContext, sellers: readonly Address[]): string[] {
  if (agent === null) return [];
  const w: string[] = [];
  if (agent === ctx.addresses.vault || agent === ctx.addresses.rules || sellers.includes(agent)) {
    w.push('The agent can’t be the vault, the Rules account or an approved seller. The program will refuse this (AgentNotAllowed).');
  }
  if (isOffCurveAddress(agent)) w.push('This address can’t sign (it has no private key), so it can never pay, and SOL sent to it is stuck.');
  if (agent === ctx.owner.address) {
    w.push('This is your own owner wallet. The agent key should be a separate key, so a leak of it can’t touch your wallet.');
  }
  return w;
}

// ---------- program instructions ----------

export function buildInitialize(
  ctx: OwnerContext,
  args: { agent: Address | null; perPaymentCap: bigint; dailyCap: bigint; windowSeconds: bigint },
  costs: { rulesRent: bigint; vaultFloor: bigint; vaultBalance: bigint },
): ActionPlan {
  const topUp = costs.vaultFloor > costs.vaultBalance ? costs.vaultFloor - costs.vaultBalance : 0n;
  return {
    kind: 'initialize',
    label: 'Create vault',
    title: 'Create your vault',
    what: [
      'Creates your Rules account (the settings) at its fixed address, derived from your wallet.',
      `Sets the rules: at most ${sol(args.perPaymentCap)} per payment, ${sol(args.dailyCap)} per ${describeSeconds(args.windowSeconds)} window (${args.windowSeconds} s).`,
      args.agent ? `Sets the agent key to ${args.agent}.` : 'Sets no agent key yet: nobody can pay from the vault until you set one.',
      'Starts unpaused, with no approved sellers. Payments need sellers, so set them next.',
      'Tops the vault up to its rent minimum, so it can exist on-chain.',
    ],
    amounts: [
      { label: 'Rules account rent (you get it back on close)', lamports: costs.rulesRent },
      { label: 'Vault top-up to its rent minimum (stays in the vault, back on close)', lamports: topUp },
    ],
    warnings: [...capWarnings(args.perPaymentCap, args.dailyCap, args.windowSeconds), ...agentWarnings(args.agent, ctx, [])],
    instructions: [
      getInitializeInstruction({
        owner: ctx.owner,
        rules: ctx.addresses.rules,
        vault: ctx.addresses.vault,
        agent: args.agent,
        perPaymentCap: args.perPaymentCap,
        dailyCap: args.dailyCap,
        windowSeconds: args.windowSeconds,
      }),
    ],
  };
}

export function buildSetRules(
  ctx: OwnerContext,
  args: { perPaymentCap: bigint; dailyCap: bigint; windowSeconds: bigint },
  current: RulesView,
): ActionPlan {
  return {
    kind: 'set_rules',
    label: 'Set rules',
    title: 'Change the spending rules',
    what: [
      `Per payment: ${sol(current.perPaymentCap)} → ${sol(args.perPaymentCap)}.`,
      `Daily cap: ${sol(current.dailyCap)} → ${sol(args.dailyCap)}.`,
      `Window: ${current.windowSeconds} s → ${args.windowSeconds} s (${describeSeconds(args.windowSeconds)}).`,
      'First drops payments that already expired under the old window. Payments that still count keep counting: changing the rules never resets what was spent.',
    ],
    amounts: [],
    warnings: capWarnings(args.perPaymentCap, args.dailyCap, args.windowSeconds),
    instructions: [
      getSetRulesInstruction({
        owner: ctx.owner,
        rules: ctx.addresses.rules,
        perPaymentCap: args.perPaymentCap,
        dailyCap: args.dailyCap,
        windowSeconds: args.windowSeconds,
      }),
    ],
  };
}

export function buildSetSellers(ctx: OwnerContext, sellers: readonly Address[], current: RulesView): ActionPlan {
  const warnings: string[] = [];
  if (sellers.length > MAX_SELLERS) warnings.push(`More than ${MAX_SELLERS} sellers. The program will refuse this (TooManySellers).`);
  if (new Set(sellers).size !== sellers.length) warnings.push('The same seller is listed twice. The program will refuse this (DuplicateSeller).');
  if (sellers.some((s) => s === ctx.addresses.vault || s === ctx.addresses.rules || s === current.agent)) {
    warnings.push('The vault, the Rules account and the agent key can’t be sellers. The program will refuse this (SellerNotAllowed).');
  }
  if (sellers.length > 0) {
    warnings.push('Sellers should be funded accounts: a payment to an empty address below its rent minimum fails in the Solana runtime.');
  }
  return {
    kind: 'set_sellers',
    label: `Set sellers (${sellers.length})`,
    title: 'Replace the approved sellers',
    what: [
      sellers.length === 0
        ? 'Empties the approved-seller list: no payment can go anywhere.'
        : `Replaces the approved-seller list (${current.sellers.length} now) with these ${sellers.length}:`,
      ...sellers.map((s, i) => `${i + 1}. ${s}`),
    ],
    amounts: [],
    warnings,
    instructions: [getSetSellersInstruction({ owner: ctx.owner, rules: ctx.addresses.rules, sellers: [...sellers] })],
  };
}

export function buildSetAgent(ctx: OwnerContext, agent: Address | null, current: RulesView): ActionPlan {
  const same = agent !== null && agent === current.agent;
  return {
    kind: 'set_agent',
    label: agent ? 'Set agent' : 'Remove agent',
    title: agent ? 'Set the agent key' : 'Remove the agent key',
    what: same
      ? [`No change: ${agent} is already the agent key. This would only write the same key again (and cost a fee).`]
      : [
          agent
            ? `The agent key becomes ${agent}. It's the only key that can ask the vault to pay.`
            : 'Removes the agent key: nobody can pay from the vault until you set a new one.',
          current.agent ? `The current agent (${current.agent}) is refused from the next transaction on.` : 'There is no agent key right now.',
        ],
    amounts: [],
    warnings: [...(same ? ['No change: this key is already the agent.'] : []), ...agentWarnings(agent, ctx, current.sellers)],
    instructions: [getSetAgentInstruction({ owner: ctx.owner, rules: ctx.addresses.rules, agent })],
  };
}

export function buildSetPaused(ctx: OwnerContext, paused: boolean): ActionPlan {
  return {
    kind: paused ? 'pause' : 'unpause',
    label: paused ? 'Pause' : 'Unpause',
    title: paused ? 'Pause payments' : 'Resume payments',
    what: paused
      ? ['Turns payments off: the agent’s pay requests are refused (Paused).', 'You can still withdraw while paused.']
      : ['Turns payments back on, inside the same rules.'],
    amounts: [],
    warnings: [],
    instructions: [getSetPausedInstruction({ owner: ctx.owner, rules: ctx.addresses.rules, paused })],
  };
}

export function buildWithdraw(
  ctx: OwnerContext,
  amount: bigint,
  vault: { balance: bigint; rentFloor: bigint },
): ActionPlan {
  const available = spendable(vault.balance, vault.rentFloor);
  const warnings: string[] = [];
  if (amount === 0n) warnings.push('The amount is 0. The program will refuse this (ZeroAmount).');
  else if (amount > available) {
    warnings.push(`That’s more than the ${sol(available)} above the rent minimum. The program will refuse this (InsufficientVaultFunds). Use Close to take everything.`);
  }
  return {
    kind: 'withdraw',
    label: `Withdraw ${sol(amount)}`,
    title: 'Withdraw from the vault',
    what: ['Moves SOL from the vault back to your wallet. Works even while paused.', 'The vault keeps its rent minimum.'],
    amounts: [{ label: 'Vault → your wallet', lamports: amount }],
    warnings,
    instructions: [getWithdrawInstruction({ owner: ctx.owner, rules: ctx.addresses.rules, vault: ctx.addresses.vault, amount })],
  };
}

export function buildClose(ctx: OwnerContext, balances: { vault: bigint; rules: bigint }): ActionPlan {
  return {
    kind: 'close',
    label: 'Close vault',
    title: 'Close the vault',
    what: [
      'Sends everything in the vault to your wallet.',
      'Deletes your Rules account and returns its rent to you.',
      'The rules, the sellers, the agent key and the payment log are gone. Creating a vault again starts from an empty log.',
    ],
    amounts: [
      { label: 'Vault → your wallet (everything)', lamports: balances.vault },
      { label: 'Rules rent → your wallet', lamports: balances.rules },
    ],
    warnings: ['Closing deletes the vault’s settings and payment history for good. The agent can’t pay anything afterwards.'],
    instructions: [getCloseInstruction({ owner: ctx.owner, rules: ctx.addresses.rules, vault: ctx.addresses.vault })],
  };
}

// ---------- plain System Program transfers ----------

export function buildDeposit(ctx: OwnerContext, amount: bigint): ActionPlan {
  return {
    kind: 'deposit',
    label: `Deposit ${sol(amount)}`,
    title: 'Deposit into the vault',
    what: [
      'A plain SOL transfer (System Program) from your wallet to the vault address.',
      'The agent_wallet program isn’t called: anyone can send SOL to the vault.',
    ],
    amounts: [{ label: 'Your wallet → vault', lamports: amount }],
    warnings: amount === 0n ? ['The amount is 0: nothing would move.'] : [],
    instructions: [getTransferSolInstruction({ source: ctx.owner, destination: ctx.addresses.vault, amount })],
  };
}

export function buildFundAgent(ctx: OwnerContext, agent: Address, amount: bigint): ActionPlan {
  return {
    kind: 'fund_agent',
    label: `Fund agent ${sol(amount)}`,
    title: 'Send fee money to the agent',
    what: [
      `A plain SOL transfer (System Program) from your wallet to the agent key ${agent}.`,
      'The agent needs a little SOL to pay network fees. It spends vault money only through the program.',
    ],
    amounts: [{ label: 'Your wallet → agent key', lamports: amount }],
    warnings: amount === 0n ? ['The amount is 0: nothing would move.'] : [],
    instructions: [getTransferSolInstruction({ source: ctx.owner, destination: agent, amount })],
  };
}

// ---------- the account list for the confirmation panel ----------

export type AccountView = { address: Address; name: string; signer: boolean; writable: boolean };
export type InstructionView = { programAddress: Address; programName: string; accounts: AccountView[] };

export function accountNames(ctx: OwnerContext, agent: Address | null): Map<Address, string> {
  const names = new Map<Address, string>([
    [ctx.owner.address, 'You (owner, Phantom)'],
    [ctx.addresses.rules, 'Rules account (PDA)'],
    [ctx.addresses.vault, 'Vault (PDA)'],
    [SYSTEM_PROGRAM_ADDRESS, 'System Program'],
    [PROGRAM_ADDRESS, 'agent_wallet program'],
  ]);
  if (agent && !names.has(agent)) names.set(agent, 'Agent key');
  return names;
}

const PROGRAM_NAMES = new Map<Address, string>([
  [PROGRAM_ADDRESS, 'agent_wallet program'],
  [SYSTEM_PROGRAM_ADDRESS, 'System Program'],
  ['ComputeBudget111111111111111111111111111111' as Address, 'Compute Budget program (fee settings)'],
]);

/** Reads the roles straight from the instructions that will be signed, not from a hand-written list. */
export function describeInstructions(
  instructions: readonly Instruction[],
  names: ReadonlyMap<Address, string>,
): InstructionView[] {
  return instructions.map((ix) => ({
    programAddress: ix.programAddress,
    programName: PROGRAM_NAMES.get(ix.programAddress) ?? 'Unknown program',
    accounts: (ix.accounts ?? []).map((meta) => ({
      address: meta.address,
      name: names.get(meta.address) ?? 'Other account',
      signer: isSignerRole(meta.role),
      writable: isWritableRole(meta.role),
    })),
  }));
}

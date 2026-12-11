// The review → sign gate, shared by the page (App.tsx) and `npm run smoke`.
//
// 1. Re-read the chain, check it belongs to the wallet that will sign (ownerContextFor).
// 2. Plan the transaction with the sender's own planner, simulate it (reviewTransaction).
// 3. Sign only a reviewed message that passed, with the wallet connected now (signReviewed).
//
// The smoke test runs these exact functions against LiteSVM, so a gate that let a
// failing transaction through would fail the tests.
import type { Address, Instruction, TransactionSigner } from '@solana/kit';
import type { ActionPlan, OwnerContext } from './actions';
import type { OwnerData, VaultData } from './read';
import { preflightWithRpc, type PlannedMessage, type Preflight, type PreflightRpc } from './tx';
import type { RulesView } from './vault';

/** What a Review click builds from: the chain as just re-read, and the signer. */
export type Fresh = { data: VaultData; owner: OwnerData; ctx: OwnerContext };
export type PlanBuilder = (fresh: Fresh) => ActionPlan;

/** The owner context, only if the data read belongs to the wallet that will sign. */
export function ownerContextFor(data: VaultData | null, signer: TransactionSigner): Fresh {
  const owner = data?.owner;
  if (!data || !owner) throw new Error('No vault data yet. Wait for the page to read devnet.');
  if (owner.owner !== signer.address) {
    throw new Error('Phantom’s account changed since the last read. Review again once the page shows the new account.');
  }
  return { data, owner, ctx: { owner: signer, addresses: owner.addresses } };
}

/** The Rules account as just re-read, or a clear reason why there's none. */
export function currentRules(fresh: Fresh): RulesView {
  const r = fresh.owner.rules;
  if (r.status === 'ok') return r.rules;
  throw new Error(
    r.status === 'missing'
      ? 'Your vault no longer exists on devnet (closed elsewhere?). The page will show it at the next read.'
      : `Your Rules account can’t be read safely: ${r.reason}`,
  );
}

export type ReviewStage = 'ready' | 'refused';

/** The one rule for offering a sign button: this exact message passed its simulation. */
export function stageFor(preflight: Preflight): ReviewStage {
  return preflight.simulation.ok ? 'ready' : 'refused';
}

export type Reviewed = { message: PlannedMessage; preflight: Preflight; stage: ReviewStage };

export type Planner = { planTransaction: (instructions: Instruction[]) => Promise<PlannedMessage> };

/** Plan → simulate. Read-only: nothing is signed. */
export async function reviewTransaction(
  planner: Planner,
  rpc: PreflightRpc,
  instructions: Instruction[],
  owner: Address,
): Promise<Reviewed> {
  const message = await planner.planTransaction(instructions);
  if (message.feePayer.address !== owner) throw new Error('The planned fee payer isn’t the connected wallet. Review again.');
  const preflight = await preflightWithRpc(rpc, message);
  return { message, preflight, stage: stageFor(preflight) };
}

/** Signs (through `send`) only a reviewed message that passed, paid by the wallet connected now. */
export async function signReviewed<T>(
  reviewed: Reviewed,
  currentOwner: Address | null,
  send: (message: PlannedMessage) => Promise<T>,
): Promise<T> {
  if (reviewed.stage !== 'ready' || !reviewed.preflight.simulation.ok) {
    throw new Error('Not signed: this transaction didn’t pass its simulation.');
  }
  if (currentOwner === null || reviewed.message.feePayer.address !== currentOwner) {
    throw new Error('Not signed: Phantom’s account changed since this review. Review again.');
  }
  return await send(reviewed.message);
}

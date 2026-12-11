// Server-side renders of the page's own components, fed with real account data from the
// smoke test. No browser here, so this is how the smoke test checks that the read panel,
// the action forms and the confirmation panel render without throwing, and show the
// numbers the chain holds. (React escapes all text; nothing is injected as HTML.)
import { renderToString } from 'react-dom/server';
import type { ActionPlan, InstructionView } from '../src/chain/actions';
import type { Reviewed } from '../src/chain/flow';
import { Actions } from '../src/components/Actions';
import { ConfirmPanel, type ConfirmState } from '../src/components/ConfirmPanel';
import { ProgramBanner } from '../src/components/ProgramBanner';
import { ReadPanel } from '../src/components/ReadPanel';
import type { OwnerData, VaultData } from '../src/chain/read';

/** What the page shows for a connected owner: the banner, the read panel and the actions.
 *  `disabled` is what App passes: true until the program is deployed (or while a transaction is open). */
export function renderOwnerView(data: VaultData, owner: OwnerData, disabled = data.program.status !== 'ok'): string {
  return renderToString(
    <>
      <ProgramBanner data={data} />
      <ReadPanel data={data} owner={owner} />
      <Actions data={data} owner={owner} disabled={disabled} onReview={() => undefined} />
    </>,
  );
}

/** The panel after a review, with the stage the page's own gate (reviewTransaction) chose. */
export function renderConfirm(plan: ActionPlan, views: InstructionView[], reviewed: Reviewed): string {
  return renderConfirmState({ id: 1, plan, version: 'v1', views, preflight: reviewed.preflight, stage: reviewed.stage });
}

export function renderConfirmState(state: ConfirmState): string {
  return renderToString(<ConfirmPanel state={state} onSign={() => undefined} onClose={() => undefined} />);
}

/** Visible text only, with React's <!-- --> separators and tags removed. */
export function textOf(html: string): string {
  return html
    .replace(/<!-- -->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
}

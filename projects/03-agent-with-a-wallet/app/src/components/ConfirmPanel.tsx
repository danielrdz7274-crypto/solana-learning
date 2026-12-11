import type { Signature } from '@solana/kit';
import type { ActionPlan, InstructionView } from '../chain/actions';
import { explorerAddress, explorerTx, NETWORK_LABEL, PROGRAM_ADDRESS } from '../chain/config';
import { refusalHeadline, type DecodedError, type ExplainedError } from '../chain/errors';
import { formatLamports, short } from '../chain/sol';
import type { Preflight } from '../chain/tx';
import { Amount } from './Amount';

export type ConfirmStage =
  | 'reading' // re-reading devnet so the amounts are fresh
  | 'simulating'
  | 'ready'
  | 'refused'
  | 'prep-error'
  | 'signing'
  | 'sent' // confirmed
  | 'unconfirmed' // sent, but the confirmation was lost: still checking
  | 'landed-failed' // landed, refused on-chain: only the fee was charged
  | 'expired' // never landed: nothing moved
  | 'send-failed'; // stopped before anything was sent

export type ConfirmState = {
  id: number;
  plan: ActionPlan;
  version: 'v1' | 'v0';
  views: InstructionView[];
  stage: ConfirmStage;
  preflight?: Preflight;
  prepError?: string;
  signature?: Signature;
  sendError?: ExplainedError;
  onChainError?: DecodedError;
};

function ExplorerLink({ signature }: { signature: Signature }) {
  return (
    <>
      <p className="mono small">Signature: {signature}</p>
      <a href={explorerTx(signature)} target="_blank" rel="noreferrer">
        View on Explorer (devnet) ↗
      </a>
    </>
  );
}

export function ConfirmPanel({ state, onSign, onClose }: { state: ConfirmState; onSign: () => void; onClose: () => void }) {
  const { plan, preflight, stage } = state;
  const sim = preflight?.simulation;
  const callsProgram = state.views.some((v) => v.programAddress === PROGRAM_ADDRESS);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <div className="panel">
        <div className="panel-head">
          <h2 id="confirm-title">{plan.title}</h2>
          <span className="chip net">{NETWORK_LABEL}</span>
          <span className="chip">transaction {state.version}</span>
        </div>

        <h3>What this transaction does</h3>
        <ul className="what">
          {plan.what.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>

        {plan.amounts.length > 0 ? (
          <>
            <h3>Amounts</h3>
            <table className="amounts">
              <tbody>
                {plan.amounts.map((a, i) => (
                  <tr key={i}>
                    <td>{a.label}</td>
                    <td className="num">
                      <Amount lamports={a.lamports} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : null}

        <h3>Accounts it touches</h3>
        {state.views.map((ix, i) => (
          <div className="ix" key={i}>
            <p className="small">
              Instruction {i + 1}: <strong>{ix.programName}</strong>{' '}
              <a className="mono" href={explorerAddress(ix.programAddress)} target="_blank" rel="noreferrer">
                {ix.programAddress}
              </a>
            </p>
            {ix.accounts.length === 0 ? (
              <p className="small">No accounts (its settings are in the instruction data).</p>
            ) : (
              <table className="accounts">
                <tbody>
                  {ix.accounts.map((acc, j) => (
                    <tr key={j}>
                      <td>{acc.name}</td>
                      <td className="mono addr">{acc.address}</td>
                      <td className="roles">
                        {acc.signer ? <span className="role signer">signs</span> : null}
                        {acc.writable ? <span className="role writable">writable</span> : <span className="role">read-only</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ))}

        <h3>Network fee</h3>
        {preflight ? (
          <p>
            <Amount lamports={preflight.fee.lamports} />{' '}
            <span className="small">
              {preflight.fee.source === 'rpc'
                ? '· priced by the devnet RPC for this message'
                : `· estimate: ${preflight.signatures} signature × 5,000 lamports`}
              . Paid by you, the fee payer. Phantom may add a priority fee of its own on top: check its total.
            </span>
          </p>
        ) : (
          <p className="small">Calculating…</p>
        )}

        {plan.warnings.length > 0 ? (
          <div className={plan.kind === 'close' ? 'callout danger' : 'callout warn'}>
            {plan.warnings.map((w, i) => (
              <p key={i}>{w}</p>
            ))}
          </div>
        ) : null}

        <h3>Simulation (a dry run on devnet, nothing signed)</h3>
        {stage === 'reading' ? <p>Reading devnet again, so the amounts are fresh…</p> : null}
        {stage === 'simulating' ? <p>Simulating…</p> : null}
        {stage === 'prep-error' ? <p className="error">Not ready: {state.prepError}. Phantom was not asked to sign.</p> : null}
        {sim && !sim.ok ? (
          <div className="callout danger">
            <p>
              <strong>{refusalHeadline(sim.error)}</strong> Phantom was not asked to sign.
            </p>
            <p className="decoded">
              <span className="mono">{sim.error.name}</span>
              {sim.error.code !== undefined ? <span className="mono"> (error {sim.error.code})</span> : null}: {sim.error.message}
            </p>
            <p className="small">
              Source: {sim.error.source}
              {sim.error.instructionIndex !== undefined ? `, instruction ${sim.error.instructionIndex + 1}` : ''}.
            </p>
          </div>
        ) : null}
        {sim && sim.ok ? (
          <p className="ok">
            Passed
            {sim.unitsConsumed !== null ? ` · ${formatLamports(sim.unitsConsumed)} compute units` : ''}. Just before Phantom
            opens, it is simulated once more with a fresh blockhash; if that fails, Phantom isn’t asked.
          </p>
        ) : null}
        {sim && sim.logs.length > 0 ? (
          <details open={!sim.ok}>
            <summary>Program logs ({sim.logs.length} lines)</summary>
            <pre className="logs">{sim.logs.join('\n')}</pre>
          </details>
        ) : null}

        {stage === 'ready' || stage === 'signing' ? (
          <div className="note small">
            <p>
              Phantom shows the final transaction. It may add its own fee settings, so it won’t be byte-for-byte what was
              simulated here. Before you approve, check in Phantom: the network is <strong>devnet</strong>
              {callsProgram ? (
                <>
                  , the program is <strong className="mono">{short(PROGRAM_ADDRESS)}</strong> (agent_wallet)
                </>
              ) : null}
              , and the SOL amounts match this panel.
            </p>
            <p>
              A warning that the program is unknown or unverified is expected for a new devnet program. <strong>Reject in
              Phantom</strong> if it shows a different program ID, says the transaction will fail, shows Mainnet, or shows balance
              changes that don’t match this panel.
            </p>
          </div>
        ) : null}

        {stage === 'sent' && state.signature ? (
          <div className="callout ok-box">
            <p>
              <strong>Confirmed on devnet.</strong>
            </p>
            <ExplorerLink signature={state.signature} />
          </div>
        ) : null}
        {stage === 'unconfirmed' && state.signature ? (
          <div className="callout warn">
            <p>
              <strong>Sent, not confirmed yet.</strong> Phantom signed and the page sent it, but the confirmation didn’t arrive.
              It may still land. <strong>Check Explorer before trying again.</strong> This page asks devnet every few seconds
              until it lands or its blockhash expires (about a minute), and blocks the same action until then.
            </p>
            <ExplorerLink signature={state.signature} />
          </div>
        ) : null}
        {stage === 'landed-failed' && state.signature ? (
          <div className="callout danger">
            <p>
              <strong>Refused on-chain{state.onChainError ? `: ${state.onChainError.name}` : ''}.</strong>{' '}
              {state.onChainError ? `${state.onChainError.message}. ` : ''}It landed but was refused, so nothing moved. Only the
              network fee was charged.
            </p>
            <ExplorerLink signature={state.signature} />
          </div>
        ) : null}
        {stage === 'expired' && state.signature ? (
          <div className="callout danger">
            <p>
              <strong>It didn’t go through.</strong> Its blockhash expired before it landed, so nothing moved and no fee was
              charged. You can review it again.
            </p>
            <ExplorerLink signature={state.signature} />
          </div>
        ) : null}
        {stage === 'send-failed' && state.sendError ? (
          <div className="callout danger">
            <p>{state.sendError.text}</p>
            {state.sendError.logs.length > 0 ? (
              <details>
                <summary>Program logs ({state.sendError.logs.length} lines)</summary>
                <pre className="logs">{state.sendError.logs.join('\n')}</pre>
              </details>
            ) : null}
          </div>
        ) : null}

        <div className="panel-actions">
          {stage === 'ready' || stage === 'signing' ? (
            <button onClick={onSign} disabled={stage === 'signing'}>
              {stage === 'signing' ? 'Approve in Phantom…' : 'Sign in Phantom'}
            </button>
          ) : null}
          <button className="secondary" onClick={onClose}>
            {stage === 'sent' || stage === 'landed-failed' || stage === 'expired'
              ? 'Done'
              : stage === 'signing'
                ? 'Stop waiting'
                : stage === 'unconfirmed'
                  ? 'Close (keeps checking)'
                  : 'Cancel'}
          </button>
        </div>
        {stage === 'signing' ? (
          <p className="small">
            “Stop waiting” only stops this page waiting. If Phantom’s window is still open, press Reject there too.
          </p>
        ) : null}
      </div>
    </div>
  );
}

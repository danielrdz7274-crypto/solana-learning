import { explorerAddress, MAX_PAYMENTS_PER_WINDOW, MAX_SELLERS } from '../chain/config';
import { describeSeconds, formatLamports } from '../chain/sol';
import { spendable, summarizeWindow, type RulesView } from '../chain/vault';
import type { OwnerData, VaultData } from '../chain/read';
import { Amount } from './Amount';

function Addr({ address }: { address: string }) {
  return (
    <a className="mono" href={explorerAddress(address)} target="_blank" rel="noreferrer">
      {address}
    </a>
  );
}

const timeOf = (unixSeconds: bigint) => new Date(Number(unixSeconds) * 1000).toLocaleTimeString();

export function ReadPanel({ data, owner }: { data: VaultData; owner: OwnerData }) {
  const { rules } = owner;
  return (
    <section className="card">
      <h2>Your vault</h2>
      <dl className="addresses small">
        <dt>Rules account (PDA, seeds “rules” + your address)</dt>
        <dd>
          <Addr address={owner.addresses.rules} />
        </dd>
        <dt>Vault (PDA, seeds “vault” + your address)</dt>
        <dd>
          <Addr address={owner.addresses.vault} />
        </dd>
      </dl>

      {rules.status === 'missing' ? (
        <p className="empty">
          <strong>No vault yet for this wallet.</strong> Create one below.
          {owner.vaultExists ? ' (The vault address already holds some SOL; creating the vault keeps it.)' : ''}
        </p>
      ) : rules.status === 'invalid' ? (
        <p className="error">The account at your Rules address isn’t a valid Rules account: {rules.reason}.</p>
      ) : (
        <VaultFigures data={data} owner={owner} rules={rules.rules} />
      )}
    </section>
  );
}

function VaultFigures({ data, owner, rules }: { data: VaultData; owner: OwnerData; rules: RulesView }) {
  const free = spendable(owner.vaultBalance, data.rentFloor);
  const log = data.chainTime === null ? null : summarizeWindow(rules.payments, rules.windowSeconds, data.chainTime);
  const left = log ? (rules.dailyCap > log.spent ? rules.dailyCap - log.spent : 0n) : null;
  return (
    <>
      <div className="status-row">
        <span className={rules.paused ? 'chip paused' : 'chip active'}>{rules.paused ? 'PAUSED' : 'ACTIVE'}</span>
        <span className="small">{rules.paused ? 'Payments are refused. Withdraw still works.' : 'The agent can pay, inside the rules.'}</span>
      </div>

      <div className="figures">
        <div className="figure">
          <div className="label">Vault balance</div>
          <Amount big lamports={owner.vaultBalance} />
        </div>
        <div className="figure">
          <div className="label">Spendable (balance − rent minimum {formatLamports(data.rentFloor)} lamports)</div>
          <Amount big lamports={free} />
        </div>
        <div className="figure">
          <div className="label">Spent in the current window</div>
          {log ? <Amount big lamports={log.spent} /> : <p className="small">Chain clock unavailable</p>}
          {left !== null ? (
            <div className="small">
              of the daily cap · <Amount lamports={left} /> left
            </div>
          ) : null}
        </div>
      </div>

      <div className="figures">
        <div className="figure">
          <div className="label">Per-payment cap</div>
          <Amount big lamports={rules.perPaymentCap} />
        </div>
        <div className="figure">
          <div className="label">Daily cap (per window)</div>
          <Amount big lamports={rules.dailyCap} />
        </div>
        <div className="figure">
          <div className="label">Window length</div>
          <span className="amount big">
            <span className="sol">{describeSeconds(rules.windowSeconds)}</span>
            <span className="lamports">{formatLamports(rules.windowSeconds)} seconds, rolling</span>
          </span>
        </div>
      </div>

      {log && data.chainTime !== null ? (
        <div className="window-log">
          <p className="small">
            <strong>Spent in window</strong> is computed in this page from the payment log stored in your Rules account,
            with the program’s own rule (a payment counts while now − its time &lt; {rules.windowSeconds.toString()} s), at the
            chain clock {timeOf(data.chainTime)}. Log slots in use: {log.usedSlots} of {MAX_PAYMENTS_PER_WINDOW}
            {log.staleSlots > 0 ? ` (plus ${log.staleSlots} expired, freed at the next payment)` : ''}.
          </p>
          {log.entries.length > 0 ? (
            <table className="payments">
              <thead>
                <tr>
                  <th>Paid at (chain time)</th>
                  <th className="num">Amount</th>
                  <th className="num">Stops counting in</th>
                </tr>
              </thead>
              <tbody>
                {log.entries.map((e) => (
                  <tr key={e.slot}>
                    <td>
                      {timeOf(e.timestamp)}
                      {e.future ? ' (ahead of the chain clock: still counts)' : ''}
                    </td>
                    <td className="num">
                      <Amount lamports={e.amount} />
                    </td>
                    <td className="num">{e.expiresInSeconds.toString()} s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="small">No payment counts right now.</p>
          )}
        </div>
      ) : null}

      <h3>Agent</h3>
      {rules.agent ? (
        <p>
          <Addr address={rules.agent} />
          <br />
          <span className="small">
            Fee money in the agent key: {owner.agentBalance === null ? '…' : <Amount lamports={owner.agentBalance} />}
          </span>
        </p>
      ) : (
        <p className="small">None. Nobody can pay from the vault.</p>
      )}

      <h3>
        Approved sellers ({rules.sellers.length} of {MAX_SELLERS})
      </h3>
      {rules.sellers.length === 0 ? (
        <p className="small">None yet. The agent can’t pay anyone.</p>
      ) : (
        <ol className="sellers">
          {rules.sellers.map((s) => (
            <li key={s}>
              <Addr address={s} />
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

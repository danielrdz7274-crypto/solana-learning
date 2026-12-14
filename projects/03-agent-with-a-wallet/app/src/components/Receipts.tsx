import { explorerTx } from '../chain/config';
import { short } from '../chain/sol';
import type { Receipt } from '../receipts';

const STATUS_TEXT: Record<Receipt['status'], string | null> = {
  confirmed: null,
  unconfirmed: 'Sent, not confirmed yet: checking devnet… (check Explorer before sending it again)',
  failed: 'Refused on-chain: nothing moved, only the network fee was charged',
  expired: 'Didn’t go through (expired before it landed): nothing moved',
  unknown: 'Not confirmed, and the page stopped checking: open it on Explorer to see what happened',
};

export function Receipts({ receipts, onClear }: { receipts: Receipt[]; onClear: () => void }) {
  return (
    <section className="card">
      <h2>Receipts</h2>
      {receipts.length === 0 ? (
        <p className="small">None yet. Every transaction you sign here shows up with its Explorer link (saved in this browser only).</p>
      ) : (
        <>
          <ul className="receipts">
            {receipts.map((r) => (
              <li key={r.signature}>
                <span className="small">
                  {new Date(r.at).toLocaleString()} · <strong>{r.action}</strong>
                  {STATUS_TEXT[r.status] ? <span className={r.status === 'unconfirmed' || r.status === 'unknown' ? 'field-warn' : 'field-error'}> · {STATUS_TEXT[r.status]}</span> : null}
                  {r.note ? <span className="mono"> ({r.note})</span> : null}
                </span>
                <br />
                <a className="mono small" href={explorerTx(r.signature)} target="_blank" rel="noreferrer">
                  {short(r.signature)} ↗ View on Explorer (devnet)
                </a>
              </li>
            ))}
          </ul>
          <button className="link" onClick={onClear}>
            Clear this list (doesn’t touch the chain)
          </button>
        </>
      )}
    </section>
  );
}

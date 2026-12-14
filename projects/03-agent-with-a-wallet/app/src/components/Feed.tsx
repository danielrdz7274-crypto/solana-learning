import type { Address } from '@solana/kit';
import { explorerAddress, explorerTx } from '../chain/config';
import { describeEntry, type FeedEntry } from '../chain/feed';
import { short } from '../chain/sol';
import type { VaultAddresses } from '../chain/vault';
import { useFeed, useSellerNames } from '../useFeed';

const BADGE: Record<FeedEntry['status'], string> = {
  paid: '✅ Paid',
  refused: '❌ Refused',
  failed: '⚠️ Failed',
  'not-run': '⚠️ Not done',
  done: '',
};

function badge(e: FeedEntry): string {
  if (e.status !== 'done') return BADGE[e.status];
  return e.kind === 'deposit' ? '⬇️ Deposit' : e.kind === 'owner' ? '👤 Owner' : e.kind === 'unreadable' ? '❔ Unread' : '• Other';
}

const MAX_SHOWN = 60;

/**
 * The live feed: what devnet says happened to this vault, newest first. It never reads
 * anything from the agent: the agent could lie, devnet can't.
 */
export function Feed({ owner, addresses, agent, onNew }: { owner: Address; addresses: VaultAddresses; agent: Address | null; onNew: () => void }) {
  const feed = useFeed(owner, addresses, onNew);
  const names = useSellerNames();

  // A seller's name is only what it calls itself: always shown with its real address.
  const label = (x: Address) => {
    if (x === owner) return 'You (owner)';
    if (x === agent) return 'Agent';
    const name = names.get(x);
    return name ? `${name} · ${short(x)}` : short(x);
  };
  const time = (e: FeedEntry) => (e.blockTime === null ? '' : new Date(Number(e.blockTime) * 1000).toLocaleTimeString());
  const shown = feed.entries.slice(0, MAX_SHOWN);

  return (
    <section className="card">
      <h2>Live feed</h2>
      <p className="small">
        Every payment request and owner action on this vault, read <strong>from devnet</strong> every few seconds, not from the agent.
        Refused requests are here too: they land on-chain, move nothing, and cost only the network fee.
        Recent activity only (the newest 40 transactions on each account); older history is on Explorer.
      </p>
      <div className="refresh-row">
        {feed.since === null ? (
          <button className="secondary" onClick={feed.showFromNow}>
            Show only new activity from now
          </button>
        ) : (
          <span className="small">
            Showing activity since {new Date(feed.since * 1000).toLocaleTimeString()}.{' '}
            <button className="link" onClick={feed.showAll}>
              Show everything
            </button>
          </span>
        )}
        <span className="small">
          {feed.readAt ? `Last read ${feed.readAt.toLocaleTimeString()}` : 'Reading devnet…'}
          {feed.waiting > 0 ? ` · reading ${feed.waiting} older transaction${feed.waiting === 1 ? '' : 's'}…` : ''}
        </span>
      </div>
      {feed.error ? <p className="field-warn">{feed.error}</p> : null}
      {shown.length === 0 ? (
        <p className="small">{feed.readAt ? `Nothing yet${feed.since === null ? '' : ' since then'}.` : ''}</p>
      ) : (
        <ul className="feed">
          {shown.map((e) => (
            <li key={e.id} className={`feed-item ${e.status}${feed.isFresh(e) ? ' fresh' : ''}`}>
              <span className={`feed-badge ${e.status} ${e.kind}`}>{badge(e)}</span>
              <span className="feed-text">
                {describeEntry(e, label)}
                <br />
                <span className="small">
                  {time(e)} ·{' '}
                  <a className="mono" href={explorerTx(e.signature)} target="_blank" rel="noreferrer">
                    {short(e.signature)} ↗ Explorer
                  </a>
                  {e.checked === false ? <span className="field-warn"> · the balance changes don’t match this payment: check Explorer</span> : null}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {feed.entries.length > MAX_SHOWN ? <p className="small">Showing the newest {MAX_SHOWN} of {feed.entries.length}.</p> : null}
      {names.size > 0 ? (
        <p className="small">
          Seller names are what the local sellers call themselves in their listings, so each one is shown with its address:{' '}
          {[...names].map(([addr, name], i) => (
            <span key={addr}>
              {i > 0 ? ' · ' : ''}
              {name}{' '}
              <a className="mono" href={explorerAddress(addr)} target="_blank" rel="noreferrer">
                {short(addr)}
              </a>
            </span>
          ))}
        </p>
      ) : null}
    </section>
  );
}

// The live feed's data: devnet asked every 8 s while the tab is visible (FEED_POLL_MS).
// Each transaction is read once and kept, so a poll is two small calls plus one per new
// transaction. "Show only new activity" hides everything before a moment, saved per owner
// in this browser.
import { useCallback, useEffect, useRef, useState } from 'react';
import { isAddress, type Address } from '@solana/kit';
import { FEED_POLL_MS, LOCAL_SELLER_URLS } from './chain/config';
import { isRateLimited, newFeedCache, readFeed, type FeedEntry } from './chain/feed';
import type { VaultAddresses } from './chain/vault';
import { rpc } from './wallet';

const sinceKey = (owner: Address) => `agent-wallet:feed-since:${owner}`;

/** How long a new line stays highlighted (matches the feed-flash animation in styles.css). */
const FRESH_MS = 3_000;

function loadSince(owner: Address): number | null {
  const raw = localStorage.getItem(sinceKey(owner));
  const n = raw === null ? NaN : Number(raw);
  return Number.isFinite(n) ? n : null;
}

export type FeedState = { entries: FeedEntry[]; waiting: number; error: string | null; readAt: Date | null };

/** One owner per hook: the Feed component is keyed by owner, so a new owner starts fresh. */
export function useFeed(owner: Address, addresses: VaultAddresses, onNew: () => void) {
  const [state, setState] = useState<FeedState>({ entries: [], waiting: 0, error: null, readAt: null });
  const [since, setSince] = useState<number | null>(() => loadSince(owner));
  const cache = useRef(newFeedCache());
  const busy = useRef(false);
  const again = useRef(false);
  const sinceRef = useRef(since);
  sinceRef.current = since;
  const onNewRef = useRef(onNew);
  onNewRef.current = onNew;
  const addressesRef = useRef(addresses);
  addressesRef.current = addresses;
  // The newest slot seen so far: only something newer counts as new activity (not older
  // history filling in, and not "Show everything" bringing old lines back).
  const newest = useRef<bigint | null>(null);
  // Lines to highlight, and until when. Only lines that land after the page opened.
  const known = useRef<Set<string> | null>(null);
  const freshUntil = useRef(new Map<string, number>());
  const openedAt = useRef(Math.floor(Date.now() / 1000) - 30);

  const poll = useCallback(async (): Promise<void> => {
    if (busy.current) {
      again.current = true; // e.g. the filter changed mid-read: read again once this one ends
      return;
    }
    busy.current = true;
    const asked = sinceRef.current;
    try {
      const read = await readFeed(rpc, addressesRef.current, cache.current, asked, { limit: 40, maxReads: 6, gapMs: 250 });
      if (asked !== sinceRef.current) {
        again.current = true; // read with an old filter: don't show it
        return;
      }
      const now = Date.now();
      if (known.current) {
        for (const e of read.entries) {
          if (!known.current.has(e.id) && e.blockTime !== null && Number(e.blockTime) >= openedAt.current) freshUntil.current.set(e.id, now + FRESH_MS);
        }
      }
      known.current ??= new Set();
      for (const e of read.entries) known.current.add(e.id);
      setState({ entries: read.entries, waiting: read.waiting, error: null, readAt: new Date() });
      const top = read.entries.length > 0 ? read.entries[0].slot : null;
      if (top !== null && (newest.current === null || top > newest.current)) {
        if (newest.current !== null) onNewRef.current();
        newest.current = top;
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setState((s) => ({ ...s, error: isRateLimited(e) ? 'Devnet is rate-limiting this page: the feed tries again in a few seconds.' : `Couldn’t read devnet: ${message}` }));
    } finally {
      busy.current = false;
      if (again.current) {
        again.current = false;
        void poll();
      }
    }
  }, []);

  useEffect(() => {
    void poll();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void poll();
    }, FEED_POLL_MS);
    return () => clearInterval(timer);
  }, [poll, since]);

  const showFromNow = useCallback(() => {
    const now = Math.floor(Date.now() / 1000);
    localStorage.setItem(sinceKey(owner), String(now));
    setSince(now);
  }, [owner]);

  const showAll = useCallback(() => {
    localStorage.removeItem(sinceKey(owner));
    setSince(null);
  }, [owner]);

  const isFresh = (e: FeedEntry) => (freshUntil.current.get(e.id) ?? 0) > Date.now();

  return { ...state, since, showFromNow, showAll, isFresh };
}

/** Labels the feed itself uses: a seller may not borrow them. */
const RESERVED_NAMES = ['you (owner)', 'owner', 'agent'];

/**
 * Names for the local demo sellers, from their own /listing (seller name + pay_to). Asked
 * again every 30 s until they answer, since they may start after the page. Only on a page
 * served from this computer: elsewhere, browsers would ask visitors for local-network access.
 *
 * A name is only what the seller calls itself, so the feed shows it next to the seller's
 * real address, never alone. Names that copy the feed's own labels, or that two sellers
 * both claim, are dropped.
 */
export function useSellerNames(): Map<Address, string> {
  const [names, setNames] = useState<Map<Address, string>>(new Map());
  useEffect(() => {
    if (!['localhost', '127.0.0.1'].includes(window.location.hostname)) return;
    let stopped = false;
    const ask = async () => {
      const claims: [Address, string][] = [];
      await Promise.all(
        LOCAL_SELLER_URLS.map(async (url) => {
          try {
            const r = await fetch(`${url}/listing`, { signal: AbortSignal.timeout(2_000) });
            const body = (await r.json()) as { seller?: unknown; pay_to?: unknown };
            if (typeof body.seller !== 'string' || typeof body.pay_to !== 'string' || !isAddress(body.pay_to)) return;
            const name = body.seller.trim().slice(0, 40);
            if (name && !RESERVED_NAMES.includes(name.toLowerCase())) claims.push([body.pay_to, name]);
          } catch {
            // not running: addresses only
          }
        }),
      );
      const count = (n: string) => claims.filter(([, m]) => m.toLowerCase() === n.toLowerCase()).length;
      const found = new Map(claims.filter(([, n]) => count(n) === 1));
      if (!stopped && found.size > 0) setNames(found);
      return claims.length === LOCAL_SELLER_URLS.length;
    };
    let timer: ReturnType<typeof setInterval> | undefined;
    void ask().then((all) => {
      if (!all && !stopped) timer = setInterval(() => void ask().then((done) => done && clearInterval(timer)), 30_000);
    });
    return () => {
      stopped = true;
      if (timer) clearInterval(timer);
    };
  }, []);
  return names;
}

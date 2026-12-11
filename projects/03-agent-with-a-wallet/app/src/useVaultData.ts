// The read panel's data, refreshed on demand, after every transaction, and every 20 s
// while the tab is visible (public devnet RPC rate-limits, so never faster).
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Address } from '@solana/kit';
import { POLL_INTERVAL_MS } from './chain/config';
import { loadVaultData, type VaultData } from './chain/read';
import { rpc } from './wallet';

export type { OwnerData, VaultData } from './chain/read';

export function useVaultData(owner: Address | null, holdPolling: boolean) {
  const [data, setData] = useState<VaultData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const latest = useRef(0);

  // Returns what it read (null if the read failed), so a Review can plan from fresh numbers.
  const refresh = useCallback(async (): Promise<VaultData | null> => {
    const id = ++latest.current;
    setLoading(true);
    try {
      const next = await loadVaultData(rpc, owner);
      if (id === latest.current) {
        setData(next);
        setError(null);
      }
      return next;
    } catch (e) {
      if (id === latest.current) setError(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, [owner]);

  useEffect(() => {
    setData((d) => (d && d.owner?.owner !== owner ? { ...d, owner: null } : d));
    void refresh();
  }, [refresh, owner]);

  useEffect(() => {
    if (holdPolling) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [refresh, holdPolling]);

  return { data, error, loading, refresh };
}

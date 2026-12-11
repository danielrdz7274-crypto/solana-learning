import type { VaultData } from '../chain/read';

/** Shown until the program account exists on devnet and is executable. */
export function ProgramBanner({ data }: { data: VaultData | null }) {
  if (!data) return <p className="banner info">Checking the program on devnet…</p>;
  const p = data.program;
  if (p.status === 'ok') return null;
  return (
    <div className="banner danger" role="status">
      <strong>{p.status === 'missing' ? 'Program not deployed on devnet.' : 'The program account exists but isn’t executable.'}</strong>{' '}
      Nothing can be sent until it is: the action buttons are off. This page checks again every 20 s.
    </div>
  );
}

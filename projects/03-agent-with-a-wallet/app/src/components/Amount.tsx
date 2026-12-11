import { formatLamports, formatSol } from '../chain/sol';

/** SOL, with the exact lamports next to it. */
export function Amount({ lamports, big }: { lamports: bigint; big?: boolean }) {
  return big ? (
    <span className="amount big">
      <span className="sol">{formatSol(lamports)}</span> <span className="unit">SOL</span>
      <span className="lamports">{formatLamports(lamports)} lamports</span>
    </span>
  ) : (
    <span className="amount">
      {formatSol(lamports)} SOL <span className="lamports-inline">({formatLamports(lamports)} lamports)</span>
    </span>
  );
}

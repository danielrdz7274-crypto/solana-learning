import { useId } from 'react';
import type { Address } from '@solana/kit';
import { formatLamports, parseAddress, parseSol, parseWindowSeconds, windowWarning, describeSeconds, type Parsed } from '../chain/sol';

export function SolField({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  const id = useId();
  const parsed = parseSol(value);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input-row">
        <input id={id} inputMode="decimal" autoComplete="off" spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)} placeholder="0.01" />
        <span className="unit">SOL</span>
      </div>
      {parsed.ok ? (
        <p className="small">= {formatLamports(parsed.value)} lamports{hint ? ` · ${hint}` : ''}</p>
      ) : (
        <p className="field-error">{parsed.error}</p>
      )}
    </div>
  );
}

export function WindowField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const id = useId();
  const parsed = parseWindowSeconds(value);
  const warning = parsed.ok ? windowWarning(parsed.value) : null;
  return (
    <div className="field">
      <label htmlFor={id}>Window length (seconds)</label>
      <div className="input-row">
        <input id={id} inputMode="numeric" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
        <span className="unit">s</span>
      </div>
      <div className="presets">
        {[
          ['2 min (demo)', '120'],
          ['1 hour', '3600'],
          ['1 day', '86400'],
        ].map(([label, v]) => (
          <button type="button" key={v} className="chip-button" onClick={() => onChange(v)}>
            {label}
          </button>
        ))}
      </div>
      {!parsed.ok ? (
        <p className="field-error">{parsed.error}</p>
      ) : warning ? (
        <p className="field-warn">{warning}</p>
      ) : (
        <p className="small">= {describeSeconds(parsed.value)}</p>
      )}
    </div>
  );
}

export function AddressField({
  label,
  value,
  onChange,
  optional,
  placeholder,
  parse = parseAddress,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  optional?: boolean;
  placeholder?: string;
  /** e.g. parseAgentKey, which also refuses addresses that can't sign. */
  parse?: (input: string) => Parsed<Address>;
}) {
  const id = useId();
  const empty = value.trim() === '';
  const parsed = parse(value);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="mono"
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? 'Base58 address'}
      />
      {empty && optional ? null : !parsed.ok ? (
        <p className="field-error">{parsed.error}</p>
      ) : (
        <p className="small">
          Compare with your key: starts <strong className="mono">{parsed.value.slice(0, 4)}</strong>, ends{' '}
          <strong className="mono">{parsed.value.slice(-4)}</strong>
        </p>
      )}
    </div>
  );
}

// One clear control per owner action. Each "Review" captures the form's inputs once and
// hands the page a builder. The page re-reads devnet, builds the exact transaction from
// those fresh numbers, and simulates it before Phantom is asked to sign anything.
import { useEffect, useState } from 'react';
import { isOffCurveAddress, type Address } from '@solana/kit';
import {
  buildClose,
  buildDeposit,
  buildFundAgent,
  buildInitialize,
  buildSetAgent,
  buildSetPaused,
  buildSetRules,
  buildSetSellers,
  buildWithdraw,
} from '../chain/actions';
import { MAX_SELLERS } from '../chain/config';
import { currentRules, type PlanBuilder } from '../chain/flow';
import { formatSol, parseAddress, parseAgentKey, parseSol, parseWindowSeconds } from '../chain/sol';
import { spendable, type RulesView } from '../chain/vault';
import type { OwnerData, VaultData } from '../chain/read';
import { Amount } from './Amount';
import { AddressField, SolField, WindowField } from './inputs';

type Props = {
  data: VaultData;
  owner: OwnerData;
  disabled: boolean; // program not deployed, or a transaction is in progress
  onReview: (build: PlanBuilder) => void;
};

export function Actions(props: Props) {
  const { owner } = props;
  if (owner.rules.status === 'invalid') {
    return (
      <section className="card">
        <h2>Actions</h2>
        <p className="error">Actions are off: the Rules account at your address couldn’t be read safely.</p>
      </section>
    );
  }
  if (owner.rules.status === 'missing') {
    return (
      <section className="card">
        <h2>Create your vault</h2>
        <CreateVault {...props} />
      </section>
    );
  }
  const rules = owner.rules.rules;
  return (
    <section className="card">
      <h2>Actions</h2>
      <div className="action-grid">
        <Deposit {...props} />
        <PauseToggle {...props} rules={rules} />
        <Withdraw {...props} />
        <SetRules {...props} rules={rules} />
        <Agent {...props} rules={rules} />
        <FundAgent {...props} rules={rules} />
        <Sellers {...props} rules={rules} />
        <CloseVault {...props} />
      </div>
    </section>
  );
}

function ReviewButton({ disabled, onClick, children }: { disabled: boolean; onClick: () => void; children?: string }) {
  return (
    <button onClick={onClick} disabled={disabled}>
      {children ?? 'Review'}
    </button>
  );
}

function CreateVault({ disabled, onReview }: Props) {
  const [agent, setAgent] = useState('');
  const [perPayment, setPerPayment] = useState('0.01');
  const [daily, setDaily] = useState('0.03');
  const [windowText, setWindowText] = useState('86400');
  const agentParsed = agent.trim() === '' ? null : parseAgentKey(agent);
  const p = parseSol(perPayment);
  const d = parseSol(daily);
  const w = parseWindowSeconds(windowText);
  const valid = p.ok && d.ok && w.ok && (agentParsed === null || agentParsed.ok);
  return (
    <>
      <p className="small">
        Creates your Rules account and tops the vault up to its rent minimum. One vault per wallet. Caps are in SOL, not
        dollars.
      </p>
      <AddressField label="Agent key (optional, you can set it later)" value={agent} onChange={setAgent} optional parse={parseAgentKey} />
      <div className="field-grid">
        <SolField label="Per-payment cap" value={perPayment} onChange={setPerPayment} />
        <SolField label="Daily cap (per window)" value={daily} onChange={setDaily} />
      </div>
      <WindowField value={windowText} onChange={setWindowText} />
      <ReviewButton
        disabled={disabled || !valid}
        onClick={() => {
          if (!p.ok || !d.ok || !w.ok || (agentParsed !== null && !agentParsed.ok)) return;
          const args = { agent: agentParsed ? agentParsed.value : null, perPaymentCap: p.value, dailyCap: d.value, windowSeconds: w.value };
          onReview((f) =>
            buildInitialize(f.ctx, args, { rulesRent: f.data.rulesRent, vaultFloor: f.data.rentFloor, vaultBalance: f.owner.vaultBalance }),
          );
        }}
      >
        Review: create vault
      </ReviewButton>
    </>
  );
}

function Deposit({ disabled, onReview }: Props) {
  const [amount, setAmount] = useState('');
  const a = parseSol(amount);
  return (
    <div className="action">
      <h3>Deposit</h3>
      <p className="small">Send SOL from your wallet into the vault (a plain transfer).</p>
      <SolField label="Amount" value={amount} onChange={setAmount} />
      <ReviewButton disabled={disabled || !a.ok || a.value === 0n} onClick={() => a.ok && onReview((f) => buildDeposit(f.ctx, a.value))} />
    </div>
  );
}

function PauseToggle({ disabled, onReview, rules }: Props & { rules: RulesView }) {
  return (
    <div className="action">
      <h3>{rules.paused ? 'Unpause' : 'Pause'}</h3>
      <p className="small">
        {rules.paused
          ? 'Payments are off. Turn them back on, inside the same rules.'
          : 'Stop all payments at once, e.g. if the agent key leaks. Withdraw keeps working.'}
      </p>
      <ReviewButton disabled={disabled} onClick={() => onReview((f) => buildSetPaused(f.ctx, !rules.paused))}>
        {rules.paused ? 'Review: unpause' : 'Review: pause'}
      </ReviewButton>
    </div>
  );
}

function Withdraw({ data, owner, disabled, onReview }: Props) {
  const [amount, setAmount] = useState('');
  const a = parseSol(amount);
  const max = spendable(owner.vaultBalance, data.rentFloor);
  return (
    <div className="action">
      <h3>Withdraw</h3>
      <p className="small">
        Take SOL back from the vault. Up to <Amount lamports={max} /> (the vault keeps its rent minimum).{' '}
        <button type="button" className="link" onClick={() => setAmount(formatSol(max).replace(/,/g, ''))}>
          Use max
        </button>
      </p>
      <SolField label="Amount" value={amount} onChange={setAmount} />
      <ReviewButton
        disabled={disabled || !a.ok}
        onClick={() => a.ok && onReview((f) => buildWithdraw(f.ctx, a.value, { balance: f.owner.vaultBalance, rentFloor: f.data.rentFloor }))}
      />
    </div>
  );
}

function SetRules({ disabled, onReview, rules }: Props & { rules: RulesView }) {
  // The fields follow the chain until the owner edits one. If the chain changes under an
  // edit, the form says so instead of overwriting what was typed.
  const chain = [formatSol(rules.perPaymentCap).replace(/,/g, ''), formatSol(rules.dailyCap).replace(/,/g, ''), rules.windowSeconds.toString()];
  const chainKey = chain.join('|');
  const [base, setBase] = useState(chainKey); // the on-chain values the fields started from
  const [perPayment, setPerPayment] = useState(chain[0]);
  const [daily, setDaily] = useState(chain[1]);
  const [windowText, setWindowText] = useState(chain[2]);
  const edited = [perPayment, daily, windowText].join('|') !== base;
  const p = parseSol(perPayment);
  const d = parseSol(daily);
  const w = parseWindowSeconds(windowText);
  // Fields that already hold the on-chain values (e.g. right after the owner's own set_rules
  // confirmed) are not an edit in progress: compared as numbers, so "0.010" equals "0.01".
  const matchesChain =
    p.ok && d.ok && w.ok && p.value === rules.perPaymentCap && d.value === rules.dailyCap && w.value === rules.windowSeconds;
  const reset = () => {
    const [pp, dd, ww] = chainKey.split('|');
    setPerPayment(pp);
    setDaily(dd);
    setWindowText(ww);
    setBase(chainKey);
  };
  useEffect(() => {
    if (!edited || matchesChain) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chainKey]);
  return (
    <div className="action wide">
      <h3>Spending rules</h3>
      <p className="small">Change the caps or the window. What was already spent keeps counting.</p>
      {edited && base !== chainKey && !matchesChain ? (
        <p className="field-warn">
          The on-chain rules changed while you were editing (now {chain[0]} / {chain[1]} SOL per {chain[2]} s).{' '}
          <button type="button" className="link" onClick={reset}>
            Reset to on-chain
          </button>
        </p>
      ) : null}
      <div className="field-grid">
        <SolField label="Per-payment cap" value={perPayment} onChange={setPerPayment} />
        <SolField label="Daily cap (per window)" value={daily} onChange={setDaily} />
      </div>
      <WindowField value={windowText} onChange={setWindowText} />
      <ReviewButton
        disabled={disabled || !p.ok || !d.ok || !w.ok}
        onClick={() =>
          p.ok && d.ok && w.ok &&
          onReview((f) => buildSetRules(f.ctx, { perPaymentCap: p.value, dailyCap: d.value, windowSeconds: w.value }, currentRules(f)))
        }
      >
        Review: set rules
      </ReviewButton>
    </div>
  );
}

function Agent({ disabled, onReview, rules }: Props & { rules: RulesView }) {
  const [agent, setAgent] = useState('');
  const a = parseAgentKey(agent);
  return (
    <div className="action">
      <h3>Agent key</h3>
      <p className="small">The only key that can ask the vault to pay. Swap it at once if it leaks.</p>
      <AddressField label="New agent key" value={agent} onChange={setAgent} parse={parseAgentKey} />
      <div className="button-row">
        <ReviewButton disabled={disabled || !a.ok} onClick={() => a.ok && onReview((f) => buildSetAgent(f.ctx, a.value, currentRules(f)))}>
          Review: set agent
        </ReviewButton>
        <button className="secondary" disabled={disabled || rules.agent === null} onClick={() => onReview((f) => buildSetAgent(f.ctx, null, currentRules(f)))}>
          Review: remove agent
        </button>
      </div>
    </div>
  );
}

function FundAgent({ owner, disabled, onReview, rules }: Props & { rules: RulesView }) {
  const [amount, setAmount] = useState('0.01');
  const a = parseSol(amount);
  const agent = rules.agent;
  const cantSign = agent !== null && isOffCurveAddress(agent);
  return (
    <div className="action">
      <h3>Fund the agent</h3>
      <p className="small">
        {cantSign ? (
          'The agent key on-chain can’t sign (it has no private key), so SOL sent to it would be stuck. Set a real agent key first.'
        ) : agent ? (
          <>
            Send fee money to the agent key (it holds{' '}
            {owner.agentBalance === null ? '…' : <Amount lamports={owner.agentBalance} />}). A plain transfer.
          </>
        ) : (
          'Set an agent key first.'
        )}
      </p>
      <SolField label="Amount" value={amount} onChange={setAmount} />
      <ReviewButton
        disabled={disabled || agent === null || cantSign || !a.ok || a.value === 0n}
        onClick={() =>
          agent &&
          a.ok &&
          onReview((f) => {
            // Pay the agent the chain names now, and only if it's the one this form showed.
            const now = currentRules(f).agent;
            if (now !== agent) throw new Error('The agent key changed on-chain since the page last read it. Check it, then review again');
            return buildFundAgent(f.ctx, now, a.value);
          })
        }
      />
    </div>
  );
}

function Sellers({ disabled, onReview, rules }: Props & { rules: RulesView }) {
  const [rows, setRows] = useState<string[]>(() => [...rules.sellers]);
  // Start again from the chain's list whenever it changes (e.g. after a confirmed set_sellers).
  const onChain = rules.sellers.join(',');
  useEffect(() => setRows(onChain === '' ? [] : onChain.split(',')), [onChain]);

  const parsed = rows.map(parseAddress);
  const allValid = parsed.every((p) => p.ok);
  const addresses = parsed.flatMap((p) => (p.ok ? [p.value] : [])) as Address[];
  const duplicates = new Set(addresses).size !== addresses.length;
  return (
    <div className="action wide">
      <h3>
        Approved sellers ({rows.length} of {MAX_SELLERS})
      </h3>
      <p className="small">The only addresses the vault can pay. This replaces the whole list.</p>
      {rows.map((value, i) => (
        <div className="seller-row" key={i}>
          <AddressField
            label={`Seller ${i + 1}`}
            value={value}
            onChange={(v) => setRows((r) => r.map((x, j) => (j === i ? v : x)))}
          />
          <button type="button" className="secondary small-button" onClick={() => setRows((r) => r.filter((_, j) => j !== i))}>
            Remove
          </button>
        </div>
      ))}
      {duplicates ? <p className="field-warn">The same address is listed twice (the program refuses duplicates).</p> : null}
      <div className="button-row">
        <button type="button" className="secondary" disabled={rows.length >= MAX_SELLERS} onClick={() => setRows((r) => [...r, ''])}>
          + Add seller
        </button>
        <ReviewButton disabled={disabled || !allValid} onClick={() => allValid && onReview((f) => buildSetSellers(f.ctx, addresses, currentRules(f)))}>
          Review: set sellers
        </ReviewButton>
      </div>
    </div>
  );
}

function CloseVault({ owner, disabled, onReview }: Props) {
  const [understood, setUnderstood] = useState(false);
  return (
    <div className="action wide danger-zone">
      <h3>Close the vault</h3>
      <p className="small">
        Returns <strong>all</strong> the vault’s SOL (<Amount lamports={owner.vaultBalance} />) and the Rules account’s rent (
        <Amount lamports={owner.rulesBalance} />) to your wallet, then <strong>deletes the Rules account</strong>: the rules,
        sellers, agent key and payment log are gone.
      </p>
      <label className="check">
        <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} /> I understand this
        deletes the vault’s settings and history.
      </label>
      <ReviewButton
        disabled={disabled || !understood}
        onClick={() => onReview((f) => buildClose(f.ctx, { vault: f.owner.vaultBalance, rules: f.owner.rulesBalance }))}
      >
        Review: close vault
      </ReviewButton>
    </div>
  );
}

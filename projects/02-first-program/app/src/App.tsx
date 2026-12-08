import { useCallback, useEffect, useState } from 'react';
import { address, type Address, type Lamports } from '@solana/kit';
import {
  useConnect,
  useConnectedWallet,
  useDisconnect,
  useWallets,
  WalletReadyGate,
} from '@solana/kit-plugin-wallet/react';
import { useAction } from '@solana/react';
import { HELLO_WORLD_LAMPORTS, MAX_COUNT } from './generated';
import {
  COUNTER_PROGRAM_ADDRESS,
  counterAddressPromise,
  explorerAddress,
  explorerTx,
  formatSol,
  pickSender,
  readBalance,
  readCounter,
  readCounterRent,
  short,
  walletClient,
  type CounterState,
} from './solana';
import { explainError, isAbort } from './errors';

const BASE_FEE = 5_000n; // lamports per signature: Solana's base network fee

type TxRecord = { label: string; signature: string; version: 'v0' | 'v1'; at: string };

export function App() {
  return (
    <main>
      <header>
        <h1>Counter</h1>
        <p className="sub">
          My first Solana program, called from the browser. <span className="badge">devnet only</span>
        </p>
        <p className="mono small">
          Program{' '}
          <a href={explorerAddress(COUNTER_PROGRAM_ADDRESS)} target="_blank" rel="noreferrer">
            {COUNTER_PROGRAM_ADDRESS}
          </a>
        </p>
      </header>
      <p className="note">
        Phantom must be on <strong>Solana Devnet</strong>: turn on its testnet mode and pick Devnet. Phantom shows a
        testnet banner when it’s on. You approve every transaction yourself in Phantom.
      </p>
      <WalletReadyGate client={walletClient} fallback={<p>Looking for Phantom…</p>}>
        <CounterPanel />
      </WalletReadyGate>
    </main>
  );
}

function CounterPanel() {
  const wallets = useWallets(walletClient);
  const connected = useConnectedWallet(walletClient);
  const connect = useConnect(walletClient);
  const disconnect = useDisconnect(walletClient);
  const phantom = wallets[0];
  const me = connected ? address(connected.account.address) : null;

  const [counterAddress, setCounterAddress] = useState<Address | null>(null);
  const [counter, setCounter] = useState<CounterState | null>(null);
  const [rent, setRent] = useState<Lamports | null>(null);
  const [balance, setBalance] = useState<Lamports | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [txs, setTxs] = useState<TxRecord[]>([]);

  const refresh = useCallback(async () => {
    try {
      const pda = await counterAddressPromise;
      setCounterAddress(pda);
      const [c, r, b] = await Promise.all([readCounter(pda), readCounterRent(), me ? readBalance(me) : null]);
      setCounter(c);
      setRent(r);
      setBalance(b);
      setReadError(null);
    } catch (e) {
      setReadError(e instanceof Error ? e.message : String(e));
    }
  }, [me]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Sends one instruction through Phantom: plan → simulate → Phantom signs → send → confirm.
  // A transaction that would fail is caught at the simulation step, before Phantom asks you to sign.
  const send = useCallback(
    async (label: string, kind: 'create' | 'increment', abortSignal: AbortSignal) => {
      const { client, version } = pickSender();
      const instruction =
        kind === 'create'
          ? client.counter.instructions.initialize({})
          : client.counter.instructions.increment({ authority: client.identity });
      const result = await instruction.sendTransaction({ abortSignal });
      const signature = result.context.signature;
      setTxs((prev) => [{ label, signature, version, at: new Date().toLocaleTimeString() }, ...prev]);
      await refresh();
      return signature;
    },
    [refresh],
  );

  const create = useAction((signal) => send('Create counter', 'create', signal));
  const increment = useAction((signal) => send('+1', 'increment', signal));
  const busy = create.isRunning || increment.isRunning;

  const isOwner = counter?.status === 'ok' && me !== null && counter.authority === me;
  const canCreate = !!connected && counter?.status === 'missing' && !busy;
  const canIncrement = !!connected && counter?.status === 'ok' && isOwner && counter.count < MAX_COUNT && !busy;
  const versions = connected ? [...connected.supportedTransactionVersions].join(', ') : '';

  return (
    <>
      {/* 1. Connect */}
      <section className="card">
        <h2>1 · Wallet</h2>
        {!phantom ? (
          <p>
            Phantom not detected. Install it from <strong>phantom.com</strong> (type the address yourself), then
            reload this page.
          </p>
        ) : !connected ? (
          <>
            <button onClick={() => connect.dispatch(phantom)} disabled={connect.isRunning}>
              {connect.isRunning ? 'Waiting for Phantom…' : 'Connect Phantom'}
            </button>
            {connect.error && !isAbort(connect.error) ? (
              <p className="error">Couldn’t connect: {explainError(connect.error, 'create')}</p>
            ) : null}
          </>
        ) : (
          <>
            <p className="mono">
              Connected:{' '}
              <a href={explorerAddress(connected.account.address)} target="_blank" rel="noreferrer">
                {connected.account.address}
              </a>
            </p>
            <p className="small">
              Balance: {balance === null ? '…' : `${formatSol(balance)} SOL`} · Phantom signs transaction versions:{' '}
              {versions} → sending as <strong>{pickSender().version}</strong>
            </p>
            <button className="secondary" onClick={() => disconnect.dispatch()} disabled={busy}>
              Disconnect
            </button>
          </>
        )}
      </section>

      {/* 2. The counter */}
      <section className="card">
        <h2>2 · The counter</h2>
        {readError ? <p className="error">Couldn’t read devnet: {readError}</p> : null}
        {counter === null ? (
          <p>Reading devnet…</p>
        ) : counter.status === 'missing' ? (
          <p>
            <strong>No counter yet.</strong> Whoever presses “Create counter” first becomes its owner, for good.
          </p>
        ) : counter.status === 'invalid' ? (
          <p className="error">The account at the counter address isn’t a valid counter: {counter.reason}.</p>
        ) : (
          <>
            <p className="count">
              {counter.count.toString()} <span>/ {MAX_COUNT.toString()}</span>
            </p>
            <p className="mono small">
              Owner:{' '}
              <a href={explorerAddress(counter.authority)} target="_blank" rel="noreferrer">
                {counter.authority}
              </a>{' '}
              {me ? <strong>{isOwner ? '(you)' : '(not you)'}</strong> : null}
            </p>
          </>
        )}
        {counterAddress ? (
          <p className="mono small">
            Counter address (PDA, seed “counter”):{' '}
            <a href={explorerAddress(counterAddress)} target="_blank" rel="noreferrer">
              {counterAddress}
            </a>
          </p>
        ) : null}
        <button className="link" onClick={() => void refresh()} disabled={busy}>
          Refresh
        </button>
      </section>

      {/* 3. Actions */}
      <section className="card">
        <h2>3 · Actions</h2>
        <div className="action">
          <button onClick={() => create.dispatch()} disabled={!canCreate}>
            {create.isRunning ? 'Approve in Phantom…' : 'Create counter'}
          </button>
          <p className="small">
            Creates the counter account and makes <strong>your wallet its owner, permanently</strong>. You pay rent{' '}
            {rent === null ? '…' : `${formatSol(rent)} SOL`} (locked in the account: the program has no way to close
            it) + {HELLO_WORLD_LAMPORTS.toString()} lamport “hello world” transfer + about {formatSol(BASE_FEE)} SOL
            network fee.
            {counter?.status === 'ok' ? ' Already done: the counter exists.' : ''}
          </p>
          {create.error && !isAbort(create.error) ? (
            <p className="error">{explainError(create.error, 'create')}</p>
          ) : null}
        </div>
        <div className="action">
          <button onClick={() => increment.dispatch()} disabled={!canIncrement}>
            {increment.isRunning ? 'Approve in Phantom…' : '+1'}
          </button>
          <p className="small">
            Adds 1 to the count. Owner only, and it stops at {MAX_COUNT.toString()}: after that, +1 is refused for
            good. Costs about {formatSol(BASE_FEE)} SOL network fee.
            {counter?.status === 'ok' && counter.count >= MAX_COUNT ? ' The counter is at its maximum.' : ''}
            {counter?.status === 'ok' && me && !isOwner ? ' The connected wallet isn’t the owner.' : ''}
          </p>
          {increment.error && !isAbort(increment.error) ? (
            <p className="error">{explainError(increment.error, 'increment')}</p>
          ) : null}
        </div>
      </section>

      {/* 4. Receipts */}
      <section className="card">
        <h2>4 · Transactions (this session)</h2>
        {txs.length === 0 ? (
          <p className="small">None yet. Each one you approve shows here with its Explorer link.</p>
        ) : (
          <ul className="txs">
            {txs.map((tx) => (
              <li key={tx.signature}>
                <span className="small">
                  {tx.at} · {tx.label} · {tx.version}
                </span>
                <br />
                <a className="mono small" href={explorerTx(tx.signature)} target="_blank" rel="noreferrer">
                  {short(tx.signature)} ↗ View on Explorer (devnet)
                </a>
              </li>
            ))}
          </ul>
        )}
        {counterAddress ? (
          <p className="small">
            Full history:{' '}
            <a href={explorerAddress(counterAddress)} target="_blank" rel="noreferrer">
              the counter on Explorer
            </a>
            .
          </p>
        ) : null}
      </section>
    </>
  );
}

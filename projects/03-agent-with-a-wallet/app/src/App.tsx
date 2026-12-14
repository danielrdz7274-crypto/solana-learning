import { useCallback, useEffect, useRef, useState } from 'react';
import { address, type Address, type Signature } from '@solana/kit';
import {
  useConnect,
  useConnectedWallet,
  useDisconnect,
  useWallets,
  WalletReadyGate,
} from '@solana/kit-plugin-wallet/react';
import { accountNames, describeInstructions, type ActionPlan } from './chain/actions';
import { checkSignature, NO_HEIGHT_GIVE_UP_MS } from './chain/confirm';
import { explorerAddress, NETWORK_LABEL, PROGRAM_ADDRESS } from './chain/config';
import { explainSendError, isAbort, sentTransaction } from './chain/errors';
import { ownerContextFor, reviewTransaction, signReviewed, type PlanBuilder, type Reviewed } from './chain/flow';
import { programsOf } from './chain/tx';
import { Amount } from './components/Amount';
import { Actions } from './components/Actions';
import { ConfirmPanel, type ConfirmState } from './components/ConfirmPanel';
import { Feed } from './components/Feed';
import { ProgramBanner } from './components/ProgramBanner';
import { ReadPanel } from './components/ReadPanel';
import { Receipts } from './components/Receipts';
import { addReceipt, clearReceipts, loadReceipts, updateReceipt, type Receipt } from './receipts';
import { useVaultData } from './useVaultData';
import { pickSender, rpc, signAndSend, type Sender, walletClient } from './wallet';

// The status check after a lost confirmation: every 4 s while the tab is visible, usually
// for a minute or two (until the blockhash expires). Hidden tabs skip their turn.
const STATUS_POLL_MS = 4_000;
const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
  });

export function App() {
  return (
    <main>
      <header>
        <h1>Agent wallet · owner page</h1>
        <p className="sub">
          Set the rules your AI agent spends inside. <span className="badge">devnet only</span>
        </p>
        <p className="mono small">
          Program{' '}
          <a href={explorerAddress(PROGRAM_ADDRESS)} target="_blank" rel="noreferrer">
            {PROGRAM_ADDRESS}
          </a>
        </p>
      </header>
      <p className="note">
        Phantom must be on <strong>Solana Devnet</strong> (turn on its testnet mode, then pick Devnet). Every transaction is
        explained and simulated here first, and you approve it yourself in Phantom, which shows the final transaction.
        Unaudited learning project: devnet SOL only.
      </p>
      <WalletReadyGate client={walletClient} fallback={<p>Looking for Phantom…</p>}>
        <OwnerPage />
      </WalletReadyGate>
    </main>
  );
}

function OwnerPage() {
  const wallets = useWallets(walletClient);
  const connected = useConnectedWallet(walletClient);
  const connect = useConnect(walletClient);
  const disconnect = useDisconnect(walletClient);
  const phantom = wallets[0];
  const me = connected ? address(connected.account.address) : null;

  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  // The exact message that was simulated, and the sender (v1 or v0 client) that planned it.
  const [planned, setPlanned] = useState<{ id: number; reviewed: Reviewed; sender: Sender } | null>(null);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const { data, error, loading, refresh } = useVaultData(me, confirm !== null);

  // Every review gets an id; closing the panel or switching accounts bumps it, so a late
  // answer from an older review can never fill the panel or the planned message.
  const reviewSeq = useRef(0);
  const meRef = useRef(me);
  meRef.current = me;
  const signing = useRef<AbortController | null>(null);

  useEffect(() => setReceipts(me ? loadReceipts(me) : []), [me]);
  // A different account (or a disconnect) cancels any review or signing in progress.
  const panelOpen = useRef(false);
  panelOpen.current = confirm !== null;
  useEffect(() => {
    if (panelOpen.current || signing.current) {
      setNotice('Phantom switched account (or disconnected), so the open review was cancelled. Nothing new is signed with the new account: review again if you want.');
    }
    signing.current?.abort();
    reviewSeq.current += 1;
    setConfirm(null);
    setPlanned(null);
  }, [me]);

  // Receipts go to the wallet that paid for the transaction, which may no longer be the one on screen.
  const saveReceipt = useCallback((payer: Address, receipt: Receipt) => {
    const list = addReceipt(payer, receipt);
    if (payer === meRef.current) setReceipts(list);
  }, []);

  // Sent-but-unconfirmed transactions: ask devnet until each lands or its blockhash expires.
  const pendingKey = receipts
    .filter((r) => r.status === 'unconfirmed')
    .map((r) => r.signature)
    .join(',');
  useEffect(() => {
    if (!me || pendingKey === '') return;
    const owner = me;
    const pending = loadReceipts(owner).filter((r) => r.status === 'unconfirmed');
    const stop = new AbortController();
    void (async () => {
      while (!stop.signal.aborted) {
        if (document.hidden) {
          await sleep(STATUS_POLL_MS, stop.signal);
          continue;
        }
        for (const r of pending) {
          try {
            const lvbh = r.lastValidBlockHeight ? BigInt(r.lastValidBlockHeight) : null;
            // Without an expiry height the page can never prove "expired", so it stops
            // asking after a while and leaves the answer to Explorer (lifts the block too).
            if (lvbh === null && Date.now() - Date.parse(r.at) > NO_HEIGHT_GIVE_UP_MS) {
              const list = updateReceipt(owner, r.signature, { status: 'unknown', note: 'stopped checking: see Explorer' });
              if (owner === meRef.current) setReceipts(list);
              return; // the receipts changed: this effect starts again with what's still pending
            }
            const result = await checkSignature(rpc, r.signature as Signature, lvbh, (r.programs ?? []) as Address[]);
            if (stop.signal.aborted || result.status === 'pending') continue;
            const note = result.status === 'failed' ? `${result.error.name}: ${result.error.message}` : undefined;
            const list = updateReceipt(owner, r.signature, { status: result.status, note });
            if (owner === meRef.current) setReceipts(list);
            setConfirm((c) =>
              c && c.signature === r.signature && c.stage === 'unconfirmed'
                ? {
                    ...c,
                    stage: result.status === 'confirmed' ? 'sent' : result.status === 'failed' ? 'landed-failed' : 'expired',
                    onChainError: result.status === 'failed' ? result.error : undefined,
                  }
                : c,
            );
            void refresh();
            return; // the receipts changed: this effect starts again with what's still pending
          } catch {
            // RPC hiccup: ask again next round
          }
        }
        await sleep(STATUS_POLL_MS, stop.signal);
      }
    })();
    return () => stop.abort();
  }, [me, pendingKey, refresh]);

  const programReady = data?.program.status === 'ok';
  const busy = confirm !== null;

  // Review → re-read devnet → plan with the sender's own planner → simulate → show the panel.
  const review = useCallback(
    async (build: PlanBuilder) => {
      setNotice(null);
      const id = ++reviewSeq.current;
      const sender = pickSender();
      let plan: ActionPlan;
      try {
        // From the last read, so the panel opens at once; rebuilt below from a fresh read.
        plan = build(ownerContextFor(data, sender.client.identity));
      } catch (e) {
        setNotice(e instanceof Error ? e.message : String(e));
        return;
      }
      setConfirm({ id, plan, version: sender.version, views: [], stage: 'reading' });
      const fail = (e: unknown) =>
        id === reviewSeq.current &&
        setConfirm((c) => (c && c.id === id ? { ...c, stage: 'prep-error', prepError: e instanceof Error ? e.message : String(e) } : c));
      try {
        const next = await refresh();
        if (id !== reviewSeq.current) return;
        if (!next) throw new Error('Couldn’t re-read devnet just now. Try again in a moment');
        const fresh = ownerContextFor(next, sender.client.identity);
        plan = build(fresh);
        const pending = loadReceipts(fresh.owner.owner).find((r) => r.status === 'unconfirmed' && r.kind === plan.kind);
        if (pending) {
          throw new Error(
            `Your earlier “${pending.action}” was sent but isn’t confirmed yet (see Receipts). The page checks it every few seconds; review again once it settles, so the same thing isn’t sent twice`,
          );
        }
        const agent = fresh.owner.rules.status === 'ok' ? fresh.owner.rules.rules.agent : null;
        const names = accountNames(fresh.ctx, agent);
        setConfirm((c) => (c && c.id === id ? { ...c, plan, views: describeInstructions(plan.instructions, names), stage: 'simulating' } : c));
        const reviewed = await reviewTransaction(sender.client, rpc, plan.instructions, fresh.ctx.owner.address);
        if (id !== reviewSeq.current) return;
        setPlanned({ id, reviewed, sender });
        setConfirm((c) =>
          c && c.id === id
            ? { ...c, views: describeInstructions(reviewed.message.instructions, names), preflight: reviewed.preflight, stage: reviewed.stage }
            : c,
        );
      } catch (e) {
        fail(e);
      }
    },
    [data, refresh],
  );

  const sign = useCallback(async () => {
    if (!confirm || !planned || confirm.stage !== 'ready' || planned.id !== confirm.id) return;
    const { id, plan } = confirm;
    const { reviewed, sender } = planned;
    const payer = reviewed.message.feePayer.address;
    const programs = programsOf(reviewed.message);
    const controller = new AbortController();
    signing.current = controller;
    setConfirm({ ...confirm, stage: 'signing' });
    const base = { action: plan.label, kind: plan.kind, at: new Date().toISOString() };
    try {
      const signature = await signReviewed(reviewed, meRef.current, (m) => signAndSend(sender, m, controller.signal));
      saveReceipt(payer, { ...base, signature, status: 'confirmed' });
      setConfirm((c) => (c && c.id === id ? { ...c, stage: 'sent', signature } : c));
    } catch (e) {
      const sent = sentTransaction(e);
      if (sent) {
        // It reached the network (or may have): never "didn't go through" here.
        saveReceipt(payer, {
          ...base,
          signature: sent.signature,
          status: 'unconfirmed',
          lastValidBlockHeight: sent.lastValidBlockHeight?.toString(),
          programs,
        });
        setConfirm((c) => (c && c.id === id ? { ...c, stage: 'unconfirmed', signature: sent.signature, sendError: explainSendError(e, programs) } : c));
      } else if (!controller.signal.aborted) {
        setConfirm((c) => (c && c.id === id ? { ...c, stage: 'send-failed', sendError: explainSendError(e, programs) } : c));
      }
    } finally {
      if (signing.current === controller) signing.current = null;
      void refresh();
    }
  }, [confirm, planned, refresh, saveReceipt]);

  const closePanel = useCallback(() => {
    signing.current?.abort(); // "Stop waiting": Phantom's own window keeps its Reject button
    reviewSeq.current += 1;
    setConfirm(null);
    setPlanned(null);
  }, []);

  const versions = connected ? [...connected.supportedTransactionVersions].join(', ') : '';

  return (
    <>
      <ProgramBanner data={data} />

      <section className="card">
        <h2>Wallet</h2>
        {!phantom ? (
          <p>
            Phantom not detected. Install it from <strong>phantom.com</strong> (type the address yourself), then reload this page.
          </p>
        ) : !connected ? (
          <>
            <button onClick={() => connect.dispatch(phantom)} disabled={connect.isRunning}>
              {connect.isRunning ? 'Waiting for Phantom…' : 'Connect Phantom'}
            </button>
            {connect.error && !isAbort(connect.error) ? (
              <p className="error">Couldn’t connect: {explainSendError(connect.error, []).text}</p>
            ) : null}
          </>
        ) : (
          <>
            <p className="mono">
              Owner:{' '}
              <a href={explorerAddress(connected.account.address)} target="_blank" rel="noreferrer">
                {connected.account.address}
              </a>
            </p>
            <p className="small">
              Balance: {data?.owner ? <Amount lamports={data.owner.ownerBalance} /> : '…'} · Phantom signs: {versions} → sending as{' '}
              <strong>{pickSender().version}</strong> · {NETWORK_LABEL}
            </p>
            <button className="secondary" onClick={() => disconnect.dispatch()} disabled={busy}>
              Disconnect
            </button>
          </>
        )}
      </section>

      {notice ? <p className="callout warn">{notice}</p> : null}
      {error ? <p className="error">Couldn’t read devnet: {error}. The public RPC may be rate-limiting; try Refresh in a moment.</p> : null}

      <div className="refresh-row">
        <button className="secondary" onClick={() => void refresh()} disabled={loading}>
          {loading ? 'Reading devnet…' : 'Refresh'}
        </button>
        {data ? <span className="small">Last read {data.readAt.toLocaleTimeString()} · refreshes every 20 s and after every transaction</span> : null}
      </div>

      {me && data?.owner ? (
        <>
          <ReadPanel data={data} owner={data.owner} />
          {data.owner.rules.status === 'ok' && data.owner.owner === me ? (
            <Feed
              key={me}
              owner={me}
              addresses={data.owner.addresses}
              agent={data.owner.rules.rules.agent}
              onNew={() => void refresh()}
            />
          ) : null}
          <Actions data={data} owner={data.owner} disabled={!programReady || busy} onReview={(build) => void review(build)} />
        </>
      ) : me ? (
        <section className="card">
          <p>Reading your vault…</p>
        </section>
      ) : (
        <section className="card">
          <p>Connect Phantom to see your vault. Your vault’s address is derived from your wallet address.</p>
          <DerivedPreview />
        </section>
      )}

      {me ? (
        <Receipts
          receipts={receipts}
          onClear={() => {
            // Unconfirmed entries are what stops the same action being sent twice.
            const unconfirmed = receipts.filter((r) => r.status === 'unconfirmed').length;
            if (
              unconfirmed > 0 &&
              !window.confirm(
                `${unconfirmed} transaction(s) in this list are still unconfirmed. Clearing the list also lifts the block on sending the same action again. Check Explorer first. Clear anyway?`,
              )
            ) {
              return;
            }
            clearReceipts(me);
            setReceipts([]);
          }}
        />
      ) : null}

      {confirm ? <ConfirmPanel state={confirm} onSign={() => void sign()} onClose={closePanel} /> : null}
    </>
  );
}

function DerivedPreview() {
  return (
    <p className="small">
      Rules lives at the program address derived from the seeds <span className="mono">"rules"</span> + your wallet, and the
      vault at <span className="mono">"vault"</span> + your wallet. One vault per wallet.
    </p>
  );
}

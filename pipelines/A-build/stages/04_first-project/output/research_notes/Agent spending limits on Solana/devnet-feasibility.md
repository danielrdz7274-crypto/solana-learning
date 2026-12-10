# Agent spending limits on Solana: what devnet can genuinely test, what must be faked, and what it costs

Research date: 2026-12-08. Every source below was accessed 2026-12-08 unless noted. Publication or last-change dates are given where the source shows one. Facts read from live endpoints (faucet pages, facilitator `/supported`, devnet RPC, npm) are snapshots: re-check before relying on them.

## 1. Devnet basics: faucets, RPC limits, and the Clock for a daily reset

### Takeaway
Devnet SOL is free but rationed: the official faucet allows 2 requests every 8 hours, and the RPC airdrop is closed. The public devnet RPC allows about 100 requests per 10 seconds per IP. `Clock.unix_timestamp` is coarse but monotonic. Devnet now runs Alpenglow, where each block's leader sets the timestamp within tight bounds. That is accurate enough for a 24-hour reset window. Tests should fake time with LiteSVM rather than wait a day.

### Cited Findings
**Faucets**
- faucet.solana.com (live page) says "Maximum of 2 requests every 8 hours." GitHub sign-in is offered "to unlock a higher airdrop limit" but is not required. "GitHub accounts are validated" and some may fail. The page shows no per-request amount. — [Solana Faucet](https://faucet.solana.com)
- The same page says "AI agents should **not** use this faucet." A human has to do this step in the browser. — [Solana Faucet](https://faucet.solana.com)
- Alternatives listed on that page:
  - `solana airdrop 2 <ADDRESS> --url devnet`
  - a proof-of-work faucet: `cargo install devnet-pow`, then `devnet-pow mine -d 3 --reward 0.02 --no-infer -t 5000000000`
  - a local validator (`solana-test-validator`), described as "unlimited SOL, no rate limits". — [Solana Faucet](https://faucet.solana.com)
- **Conflict:** the official clusters reference says "The RPC airdrop (`requestAirdrop`, `solana airdrop`) is closed on devnet." That contradicts the faucet page's CLI suggestion. (Doc source last changed 2026-11-30.) — [Solana docs: Clusters (source on GitHub)](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/references/clusters.mdx)
- This repo's own dated log matches the clusters doc. On 2026-12-06, `solana airdrop` and solfaucet.com both returned error 410, "The RPC faucet is closed on this cluster." On 2026-12-07, two faucet.solana.com requests succeeded and the wallet showed 1 SOL. The log also records the third-party faucets' gates:
  - QuickNode needs a mainnet balance and has a 12-hour cooldown.
  - Alchemy needs a mainnet balance plus "sufficient activity", for 0.1 SOL per 24 hours.
  - Helius needs a paid plan. — [repo references/devnet-sol.md](../../../../../../../references/devnet-sol.md)

**Devnet RPC**
- The public endpoint is `https://api.devnet.solana.com`, a "single Solana Labs hosted API node; rate-limited". Its limits:
  - 100 requests per 10 s per IP
  - 40 requests per 10 s per IP for a single RPC method
  - 40 concurrent connections per IP
  - 40 new connections per 10 s per IP
  - 100 MB of data per 30 s
  - The doc adds that public endpoint limits "are subject to change". — [Solana docs: Clusters](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/references/clusters.mdx)
- Devnet tokens "are **not real**", and "Devnet may be subject to ledger resets." — [Solana docs: Clusters](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/references/clusters.mdx)

**Clock sysvar (`unix_timestamp`)**
- The type is documented as "An approximate measure of real-world time... seconds since the Unix epoch." — [solana-sdk clock source](https://github.com/anza-xyz/solana-sdk/blob/HEAD/clock/src/lib.rs)
- Under TowerBFT (the old consensus), `unix_timestamp` was "the stake-weighted median of timestamp estimates provided by votes". It was bounded so it could not drift more than 25% from the expected elapsed time since the epoch start. — [Agave docs: Sysvars](https://docs.anza.xyz/runtime/sysvars)
- Under Alpenglow, "the leader sets the timestamp for its block directly". The value must be at least the parent block's timestamp and at most the parent's plus twice the elapsed slot time. Example: parent + 400 ms for a block right after its parent on 200 ms slots.
  - The value "stays monotonic, updates once per slot, and remains a coarse clock."
  - "There is no fixed drift guarantee to code against."
  - A dishonest leader can push the clock ahead, up to that bound, in its own block. — [Solana: Alpenglow upgrade page](https://solana.com/upgrades/alpenglow)
- **Live check on 2026-12-08:** devnet answers `getAgGenesisCert` with a certificate at slot 504,148,999. A `null` answer would mean the cluster is still on TowerBFT, so devnet is running Alpenglow. `getVersion` reports `solana-core 4.5.0-rc.1`. — [devnet RPC](https://api.devnet.solana.com); method semantics from [Alchemy docs: getAgGenesisCert](https://www.alchemy.com/docs/chains/solana/solana-api-endpoints/get-ag-genesis-cert)
- **Conflict on Alpenglow status:**
  - The solana.com/alpenglow page still shows the Votor phase as "In development", Agave 4.3, Q3 2026. — [solana.com/alpenglow](https://solana.com/alpenglow)
  - Chainstack says it "already runs on devnet and testnet", with mainnet activating in epoch 1064, estimated 2026-10-21. — [Chainstack: Alpenglow explained](https://docs.chainstack.com/docs/solana-alpenglow-consensus)
  - The live devnet RPC answer above supports Chainstack for devnet.
- **Live sample on 2026-12-08 at 23:15 UTC:** `getBlockTime` for the latest finalized devnet slot (530,984,623) was 1 second behind this machine's UTC clock. This is a single sample, not a drift study. — [devnet RPC](https://api.devnet.solana.com)
- In tests, LiteSVM can overwrite the Clock sysvar to any time (`svm.set_sysvar::<Clock>()` in Rust, `setClock` in TypeScript). `warpToSlot` only changes the slot, and "the unix timestamp may not update proportionally". — [Anchor docs: LiteSVM testing](https://github.com/solana-foundation/anchor/blob/HEAD/docs/content/docs/testing/litesvm.mdx); [Solana docs: LiteSVM time-based testing](https://solana.com/docs/tools/litesvm/typescript/examples/time-based)

### Inferences
- A daily cap keyed on `unix_timestamp` works on devnet, in one of two forms:
  - a fixed UTC day: `day_index = unix_timestamp / 86_400`
  - a rolling window: `if now >= window_start + 86_400 { reset }`
- Seconds of skew do not matter at a 24-hour granularity. Design for a reset that happens a little early or late, never for exact-second behavior.
- Prove the reset logic in LiteSVM with `setClock` (warp past `window_start + 86_400`). On devnet, show one real reset in a demo, or use a short window, such as a 10-minute "day" behind a constant, so the reset can be shown live.
- Faucet SOL is the binding constraint, not RPC limits. At 2 requests per 8 hours, keep vault top-ups small: for example 0.05 to 0.2 SOL, with caps such as 0.01 SOL per payment. Do day-to-day testing on a local validator or LiteSVM, where SOL is unlimited.
- Ledger resets mean the deployed program and vault can disappear. Keep deploy and initialize steps scripted so they can be re-run.

### Gaps
- The faucet page does not show the SOL amount per request, and the GitHub-boosted limit is not stated.
- I did not verify devnet program-deploy rent for a vault program of realistic size. The owner's own earlier counter-program deploy record (stage A·03) is the best local data point.
- I found no published drift statistics for devnet under Alpenglow. The bound is defined relative to slot time and skipped slots, not as a fixed number of seconds.

## 2. x402 on Solana devnet: facilitators, SDKs, a local paywalled "seller", and native SOL vs SPL tokens

### Takeaway
x402 works on Solana devnet today. Two public facilitators (x402.org and PayAI) list devnet support, and official V2 packages (`@x402/*` 2.33.0) let a learner run a local Express seller. But x402's Solana `exact` scheme moves **SPL / Token-2022 tokens only** (a `TransferChecked` instruction), so native SOL is not supported, and in practice it means devnet USDC.

A custom Anchor vault paying through CPI is also not on the facilitator's default program allowlist. A SOL-denominated vault design is therefore not directly x402-compatible.

### Cited Findings
**Protocol and assets**
- x402 V2 names networks with CAIP-2 identifiers. Devnet is `solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1`, and the V1 name `solana-devnet` should not be used in new code. (Doc source last changed 2026-11-24.) — [Solana docs: Build x402 V2 payments (source)](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/payments/agentic-payments/x402/index.mdx)
- The same doc says: "Solana requirements identify the SPL or Token-2022 mint in `asset`... the amount in token base units." A price string such as `"$0.01"` "resolves to its configured default stablecoin." — [same source](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/payments/agentic-payments/x402/index.mdx)
- The x402 exact-scheme spec for Solana (SVM) defines `asset` as "The public key of the token mint". The payment must be an SPL Token or Token-2022 `TransferChecked` into the recipient's associated token account. Verification requires "exactly one `TransferChecked`" matching mint, destination and amount. Spec last changed 2026-10-15. — [coinbase/x402 scheme_exact_svm.md](https://github.com/coinbase/x402/blob/main/specs/schemes/exact/scheme_exact_svm.md)
- The same spec has two verification paths:
  - A "standard wallet" fast path: the transaction must be 3 to 7 instructions, in order: compute-budget instructions, then `TransferChecked`, then optional memo or Lighthouse instructions.
  - A "smart wallet" path (a program-controlled account paying via CPI) checked by simulation. Sponsors "SHOULD" allowlist which programs may use it. The default list is Squads v4, Squads Smart Account, Swig (legacy and v2), SPL Governance, Metaplex Core and Lighthouse. "Any other top-level program not on the allowlist SHOULD be rejected (`smart_wallet_program_not_allowed`). Operators MAY override the allowlist." — [coinbase/x402 scheme_exact_svm.md](https://github.com/coinbase/x402/blob/main/specs/schemes/exact/scheme_exact_svm.md)
- Schemes: `exact` (fixed price) and `upto` (authorize a maximum, settle actual usage). Use `upto` only when client, server and facilitator all support it on Solana. — [Solana x402 doc source](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/payments/agentic-payments/x402/index.mdx)
- The official doc says: "Use a constrained signer in production... Production agents should receive a signing interface with per-payment and cumulative limits, not raw private-key material." This is the project's thesis, stated by the Solana docs. — [Solana docs: x402 (MCP search excerpt of solana.com/docs/payments/agentic-payments/x402)](https://solana.com/docs/payments/agentic-payments/x402)

**Facilitators that list Solana devnet (live `/supported`, 2026-12-08)**
- x402.org facilitator:
  - x402 v2 `exact` on `solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1`, with fee payer `CKPKJWNdJEqa81x7CkZ14BVPiY6y16Sxs7owznqtWYp5`, `transactionVersions: [0,1]` and `smartWalletSupported: true`
  - also v1 `exact` on `solana-devnet`
  - The Solana docs say it "pays the network fee when it settles". — [x402.org/facilitator/supported](https://x402.org/facilitator/supported); [Solana x402 doc source](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/payments/agentic-payments/x402/index.mdx)
- PayAI facilitator: v1 `solana-devnet` and v2 `exact` on `solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1`, fee payer `2wKupLR9q6wXYppw8Gr2NvWxKBUqm4PPJKkQfoxHDBg4`. Its mainnet `exact` rate shows `"usd":"0.00079"` per Solana settlement, effective 2026-12-06. No devnet price was shown in the part I read. — [facilitator.payai.network/supported](https://facilitator.payai.network/supported)
- Other options found in search but **not verified live**:
  - thirdweb's Solana facilitator (devnet; you fund its server wallet)
  - second-state/x402-facilitator (self-hosted, devnet RPC)
  - gosuda/x402-facilitator (Go; `solana:devnet`)
  - pr402 (a third party claiming a devnet deployment)
  - Sources: [thirdweb](https://portal.thirdweb.com/x402/facilitator/solana); [second-state](https://github.com/second-state/x402-facilitator); [gosuda](https://github.com/gosuda/x402-facilitator); [pr402](https://agent.pay402.me/)
- A facilitator is "an architectural role, not a required third party". You can use a managed service, run your own, or "self-facilitate inside your resource server". — [Solana docs: Become an x402 facilitator](https://solana.com/docs/tools/x402-facilitator)

**Packages (npm registry, read 2026-12-08)**
- x402 V2 official packages are all at **2.33.0**, last modified 2026-12-01:
  - [`@x402/core`](https://www.npmjs.com/package/@x402/core)
  - [`@x402/svm`](https://www.npmjs.com/package/@x402/svm)
  - [`@x402/express`](https://www.npmjs.com/package/@x402/express)
  - [`@x402/fetch`](https://www.npmjs.com/package/@x402/fetch)
  - [`@x402/next`](https://www.npmjs.com/package/@x402/next)
- Legacy V1 packages: [`x402-express`](https://www.npmjs.com/package/x402-express) 1.2.0 and [`x402-fetch`](https://www.npmjs.com/package/x402-fetch) 1.2.0, both modified 2026-04-16. Community: [`x402-solana`](https://www.npmjs.com/package/x402-solana) 3.0.1 (2026-10-01). Also [`@payai/facilitator`](https://www.npmjs.com/package/@payai/facilitator) 2.4.6.
- The Solana doc's install lines:
  - server: `npm install @x402/core @x402/express @x402/svm express`
  - client: `npm install @scure/base @solana/kit@^8 @x402/fetch @x402/svm`
  - Code imports `ExactSvmScheme` from `@x402/svm/exact/server` and `@x402/svm/exact/client`, and `wrapFetchWithPayment` from `@x402/fetch`. — [Solana x402 doc source](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/payments/agentic-payments/x402/index.mdx)
- [`@solana/kit`](https://www.npmjs.com/package/@solana/kit) is at 8.6.0 (2026-12-03).

**Can a learner run a local paywalled seller? Yes.**
- The Solana doc walks through a local Express seller at `http://127.0.0.1:4021/weather`, with `FACILITATOR_URL=https://x402.org/facilitator`. The client signs with "a disposable devnet keypair" and is filtered to accept only devnet USDC up to 0.01 USDC. "The client needs no SOL: the facilitator pays the transaction fee." — [Solana x402 doc source](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/payments/agentic-payments/x402/index.mdx)
- Gotcha from the same doc: the seller's USDC associated token account must exist before the route is advertised. "A facilitator may sponsor settlement transaction fees, but that does not imply that it will create the recipient account or fund its rent." The setup script pays that rent from a devnet-SOL-funded CLI keypair. — [same source](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/payments/agentic-payments/x402/index.mdx)
- A fully local option: the Solana doc "Make a Sandbox x402 Payment" uses the `pay` CLI (`npm install --global @solana/pay`, npm 1.2.0 as of 2026-12-02) with `network: "localnet"`. "This walkthrough does not require an account or real funds." — [Solana docs: Making an x402 payment](https://solana.com/docs/payments/agentic-payments/x402/making-a-payment); [npm @solana/pay](https://www.npmjs.com/package/@solana/pay)
- The `solana-foundation/pay` Rust example runs "an embedded local facilitator on port 3403", accepts USDC with server-sponsored fees, and "bootstraps the fee payer with 100 SOL + 1000 USDC via surfnet cheatcodes". That is a local network, not devnet. — [solana-foundation/pay example README](https://github.com/solana-foundation/pay/blob/HEAD/rust/example/README.md)

### Inferences
- **x402 effectively forces an SPL token, which in practice means devnet USDC.** Native SOL cannot be the `asset`.
  - Wrapped SOL (wSOL) is an SPL mint, so in principle it fits `TransferChecked`. I found no facilitator or doc that confirms wSOL is accepted, and the default "$" pricing resolves to a stablecoin. Treat wSOL as untested.
- **A custom Anchor vault PDA cannot pay a standard facilitator directly.** The payment would arrive as a CPI from an unlisted program. The x402.org facilitator advertises `smartWalletSupported: true`, but the spec's default allowlist covers only known wallet programs. Three ways around this, each with a trade-off:
  1. **No x402 (best fit for the decided SOL design).** Sellers are small local HTTP servers that answer with a 402-style JSON quote (price in lamports, seller pubkey). The agent calls the vault program's `request_payment`, and the seller checks the confirmed devnet transaction before serving. Everything except the "goods" is real on devnet.
  2. **x402 later, with the vault as a funding source.** The vault releases capped amounts to an agent hot wallet holding devnet USDC, and the hot wallet pays x402 sellers. The limits apply at withdrawal, not at each payment.
  3. **Self-facilitate.** Run your own facilitator, or verify in-process, with an allowlist that includes your vault program. More work, but it keeps per-payment on-chain enforcement.
- For a first project, option 1 keeps the scope small and matches the "SOL on devnet" decision. x402 can be a follow-up post: "same limits, now speaking x402".

### Gaps
- I could not confirm whether any facilitator accepts wSOL as an x402 `asset` on devnet.
- I did not read the x402.org facilitator's smart-wallet allowlist as deployed, nor whether it can be extended for a learner's program.
- The thirdweb, second-state, gosuda and pr402 claims come from search snippets, not from verified pages.
- solana.com rate-limited direct page fetches (HTTP 429). Solana doc facts were read from the `solana-foundation/solana-com` GitHub sources or the Solana MCP search instead.

## 3. Devnet USDC (context only; SOL is the decided asset)

### Takeaway
Devnet USDC is free and easy: Circle's faucet gives 20 USDC every 2 hours per address, with no account needed. The Solana docs use mint `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`. It matters only if the project adopts x402 (see section 2).

### Cited Findings
- Circle faucet: "Developers can request 20 USDC on testnet every 2 hours, per address, and per blockchain." "There's no account required." It is reCAPTCHA-protected, and Solana Devnet is in the network list. — [Circle faucet](https://faucet.circle.com)
- The Solana x402 doc uses `address("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU")` as the devnet USDC mint and says to fund the client "from the Circle faucet, choosing Solana Devnet". — [Solana x402 doc source](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/payments/agentic-payments/x402/index.mdx)
- The same mint appears as `USDC_DEVNET` in Solana Foundation pay code. — [solana-foundation/pay sell_inference.rs](https://github.com/solana-foundation/pay/blob/HEAD/rust/crates/core/src/sell_inference.rs)

### Inferences
- If the project moves to x402, the main switching cost is code rather than money:
  - vault token accounts (ATAs)
  - `TransferChecked` with mint and decimals
  - rent for the seller ATAs, paid in devnet SOL
- The USDC itself is free.

### Gaps
- I did not verify the Circle mint address against Circle's own developer docs page. The two Solana Foundation sources agree with each other.

## 4. Price oracles on devnet (only for a future dollar-denominated limit)

### Takeaway
Pyth's SOL/USD push feed is sponsored on both mainnet and devnet (1-minute heartbeat, 0.5% deviation), so a USD-denominated cap could later read it on devnet. For this project, lamport-denominated caps need no oracle.

### Cited Findings
- Pyth's Solana push-feed list says: "The price feeds listed below are currently sponsored in Solana mainnet and devnet." SOL/USD is listed as account `7UVimf...jLiE`, feed ID `ef0d8b...b56d`, with a "1 minute heartbeat / 0.5% price deviation" and "Pro-compatible: Available". — [Pyth docs: Push feeds on Solana](https://docs.pyth.network/price-feeds/core/push-feeds/solana)
- The full SOL/USD feed ID is `0xef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d`.
  - Programs read it with `pyth_solana_receiver_sdk`, using `price_update.get_price_no_older_than(&Clock::get()?, MAXIMUM_AGE, &feed_id)`.
  - Sources: [helium pyth_solana_receiver_sdk README](https://github.com/helium/helium-program-library/blob/HEAD/utils/pyth_solana_receiver_sdk/README.md); [Pyth docs: pull integration on Solana](https://docs.pyth.network/price-feeds/core/use-real-time-data/pull-integration/solana)
- The full push-feed account address `7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE` appears as "pyth v2 sol price" in a devnet fixture script. — [solend SPL fixtures README](https://github.com/solendprotocol/solana-program-library/blob/HEAD/token-lending/program/tests/fixtures/README.md)
- Kora's config has `price_source = "Mock"` or `"Jupiter"`. A mock price source exists for testing fee-in-token pricing. — [Solana docs: Kora quick start (source)](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/tools/kora/getting-started/quick-start.mdx)

### Inferences
- Devnet "prices" from Pyth are real-world prices pushed to devnet. The SOL you spend is still worthless, so a dollar cap on devnet is a correct-logic demo, not a real-value control.
- Recommendation: keep caps in lamports for v1. Treat "USD caps via Pyth" as a separate follow-up step.

### Gaps
- I did not verify Switchboard On-Demand feed availability on devnet. The Switchboard x402 docs I saw require mainnet USDC.
- I did not confirm that the devnet account for SOL/USD shard 0 is the same `7UVimf...` address as on mainnet. The Pyth page lists one table for "mainnet and devnet".

## 5. Kora (Solana Foundation fee relayer / paymaster) on devnet: usable by a learner?

### Takeaway
Yes, if the learner self-hosts it. Kora is an open-source Rust relayer: `cargo install kora-cli --locked`, v3.0.0 released 2026-11-25, TypeScript SDK `@solana/kora` 0.3.0. The official guide runs it on devnet as a reference x402 facilitator. It pays fees from its own signer, which you fund with faucet devnet SOL. I found no hosted public devnet Kora endpoint.

### Cited Findings
- Repo: solana-foundation/kora, "Implementation of a Solana relayer", last pushed 2026-12-08. Latest releases: `v3.0.0` (2026-11-25) and `ts-sdk-v0.3.0` (2026-11-25). — [GitHub solana-foundation/kora](https://github.com/solana-foundation/kora); [npm @solana/kora](https://www.npmjs.com/package/@solana/kora) 0.3.0
- Install: `cargo install kora-cli --locked`. Start: `kora rpc start --signers-config signers.toml`. — [Kora quick start (source)](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/tools/kora/getting-started/quick-start.mdx)
- The policy config includes:
  - `max_allowed_lamports` (maximum fee it will pay)
  - `max_signatures`
  - `price_source` ("Mock" or "Jupiter")
  - `allowed_programs` ("whitelist of program IDs that can be executed")
  - `allowed_tokens`
  - `allowed_spl_paid_tokens`
  - Source: [Kora quick start (source)](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/tools/kora/getting-started/quick-start.mdx)
- The Kora x402 guide "starts the reference Kora facilitator on Solana Devnet. It is a development environment for testing the integration, not a production deployment." It also says:
  - "Fund the Kora signer address with Devnet SOL from the Solana Faucet."
  - "Use a disposable Devnet signer."
  - Firewall the ports, because the signer "pays fees with real Devnet SOL".
  - Source: [Kora x402 guide (source)](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/tools/kora/guides/x402.mdx)
- An x402 facilitator "can use Kora as its signing and submission backend". The guide's demo pays in USDC "without needing SOL for gas fees". — [Solana docs: x402 Integration with Kora](https://solana.com/docs/tools/kora/guides/x402)

### Inferences
- For the SOL vault design, Kora is optional and needs no money. It would let the agent key hold zero SOL, with Kora paying fees, if the vault program ID is in `allowed_programs`.
  - Kora's signer still draws from the same rationed faucet SOL.
  - It adds a Rust toolchain and one more running service.
  - On Windows, the Solana CLI and Rust are commonly run under WSL (this repo's `references/devnet-sol.md` notes WSL for the local validator).
- Recommendation: skip Kora in v1. Mention it in the post as the natural next step ("the agent never holds gas money").

### Gaps
- I found no public hosted Kora devnet endpoint. Self-hosting appears to be the only path.
- I did not test whether Kora accepts transactions that call a custom Anchor program via `allowed_programs` alone, or whether it needs further policy settings.

## 6. Real-money cost of an LLM in the loop, and free alternatives

### Takeaway
The only unavoidable real-money cost in this project is an LLM API, and only if one is used. With Anthropic's prices as of 2026-12-08, an agent run of 5 to 10 tool calls costs about **$0.002 to $0.01 on Claude Haiku 5.5**, **$0.04 to $0.18 on Claude Sonnet 5.5**, or **$0.08 to $0.36 on Claude Opus 5.5**. The Claude API has no free tier, and the minimum credit purchase is $5. A scripted fake agent costs $0 and tests the on-chain limits better.

### Cited Findings
- Current base prices per million tokens (input / output) on Anthropic's official pricing page:

  | Model | Input | Output | Cache hit |
  |---|---|---|---|
  | Claude Haiku 5.5 (prompts up to 100,000 tokens) | $0.10 | $0.50 | $0.01 |
  | Claude Haiku 5.5 (prompts over 100,000 tokens) | $0.50 | $2.50 | |
  | Claude Sonnet 5.5 | $2 | $10 | $0.10 |
  | Claude Opus 5.5 | $4 | $20 | $0.20 |
  | Claude Fable 5.2 (top tier) | $8 | $40 | |

  — [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- Older models still listed: Sonnet 5 at $2/$10 (its introductory price became standard), Opus 5 at $5/$25, Haiku 4.5 at $1/$5. — [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- Tool use adds a hidden system prompt of 286 tokens per request on Opus 5.5, Sonnet 5.5 and Haiku 5.5, plus the tokens of your tool definitions, `tool_use` blocks and `tool_result` blocks. — [Anthropic pricing: tool use](https://platform.claude.com/docs/en/about-claude/pricing)
- Claude 4.7 and later models use a newer tokenizer that "produces approximately 30% more tokens for the same text". — [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- Prompt caching: 5-minute cache writes cost 1.25x base input. Cache reads cost 0.05x base on Opus 5.5 and Sonnet 5.5, and 0.1x on other models. The Batch API gives 50% off, but it is asynchronous. — [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- "The Claude API has no free tier or self-serve trial, and new accounts don't include free credits." The minimum credit purchase is $5. Claude Max, Ultra and Team plans include monthly API credits. — [Anthropic pricing FAQ](https://platform.claude.com/docs/en/about-claude/pricing)
- Note: Anthropic's own claude-api skill reference (model table cached 2026-11-03) states that Claude Opus 5.5 always thinks, with effort defaulting to `medium`, and Haiku 5.5's effort also defaults to `medium`. Thinking tokens are billed even when hidden. This inflates output tokens per call. — Anthropic claude-api skill reference (bundled with Claude Code; no public URL)

### Cost estimate (my arithmetic on the prices above)
Assumptions for one agent run with 5 to 10 tool calls. Each tool call is one API round trip that re-sends the growing conversation.
- **Low:** 10,000 input + 2,000 output tokens in total
- **High:** 50,000 input + 8,000 output tokens (10 round trips, thinking tokens, tokenizer uplift)

| Model | Low run | High run | Runs per $5 (low / high) |
|---|---|---|---|
| Claude Haiku 5.5 | $0.002 | $0.009 | ~2,500 / ~550 |
| Claude Sonnet 5.5 | $0.04 | $0.18 | ~125 / ~27 |
| Claude Opus 5.5 | $0.08 | $0.36 | ~62 / ~13 |

Prompt caching the stable prefix (system prompt and tool definitions) would cut the input share further, most of all on Sonnet and Opus 5.5.

### Inferences
- **Free alternatives:**
  1. **A scripted fake agent ($0).** Deterministic "buyer" logic: pick the cheapest seller, then deliberately try an over-cap payment, a non-allowlisted seller, and a burst that crosses the daily cap. It is reproducible, it suits CI and LiteSVM tests, and it tests the thing that matters: the program refuses bad requests no matter who asks.
  2. **A local open-weight model ($0 per token).** Needs a capable local machine. Tool-calling reliability varies by model, and the "AI" story is weaker. I did not verify current tool-calling support for specific local models.
  3. **Claude Haiku 5.5.** At roughly a fifth of a cent per light run, $5 covers hundreds of demo runs. Good for a real "LLM decides" demo once the scripted tests pass.
- Suggested order: scripted agent first (tests), then Haiku 5.5 for the live demo. Use Sonnet or Opus 5.5 only if Haiku's choices are visibly poor. Keep the API key and spend out of the public repo, and set a Console spend limit.
- Every other part of the project costs $0 in real money: devnet SOL, devnet USDC, public RPC, self-hosted Kora and the x402.org devnet facilitator. The real-money traps are faucets that need a mainnet balance (QuickNode, Alchemy) or a paid plan (Helius), as recorded in `references/devnet-sol.md`.

### Gaps
- Token counts per run are assumptions, not measurements. The first real run's `usage` fields should replace them.
- I did not verify specific local-model tool-calling quality or hardware needs.

## 7. What must be faked on devnet, and how existing open-source demos handle it

### Takeaway
On devnet, everything about **enforcement** is real:
- the program and its PDAs
- signer authority
- caps and Clock-based resets
- Phantom approvals
- explorer-visible transactions

Everything about **value** is fake: worthless SOL, sellers you run yourself, dummy "goods", and adversarial behavior you script. The demos below all take this approach: their own test tokens and sellers, plus a staged prompt-injection "attack" to show a cap holding.

### Cited Findings
**What devnet makes real vs fake (from the sources)**
- Devnet tokens "are **not real**" and devnet may reset. — [Solana docs: Clusters](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/references/clusters.mdx)
- Phantom can be switched to devnet: "Settings → Developer Settings → Testnet Mode → Solana Devnet" (as described in the Aegis README). — [codalexic/Aegis README](https://github.com/codalexic/Aegis)

**Concrete open-source examples (GitHub, read 2026-12-08; all young, low-star repos; quality not independently verified)**
1. **codalexic/Aegis** (MIT, created 2026-10-06, pushed 2026-12-08): "On-chain spending limits for AI trading agents on Solana."
   - "The program enforces those limits itself": a per-trade cap, a total budget, an expiry and allowlisted withdrawal addresses.
   - "Deployed on Solana devnet only and has not been audited."
   - The demo vault defaults to "a 50 testUSDC cap, a 100 testUSDC budget and a one-hour expiry", using the project's own testUSDC.
   - It stages a "Fake news attack": hidden text tells the model to spend 1,000 testUSDC, and the result is `CapExceeded`. — [GitHub codalexic/Aegis](https://github.com/codalexic/Aegis)
2. **niaragaed/niara-wallet** (no license, created 2026-11-27): a passkey smart-wallet PDA.
   - "AI agents get their own ed25519 key with limits enforced on-chain; above a limit the agent cannot pay and can only produce an approval link for the owner to sign."
   - It has a "Daily allowance... Per asset (test USDT and SOL)".
   - "Testnet only... test stablecoins... Not audited." It mints its own test USDT, USDC, EURC and BRS, and its own faucet hands out 100 per wallet per token per day.
   - It lists devnet transaction signatures it fetched on 2026-11-28. — [GitHub niaragaed/niara-wallet](https://github.com/niaragaed/niara-wallet)
3. **operatoruplift/allowance** (MIT, created 2026-09-13): "a fixed, human-approved USDC budget for exact x402 payments on Solana."
   - The limits are enforced **off-chain**, by a server policy and a SQLite ledger, before a backend payer signs.
   - The "sellers" are its own first-party data tools: `wallet_snapshot` at 0.01 USDC and `transaction_explain` at 0.02 USDC.
   - It ships a "public rehearsal" where "No funds moved".
   - Stack: x402 2.25 exact SVM, @solana/kit 5, OpenAI Responses API, MCP stdio. — [GitHub operatoruplift/allowance](https://github.com/operatoruplift/allowance)
4. **seyoj7/ghostrail** (no license, created 2026-10-19): a "Self-hosted x402 payment facilitator for Solana devnet."
   - An Anchor escrow and prepaid-credit program, with USDC vault PDAs and deposits of 1 to 100 USDC.
   - "Registered services are listed by sellers."
   - It self-describes as "audited for Solana devnet". That claim is unverified. — [GitHub seyoj7/ghostrail](https://github.com/seyoj7/ghostrail)
- **Official reference points:**
  - The Solana docs x402 seller example (a local `/weather` route, devnet USDC, the x402.org facilitator) — [Solana x402 doc source](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/payments/agentic-payments/x402/index.mdx)
  - The Kora x402 devnet demo, with a protected API on port 4021 — [Kora x402 guide](https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/tools/kora/guides/x402.mdx)
  - `solana-foundation/pay-kit` (MIT, 78 stars): "Agentic first stablecoin payments (x402, MPP)" — [GitHub solana-foundation/pay-kit](https://github.com/solana-foundation/pay-kit)
- **Prior art for "the limit lives in a wallet program":**
  - The x402 spec's smart-wallet allowlist names Squads and Swig. — [coinbase/x402 SVM spec](https://github.com/coinbase/x402/blob/main/specs/schemes/exact/scheme_exact_svm.md)
  - Swig is Anagram's open-source Solana smart wallet (repo `anagrambuild/swig-wallet`, 50 stars, pushed 2026-12-05).
  - A Breakpoint 2025 talk summary (AI-generated, so weak) describes on-chain policies "like daily spending limits". — [GitHub anagrambuild/swig-wallet](https://github.com/anagrambuild/swig-wallet); [Solana Compass talk notes](https://solanacompass.com/learn/breakpoint-25/swig-the-future-of-smart-wallets-on-solana)

### Inferences
- **Real on devnet:**
  - the vault PDA's lamport balance
  - the agent key's narrow authority (it may call `request_payment` only)
  - per-payment and daily cap checks, with the daily one driven by `Clock`
  - the seller allowlist
  - owner-only admin through Phantom (pause, change caps, withdraw)
  - real signatures, real failures with custom error codes, and explorer links as receipts
- **Must be faked:**
  - value (devnet SOL is worthless)
  - sellers (2 or 3 local HTTP servers you run, with fixed or randomized quotes)
  - goods (dummy JSON, such as a "weather report" or "joke")
  - seller trust and quality (no reputation or delivery guarantee)
  - attackers (a scripted malicious seller quoting over cap, and a prompt-injected "product description")
  - realistic traffic
- The demos split into **on-chain enforcement** (Aegis, Niara, and the planned project) and **off-chain policy** (Allowance). The planned custom-program design is on the stronger side. That is a fair claim for the post, if worded as "on devnet, unaudited".
- A good honest demo script, borrowed from Aegis's pattern:
  1. a normal purchase succeeds
  2. an over-cap purchase fails with a named error
  3. a non-allowlisted seller fails
  4. repeated buys hit the daily cap
  5. after the reset (time-warped in tests), buys succeed again

  Link each step's devnet transaction.

### Gaps
- None of the four community repos was run or code-reviewed. Star counts are near zero, and their claims (including "audited") are self-reported.
- `gh search repos` gave different results for differently worded queries. There may be stronger examples that these keyword searches missed.

## 8. Current hackathons, bounties and grants for agent payments / x402 on Solana

### Takeaway
As of 2026-12-08 I found **no open Solana hackathon specifically for agent payments or x402**:
- Colosseum's Fall 2026 hackathon (Crypto World's Fair) is in judging.
- Colosseum Eternal (an on-demand 4-week sprint) is live.
- Superteam Earn shows one small open agent bounty: 500 USDC, closing 2026-12-24.

The 2026 agent-focused events (Colosseum Agent Hackathon, February 2026) are over.

### Cited Findings
- Colosseum's hackathon page lists the "Crypto World's Fair (Fall 2026)" with status "Judging", no dates or prize figures, and no named agent or x402 track.
  - "Colosseum Eternal" shows as "Live" (263 builders): "an on-demand, four-week startup sprint" between main hackathons.
  - Select winners may join the accelerator and receive $250,000.
  - Winners are usually announced 5 to 8 weeks after the deadline. — [Colosseum hackathon page](https://www.colosseum.com/hackathon)
- The Colosseum × Solana Foundation Agent Hackathon ran 2026-02-02 to 2026-02-12, with $100,000 for the top four. **Past.** (From search snippets; not fetched directly.) — [Colosseum blog: Announcing the Agent Hackathon](https://blog.colosseum.com/announcing-colosseums-agent-hackathon/); [Solana on X](https://x.com/solana/status/2018420230427496753)
- Colosseum Frontier drew 2,857 submissions (date not shown in the snippet). **Past.** — [Solana on X](https://x.com/solana/status/2057493782048727082)
- Superteam Earn's public listings API (`/api/listings`, read 2026-12-08) returned 6 live listings. One is agent-related: "Build an Autonomous Capital Agent on Solana & Compete for $500 in Rewards", sponsor OOBE Protocol, 500 USDC, deadline 2026-12-24. — [Superteam Earn listings API](https://superteam.fun/api/listings?take=200); listing URL built from its slug: [superteam.fun/earn/listing/build-an-autonomous-capital-agent-on-solana-and-compete-for-dollar500-in-rewards](https://superteam.fun/earn/listing/build-an-autonomous-capital-agent-on-solana-and-compete-for-dollar500-in-rewards)
- The Superteam Earn homepage shows "Long Tail: build on Solana with Coingecko data", "$125K+ in prizes across five tracks", closing 15 Dec. It is not agent- or x402-specific. — [Superteam Earn](https://superteam.fun/earn/)
- A third-party GitHub issue reports that a Superteam "Agentic Engineering Grants" listing showed "Applications Paused" on 2026-10-10. This is unverified and possibly stale. — [GitHub issue (third party)](https://github.com/ilbotscomodo/superteam-earn-agent/issues/2)
- x402-specific hackathons: the Edge & Node "x402 Hackathon" ran Dec 8 to Jan 5 and is **2025 to 2026, so past/stale**. No December 2026 x402 hackathon surfaced. — [Edge & Node on X](https://x.com/edgeandnode/status/1998091687655321666); [x402hackathon.com](https://www.x402hackathon.com/)
- Context: the Solana Foundation joined the x402 Foundation at the Linux Foundation (April 2026 roundup). — [Solana Ecosystem Roundup, April 2026](https://solana.com/news/solana-ecosystem-roundup-april-2026)
- A Solana Foundation and Coinbase "Agentic Payments" webinar recap (2026-08-05) cites "roughly 200 million transactions, $50 billion in volume, and about 150,000 merchant endpoints" for x402 overall. These are vendor-reported figures. — [Solana news: Webinar recap](https://solana.com/news/webinar-recap-agentic-payments)

### Inferences
- There is no deadline pressure from a matching hackathon right now. The project can be built at learning pace, with Colosseum Eternal or the next main Colosseum hackathon as possible later targets.
- The 500 USDC OOBE bounty is "autonomous capital agent", a trading or capital-management agent, not agent payments. Check its rules before treating it as a fit. Mainnet requirements would conflict with the devnet-only rule.

### Gaps
- The Superteam listings API returned only 6 listings by default. I did not find documented filters, so other agent or x402 listings may exist (the homepage is JavaScript-rendered).
- I did not check Solana Foundation grants or Superteam regional grants pages for agent-payment programs.
- The dates and status of the next main Colosseum hackathon are not shown on the page.

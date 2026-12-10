# Agent spending limits on Solana: existing tooling vs. a custom Anchor vault program

Research date: 2026-12-08. All sources accessed 2026-12-08 unless stated. Publication dates are given where the page shows one; "undated" means the page shows none. solana.com returned HTTP 429 to direct page fetches during this session, so solana.com content was read through the Solana MCP server's doc search (which indexes solana.com pages and Solana Foundation GitHub repos).

## 1. SPL Token / Token-2022 `approve`: what it limits, how revoke works, does it apply to native SOL?

### Takeaway
`Approve` records one delegate and one total allowance on one token account. It has no time window, no per-payment cap, no destination allowlist, and only one delegate per token account. It works only on token accounts, so native SOL has to be wrapped first (wSOL). The Solana Foundation's newer Subscriptions & Allowances program (announced 2026-06-02) adds caps, expiry and recurring periods on top of it, but it is also token-only.

### Cited Findings
- `Approve` "records a delegate and an allowance on your token account: the delegate can move up to that many tokens out of your account without you signing each transfer. Revoke clears it." — [Chainstack: Solana subscriptions and allowances](https://docs.chainstack.com/docs/solana-subscriptions-and-allowances) (undated)
- "Solana's SPL Token delegate model allows only one delegate per token account. Approving a new delegate silently overwrites the previous one." This has been an open request since 2022 (solana-program-library issue #3858). — [Chainstack](https://docs.chainstack.com/docs/solana-subscriptions-and-allowances)
- The Solana docs confirm it: "each token account can only have one approved authority at a time." — [Solana docs: Subscriptions overview](https://solana.com/docs/payments/subscriptions/overview) (via Solana MCP)
- The token account stores only `delegate` and `delegated_amount` for delegation (layout: mint, owner, amount, delegate, state, delegated_amount, close_authority). There is no expiry or period field. — [Light Protocol CToken APPROVE.md, describing Token-2022-compatible approve semantics](https://github.com/Lightprotocol/light-protocol/blob/HEAD/programs/compressed-token/program/docs/ctoken/APPROVE.md)
- Only the owner can approve or revoke, and a new approval overwrites the old one. — [ZK Compression docs: Approve and Revoke](https://www.zkcompression.com/light-token/cookbook/approve-revoke) (mirrors SPL semantics). SPL token delegates cannot revoke themselves. — [Metaplex: Token Delegates](https://www.metaplex.com/docs/smart-contracts/token-metadata/delegates)
- Token-2022 keeps SPL Token's core approve behavior: same delegate and delegated_amount fields, and the owner must sign. — [Light Protocol APPROVE.md](https://github.com/Lightprotocol/light-protocol/blob/HEAD/programs/compressed-token/program/docs/ctoken/APPROVE.md)
- Native SOL can only use the Token Program interface when wrapped. Wrapped SOL accounts use the Native Mint `So11111111111111111111111111111111111111112`, and transfers move both the token balance and an equal amount of SOL. — [SPL Token docs (token.mdx)](https://github.com/Ellipsis-Labs/solana-program-library/blob/HEAD/docs/src/token.mdx). Token-2022 has its own native mint (`9pan9bMn5HatX4EJdBwg9VgCa7Uz5HL8N1m5D3NdXejP`). — [token-2022 JS test](https://github.com/solana-program/token-2022/blob/HEAD/clients/js/test/createNativeMint.test.ts)
- Wrapping workflow: create a wSOL account, transfer SOL in, call `sync_native`. To unwrap, close the account. "When unwrapping, the account must have no delegation permissions." — [Solana.py cookbook: Wrapped SOL](https://michaelhly.com/solana-py/cookbook/token-operations/wrapped-sol/)
- Solana's "spend permissions" framing is the same approve-delegate primitive, not a separate mechanism. — [Chainstack](https://docs.chainstack.com/docs/solana-subscriptions-and-allowances)
- **Subscriptions & Allowances program (Solana Foundation reference program):**
  - Announced 2026-06-02. — [Solana news: Subscriptions and allowances](https://solana.com/nl/news/subscriptions-and-allowances) (search result listing "June 2, 2026 by Solana Foundation")
  - Each (user, mint) pair gets a program-controlled Subscription Authority PDA that becomes the single SPL delegate. "The Subscription Authority cannot move funds by itself. A transfer only succeeds when it matches one of the user's active authorizations." — [Solana docs: Subscriptions overview](https://solana.com/docs/payments/subscriptions/overview)
  - Three models: fixed delegation ("spend up to a fixed total amount, optionally until an expiry time"), recurring delegation ("up to a limit that resets every period, such as daily, weekly, or monthly"), and subscription plan. — [Solana docs](https://solana.com/docs/payments/subscriptions/overview)
  - Program ID `De1egAFMkMWZSN5rYXRj9CAdheBamobVNubTsi9avR44`. Built with Pinocchio, MIT license, "audited multiple times by Cantina" (latest report file dated 2026-07-30). Supports SPL Token and Token-2022 mints. The README does not mention native SOL. MemoTransfer destinations are not supported. — [GitHub solana-program/subscriptions](https://github.com/solana-program/subscriptions)
  - A Chainstack tutorial runs a fixed delegation on devnet against this program ID. The agent has its own keypair and signs `transferFixed`, overspending fails with `AmountExceedsLimit` (0x12c), the user can `revokeDelegation` at any time, and "The agent pays its own fees when it spends, so give it a little SOL" (0.05 SOL in the tutorial). — [Chainstack: Capped onchain budgets for AI agents](https://docs.chainstack.com/docs/solana-agent-allowances-x402) (undated)
- Token-2022 also has a Permanent Delegate extension, set at the mint level. — [token-2022 permanentDelegate test](https://github.com/solana-program/token-2022/blob/HEAD/clients/js/test/extensions/permanentDelegate/initializePermanentDelegate.test.ts)

### Inferences
- For native SOL there is no "approve" at all: a plain wallet (System Program account) has no delegate field. To use `approve` or the Subscriptions program, SOL must first be wrapped into wSOL. A vault PDA that holds native SOL avoids wrapping, but then every rule has to live in your own program.
- Plain `approve` cannot express "max X per payment", "max Y per day", "only these sellers", or "pause". It only sets a total allowance, and revoke is all-or-nothing. The Subscriptions program adds per-period caps and expiry, but its README shows no per-payment cap and no seller allowlist on fixed or recurring delegations (not confirmed; see Gaps).
- The Permanent Delegate extension is an issuer-level power over every account of a mint, not a spending limit. It does not fit this use case.

### Gaps
- I could not confirm whether fixed or recurring delegations in the Subscriptions program can restrict destinations, or cap a single transfer separately from the total or period cap. The README excerpt did not say.
- The repo README does not state devnet or mainnet deployment. Devnet use is implied only by the Chainstack tutorial.
- I did not read the SPL token docs page on `approve` directly (solana.com returned 429). The approve semantics above come from SPL-compatible implementations and secondary docs.

## 2. Squads Protocol (v4 multisig / Smart Account): spending limits

### Takeaway
Squads v4 already ships audited, on-chain spending limits on mainnet and devnet. A limit covers SOL or an SPL mint, an amount per period (one-time, daily, weekly, monthly), a chosen subset of members who can use it, and an optional destination allowlist. Members spend under the limit without a proposal or vote. The newer Squads Smart Account program (also on mainnet and devnet) has the same fields plus an expiration.

### Cited Findings
- **v4 program:**
  - Program ID `SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf` on both Solana Mainnet-beta and Devnet.
  - Features: "time locks, spending limits, roles, sub-accounts...".
  - Audits by OtterSec, Neodyme and Trail of Bits, plus Certora formal verification. Verifiable build. AGPL-3.0.
  - Source: [GitHub Squads-Protocol/v4](https://github.com/Squads-Protocol/v4)
- "Spending Limits are made for certain members to not have to create a proposal transaction." Limits are created, modified and removed with Config Transactions. — [Squads docs: spending limits reference](https://docs.squads.so/main/development/reference/spending-limits) (undated)
- **Fields and periods (from a search summary of the Squads docs and API pages):**
  - Periods are one-time, daily, weekly and monthly; the Squads API also offers yearly. Non-one-time limits "reset on a fixed schedule" and unused amounts don't carry over.
  - Destinations are an optional allowlist.
  - `members: null` applies the limit to all members; an array restricts it.
  - For a controlled multisig, adding a limit is "at the discretion of the Config Authority".
  - Sources: [Squads docs: spending limits settings](https://docs.squads.so/main/navigating-your-squad/settings/spending-limits); [add spending limit instruction](https://docs.squads.so/main/development/typescript/instructions/controlled-multisig-instructions/add-spending-limit); [Squads blog: spending limits](https://squads.so/blog/spending-limits)
- The v4 SDK's `spendingLimitUse` takes `mint` ("Provide if `spendingLimit` is for an SPL token, omit if it's for SOL"), `amount`, `destination` and an optional `memo`. The transaction is signed by `[feePayer, member]` only. — [Squads v4 SDK spendingLimitUse.ts (rpc)](https://github.com/Squads-Protocol/v4/blob/HEAD/sdk/multisig/src/rpc/spendingLimitUse.ts); [instructions version](https://github.com/Squads-Protocol/v4/blob/HEAD/sdk/multisig/src/instructions/spendingLimitUse.ts)
- **Smart Account program:**
  - Program ID `SMRTzfY6DfH5ik3TKiyLFfXexV8uSG3d2UksSCYdunG` on Mainnet-beta and Devnet.
  - Features: "atomic policy enforcement and execution", rent-free wallet creation, and custom policy programs.
  - Audited by OtterSec and Certora (with formal verification). Version 0.1.0. The `@sqds/smart-account` SDK is "not yet published"; `@sqds/smart-account-core` exists.
  - Source: [GitHub Squads-Protocol/smart-account-program](https://github.com/Squads-Protocol/smart-account-program)
- The Smart Account `SpendingLimit` type has these fields:
  - `mint` (the System Program address means SOL)
  - `amount`
  - `period: 'oneTime' | 'day' | 'week' | 'month'`
  - `remainingAmount`, `lastReset`
  - `signers[]`, `destinations[]`, `expiration`
  - Source: [smart-account-core types.ts](https://github.com/Squads-Protocol/smart-account-program/blob/HEAD/sdk/smart-account-core/src/types.ts)
- `addSpendingLimitAsAuthority` lets a settings authority add a limit directly, with seed, accountIndex, mint, amount, period, signers, destinations and expiration. — [addSpendingLimitAsAuthority.ts](https://github.com/Squads-Protocol/smart-account-program/blob/HEAD/sdk/smart-account/src/rpc/addSpendingLimitAsAuthority.ts)
- Agent-adjacent Squads products:
  - The Squads developer API (including "Grid") exposes spending-limit endpoints. — [developers.squads.so spending limits](https://developers.squads.so/api-reference/spending-limits/create-a-spending-limit); [Grid v1 spending limits](https://developers.squads.so/grid/v1/api-reference/endpoint/spending-limits/post)
  - The consumer wallet "Fuse" is built on Squads and lists "programmable spending limits". — [solana.com/wallets](https://solana.com/wallets) (directory updated July 16, 2026)

### Inferences
- Squads covers most of the planned rule set on-chain for native SOL: a period cap, a destination allowlist ("allowlist of sellers"), and a restricted set of keys that can spend ("agent key"). Removing a limit or member works as a pause. The owner's wallet acts as settings or config authority, and funds live in a vault PDA.
- From the fields listed above, I saw no separate per-payment cap on a Squads spending limit; the amount applies to the whole period. Periods reset on a fixed schedule (tracked with `lastReset`), not a rolling 24-hour window. A per-payment cap plus a rolling window would be real, if small, differences in a custom program.
- Squads is a general multisig, so the full rule set lives in large audited programs. Reading and understanding them is harder than reading a 200–400 line single-purpose program.

### Gaps
- I could not load the Squads docs page that lists exact period semantics. The direct fetch of the create-spending-limit page returned 404, and the reference page had no field list. "Fixed schedule, no carry-over" comes from a search summary, not a page I read in full.
- No dedicated Squads "AI agent" product was confirmed. Only the API/Grid spending-limit endpoints were seen.

## 3. Agent-wallet providers, smart wallets and session keys: on-chain vs. off-chain enforcement

### Takeaway
There are two families. On-chain programs (Swig, Squads, the Subscriptions program, and partially MagicBlock session keys) enforce limits in a Solana program anyone can verify. Hosted wallet providers (Turnkey, Privy, Coinbase CDP, Para, Dynamic, Phantom embedded wallets, Crossmint on Solana, Lit Vincent) enforce policy off-chain in their enclave or MPC service before signing. Their published Solana policy examples are per-transaction caps and allowlists, with no cumulative daily cap. Solana Keychain is a signing interface, not a policy engine.

### Cited Findings

**Summary table** (on-chain = rule checked by a Solana program on every transaction; off-chain = the provider refuses to sign)

| Option | Enforcement | Limits seen for Solana | Devnet | Open source |
|---|---|---|---|---|
| Swig | On-chain ([repo](https://github.com/anagrambuild/swig-wallet)) | SOL and token limits, optional recurring windows, destination-scoped limits, program allowlists, session keys | Yes, same program ID ([repo](https://github.com/anagrambuild/swig-wallet)) | AGPL-3.0 |
| Squads v4 / Smart Account | On-chain ([v4](https://github.com/Squads-Protocol/v4)) | SOL or SPL limit per period, members, destinations, expiration | Yes | AGPL-3.0 |
| Subscriptions & Allowances | On-chain ([repo](https://github.com/solana-program/subscriptions)) | Token total cap and expiry; recurring per-period cap | Used on devnet in a tutorial ([Chainstack](https://docs.chainstack.com/docs/solana-agent-allowances-x402)) | MIT |
| MagicBlock session keys | On-chain token plus checks your program must make ([docs](https://docs.magicblock.gg/pages/tools/session-keys/how-do-session-keys-work)) | Expiry and instruction scope; spending limits are up to your program | Not stated | GPL-3.0-or-later ([crate](https://docs.rs/session-keys)) |
| Turnkey | Off-chain, in an enclave ([Turnkey blog](https://www.turnkey.com/blog/turnkey-policy-engine-guardrails-web3-transactions)) | Per-tx SOL/SPL amount, recipient, program ([docs](https://docs.turnkey.com/features/policies/examples/solana.md)) | Not stated | No (hosted) |
| Privy | Off-chain, before key reassembly in a secure environment ([Privy blog](https://privy.io/blog/policy-engine)) | Per-instruction lamports cap, recipient and program allowlists, fixed time window ([docs](https://docs.privy.io/controls/policies/example-policies/solana.md)) | Not stated | No (hosted) |
| Coinbase CDP | Off-chain policy engine ([docs](https://docs.cdp.coinbase.com/wallets/security-and-policies/policy-engine/solana-policies.md)) | Per-tx `solValue`, address, mint and program allowlists, network | CDP lists Solana Devnet for x402 ([CDP network support](https://docs.cdp.coinbase.com/x402/network-support.md)) | No (hosted) |
| Crossmint (Solana) | Docs: Solana delegated signers are "basic"; advanced permissions "coming soon" ([docs](https://docs.crossmint.com/wallets/advanced/delegated-keys)) | Not yet token-specific on Solana | Not stated | No |
| Para | Off-chain, before signing ([v3 docs](https://docs.getpara.com/v3/rest/permissions)) | v3 lists Solana; v2 says Solana not evaluated (conflict) | Not stated | No |
| Dynamic | Off-chain MPC server wallets ([docs](https://www.dynamic.xyz/docs/overview/agents/overview)) | Marketing lists spending limits and time restrictions; Solana coverage unconfirmed | Not stated | No |
| Phantom embedded (Connect) | Simulate, then check policy ([docs](https://docs.phantom.com/spending-limits.md)) | Per-app limits set by the user | Not stated | No |
| Solana Keychain | None; signing interface only ([Solana docs](https://solana.com/docs/tools/keychain)) | n/a | n/a | Yes (Solana Foundation repo) |

**Swig**
- "Smart wallet infrastructure for programmable money movement". Wallets have roles with permissions over programs, tokens and amounts.
- "Policies are enforced by the program itself, so there is no server in the path deciding what a wallet can do."
- Action types include "SOL and token spend limits, with optional recurring windows", destination-scoped limits, program scope, staking limits, sub-accounts, and session variants of Ed25519, secp256k1 and secp256r1 keys.
- Program `swigypWHEksbC64pWKwah1WTeh9JXwx8H1rJHLdbQMB` is linked on Mainnet and Devnet. AGPL-3.0, Anagram Ltd. Audits: Accretion (2025) and Halborn (August 2026).
- Source: [GitHub anagrambuild/swig-wallet](https://github.com/anagrambuild/swig-wallet)
- The Swig agent skill example sets a 0.5 SOL spend limit on a new authority. — [skills.sh swig-smart-wallet](https://skills.sh/anagrambuild/swig-ts/swig-smart-wallet)

**Turnkey**
- Solana policy fields include `solana.tx.transfers` (from, to, amount in lamports), `solana.tx.spl_transfers` (with `token_mint`, visible only for TransferChecked), `program_keys`, `instructions`, and V1 fields such as `priority_fee_lamports`.
- Example caps a transfer: `t.amount > 0 && t.amount <= 10000000` (0.01 SOL). Recipient allowlist: `transfers.all(transfer, transfer.to == '<RECIPIENT>')`.
- The page shows no cumulative, daily or time-window limit.
- It warns that sponsorship and fee values added after evaluation can bypass a fee cap if the field is omitted.
- Source: [Turnkey docs: Solana policy examples](https://docs.turnkey.com/features/policies/examples/solana.md) (undated)
- Turnkey says its engine runs in a hardware enclave and rejects unauthorized requests before a signature exists. — [Turnkey blog: policy engine](https://www.turnkey.com/blog/turnkey-policy-engine-guardrails-web3-transactions) (via search summary). A Turnkey + Helius tutorial walks through an API-only user for a bot and "Limit Your Bot via Policies". — [Helius blog, Feb 3, 2025](https://www.helius.dev/blog/how-to-build-a-secure-ai-agent-on-solana) (2025, possibly stale)

**Privy**
- Policies are ordered ALLOW/DENY rules.
- Solana conditions include:
  - `solana_system_program_instruction` `Transfer.lamports lte` and `Transfer.to in`
  - `solana_program_instruction` `programId in`
  - `solana_token_program_instruction` `TransferChecked.amount lte` and `.mint eq`
  - a fixed time window via `system.current_unix_timestamp gte/lt`
- The page describes no cumulative or daily limits.
- Policies fail closed when an address must be read from an Address Lookup Table. A later broad ALLOW rule can override an earlier cap.
- Source: [Privy docs: Solana example policies](https://docs.privy.io/controls/policies/example-policies/solana.md) (undated)
- Privy says policies are "enforced before your private key is reassembled inside the secure execution environment". — [Privy blog: policy engine](https://privy.io/blog/policy-engine) (via search summary)

**Coinbase CDP**
- Solana criteria: `solAddress` (recipient allowlist), `solValue` (max lamports), `mintAddress`, `splAddress`, `programId`, `solNetwork`, `solMessage`.
- Operations: `signSolTransaction`, `sendSolTransaction`, `signSolMessage`, plus end-user variants.
- No cumulative or daily limits are described.
- Source: [CDP docs: Solana policies](https://docs.cdp.coinbase.com/wallets/security-and-policies/policy-engine/solana-policies.md) (undated)
- If no rule matches, the request is rejected. Network criteria apply only to send operations. — [CDP policy engine overview](https://docs.cdp.coinbase.com/policy-engine/overview) (via search summary)
- AgentKit has a Solana keypair wallet provider. — [@coinbase/agentkit 0.9.1 solanaKeypairWalletProvider.d.ts](https://app.unpkg.com/@coinbase/agentkit@0.9.1/files/dist/wallet-providers/solanaKeypairWalletProvider.d.ts)

**Crossmint**
- "for Solana smart wallets, an advanced permissions system is coming soon. Currently, delegated signers have basic transaction capabilities" (token-specific restrictions planned). — [Crossmint docs: delegated keys](https://docs.crossmint.com/wallets/advanced/delegated-keys) (undated; Solana delegated signers added Feb 2025 per [changelog 2025-02-26](https://docs.crossmint.com/changelog/2025-02-26))
- Crossmint marketing says limits are "enforced directly by the wallet's smart contract", without Solana specifics. — [Crossmint Agent Wallets](https://www.crossmint.com/products/agentic-wallets) (via search summary)

**Para**
- The v2 (LTS) docs say permission policies evaluate only EVM transactions and Solana is not yet supported. The v3 docs say Permissions now covers EVM, Solana, Cosmos, Stellar and Sui. Denied requests are refused before signing.
- Sources: [Para v2 permissions](https://docs.getpara.com/v2/concepts/permissions); [Para v3 permissions](https://docs.getpara.com/v3/rest/permissions) (via search summary; the versions conflict)

**Dynamic**
- Server wallets use MPC key shares, with SDKs for EVM and Solana. Dynamic describes "spending limits, approved contracts, and time-based restrictions". — [Dynamic agents overview](https://www.dynamic.xyz/docs/overview/agents/overview); [Dynamic server wallets](https://www.dynamic.xyz/features/server-wallets) (via search summary; Solana-specific policy coverage not confirmed)

**Phantom**
- Embedded-wallet spending limits are per app and set by the user during Phantom Connect or in settings. "If the spending limit is exceeded, the transaction is rejected with a custom error."
- The page says limits are "enforced on-chain", but the steps it describes are simulate, check against the policy, then approve or reject (conflict noted).
- Source: [Phantom docs: spending limits](https://docs.phantom.com/spending-limits.md) (undated)
- A search snippet attributes a default "$1,000 USD per app per day" to Phantom's help center. I did not read that page, and the docs page I read gives no default. — [Phantom help: transfer out of embedded wallet](https://help.phantom.com/hc/en-us/articles/45889364229779-Transfer-crypto-out-of-your-embedded-wallet-in-Phantom)
- The Phantom MCP server creates a separate agent wallet, "isolated from your personal Phantom wallet". The agent "can only spend what you send to its wallet". No spending-limit or approval flow is described. — [Phantom docs: MCP account types](https://docs.phantom.com/phantom-mcp-server/account-types) (undated)
- Auto-Confirm is a consumer-extension feature that signs automatically for a connected app the user enables. — [Phantom blog: auto-confirm](https://phantom.app/learn/blog/auto-confirm) (undated; via search summary)

**Solana Keychain**
- One `SolanaSigner` interface across backends: Memory, HashiCorp Vault, AWS KMS, GCP KMS, Fireblocks, Privy, Turnkey, CDP, Crossmint, Dfns, Para, Openfort, Utila. — [Solana docs: Signing in Production](https://solana.com/docs/core/transactions/signing-in-production); [Keychain docs](https://solana.com/docs/tools/keychain)
- Best practice: "Use a low-balance operational ('hot') signer for frequent, automated transactions" and keep a separate cold signer. — [Keychain production best practices](https://solana.com/docs/tools/keychain/production-best-practices)
- "The audit covers code through the v1.0.0 tag." — [Chainstack: solana-keychain](https://docs.chainstack.com/docs/solana-keychain-signing)

**Lit Protocol Vincent**
- Lit's blog describes USD-denominated cumulative daily caps enforced through Lit's distributed key management. There is a `@lit-protocol/vincent-policy-spending-limit` package. One article lists Solana as a roadmap item. — [Lit blog: user-owned guardrails](https://spark.litprotocol.com/user-owned-guardrails-for-ai-agents/); [Blockworks](https://blockworks.com/news/lit-protocol-vincent-ai-agents) (via search summary; Solana support not confirmed)

**MagicBlock / Gum session keys**
- A session is an ephemeral keypair plus a session-token PDA that records expiry and scope. Transactions signed by the ephemeral key are "validated in the target program for their validity, expiry and scope".
- Program ID `KeyspM2ssCJbqUhQ4k7sveSiY4WjnYsrXkC8oDbwde5`. The client's `createSession` takes a target program and an optional lamports top-up.
- Sources: [MagicBlock docs: how session keys work](https://docs.magicblock.gg/pages/tools/session-keys/how-do-session-keys-work); [integration guide](https://docs.magicblock.gg/pages/tools/session-keys/integrating-sessions-in-your-program.md); [session-keys crate](https://docs.rs/session-keys) (via search summary)

**Solana Developer Platform (SDP)**
- API keys have a wallet scope that "SDP checks ... each time it signs". Signatures outside the scope get `403 wallet_out_of_scope`. Sandbox projects run on devnet, production on mainnet-beta. — [SDP docs](https://docs.platform.solana.com/docs/wallet-operations/policies) (undated)
- A search result titled "Wallet policies" (platform.solana.com/docs/payments/wallet-policies) suggests SDP also has daily caps and destination allowlists. That page returned 429, so this is unverified.

**Metaplex Agent Registry**
- An agent is an MPL Core asset with a keyless PDA wallet. An off-chain "executive" signs through Core's Execute hook "with broad operational authority". The owner can revoke the executive. No spending limits are described. — [Metaplex: What is an agent](https://www.metaplex.com/docs/agents/what-is-an-agent)

**Payment channels**
- The Solana Foundation publishes an open-source payment-channels program: "You set a cap. Your agent spends against it. Settlement happens in batches." — [Solana news: Payment Channels](https://solana.com/news/payment-channels-1-million-payments-per-second); program at github.com/solana-foundation/payment-channels

### Inferences
- The hosted providers' published Solana examples cap one transaction, not a running daily total. A "max 0.5 SOL per day across many payments" rule is either not offered for Solana or not documented in what I read. The exception is Lit, whose Solana support is unconfirmed.
- Off-chain policy means you trust the provider's enclave or MPC service and its uptime. On-chain policy means anyone can read the program and verify the rule. Swig and Squads are the closest existing match to the learner's design (on-chain, SOL, recurring limit, destination limit, devnet).
- Session keys (MagicBlock) solve "don't pop up Phantom for every action", but the spending rules still have to be written in your own program. That is the same work as the learner's design.

### Gaps
- Exact Swig semantics are unread: whether "recurring windows" are rolling or fixed-reset, and whether a per-transaction cap exists separately from the window cap. I read only the README summary.
- Turnkey, Privy and CDP devnet behavior for Solana policies was not stated on the pages read. I could not confirm whether they offer any cumulative or velocity limits for Solana outside the examples shown.
- Phantom's enforcement location and default cap are unresolved (conflicting statements).
- The SDP wallet-policies page could not be read (HTTP 429).
- Gum session-key program IDs differ across versions (older `gpl_session` vs. current `session-keys`).

## 4. Agent frameworks on Solana: how they hold keys and whether they enforce limits

### Takeaway
The mainstream frameworks (SendAI Solana Agent Kit, its MCP server, ElizaOS, GOAT) load a raw private key from an environment variable and enforce no spending limits of their own. Limits come from outside: a low-balance dedicated wallet, an on-chain program, or a hosted policy engine. Phantom's MCP server gives the agent a separate wallet that is limited only by its funded balance.

### Cited Findings
- The Solana docs list Solana Agent Kit, Send AI Skills, Eliza Framework and GOAT Toolkit as payment-capable agent frameworks. — [Solana docs: Payments developer tools](https://solana.com/docs/payments/developer-tools)
- The Solana docs warn: "Know that your agent has a private key and thus can access the funds in your wallet. If someone can chat with your agent and it has a transfer action for example users can probably get it to transfer them your funds." They also say to test on devnet first. — [Solana docs: Intro to AI tools](https://solana.com/developers/guides/getstarted/intro-to-ai)
- Solana Agent Kit builds a `KeypairWallet` from a base58 secret key at initialization. — [solana-agent-kit README (v2.0.8 on unpkg)](https://unpkg.com/solana-agent-kit@2.0.8/README.md) (older version; check the current README). No built-in spending limits were found.
- SendAI's `solana-mcp` server reads `SOLANA_PRIVATE_KEY` (plus `RPC_URL`) from `.env` or the Claude Desktop `env` block, and advises "a dedicated wallet for agent operations". — [solana-mcp 1.0.1 README](https://unpkg.com/solana-mcp@1.0.1/README.md) (mirror of an older version)
- The ElizaOS Solana plugin reads a base58 key from `SOLANA_PRIVATE_KEY` (alias `WALLET_PRIVATE_KEY`) and offers a public-key-only read mode. Its docs advise a secrets service, "a dedicated low-balance wallet", and testing on devnet first. — [ElizaOS plugin-solana docs](https://elizaos.github.io/knowledge/docs/plugin-registry/defi/solana.md); [docs.elizaos.ai](https://docs.elizaos.ai/plugins/defi/solana)
- GOAT pairs a Solana keypair with `solana({ keypair })` from `@goat-sdk/wallet-solana`. — [Alchemy guide](https://www.alchemy.com/pt-BR/blog/how-to-build-solana-ai-agents-in-2026). An Alchemy comparison says GOAT development has stalled, with no `main` activity since Aug 2025 and the last `@goat-sdk/core` release in May 2025. — [Alchemy: Solana Agent Kit vs GOAT vs ElizaOS](https://www.alchemy.com/pt-BR/overviews/solana-agent-kit-vs-goat-vs-elizaos)
- The Phantom MCP server gives the agent its own wallet, isolated from the user's, that "starts with a zero balance". — [Phantom docs](https://docs.phantom.com/phantom-mcp-server/account-types)
- The Solana Foundation's `pay` CLI ("pay.sh") wraps tools like curl, codex and claude. On a 402 challenge, "`pay` asks your local wallet to approve signing". — [Solana docs: Agentic Payments](https://solana.com/docs/payments/agentic-payments) (via Solana MCP)
- Third-party policy layers exist, for example a Kova tutorial with "max 1 SOL per transaction and max 10 SOL per day". That tutorial uses an in-memory counter store flagged `dangerouslyAllowInProduction`. — [Kova payment-agent tutorial](https://kova-wallet.github.io/kova/tutorials/payment-agent.html) (via search summary; not verified)

### Inferences
- Today's default pattern in agent frameworks is "the key holds the money". The learner's design flips this ("the agent key holds no money and can only ask the program to pay"). That is a real, explainable difference from how these frameworks are usually set up.
- A framework can still drive the learner's program. The agent key only needs to sign the program's `pay` instruction, so any framework that can sign a custom instruction works.

### Gaps
- I did not inspect current Solana Agent Kit (v2.x latest) source for any newly added limit or policy hooks. The README read was an older mirror.
- Whether the Solana Foundation's docs-only Solana MCP server touches keys was not re-verified externally. This repo's own config describes it as having "no key, no wallet access".

## 5. x402 on Solana: facilitators, devnet, Solana's share, and the Solana Foundation's stance

### Takeaway
x402 is an HTTP 402 pay-per-request standard, incubated by Coinbase's CDP team and now maintained by the x402 Foundation. Solana is its largest chain by most 2026 measures (about 70% of monthly volume in mid-August 2026 per x402scan; over 90% in one September week per Artemis), but the activity is concentrated and partly non-economic. Devnet works through the free x402.org facilitator, CDP, or a self-hosted Kora facilitator. The Solana Foundation actively promotes x402 alongside its own pay.sh, MPP, payment channels and the Subscriptions program.

### Cited Findings
- The solana.com/x402 page shows "37M+ Transactions on Solana", "20K+ Buyers and Sellers" and "70% Monthly Volume on Solana" (undated stats). It says x402 was "incubated by the Coinbase Development Platform team" and that x402.org is "maintained by the x402 Foundation". Listed ecosystem: PayAI ("Solana facilitator for x402 payments"), Corbits, Faremeter, x402scan, T54, CDP Wallet, Privy, x402Secure, "MCP with x402", and Solana templates. — [solana.com/x402](https://solana.com/x402) (via Solana MCP; undated)
- Solana docs: "A facilitator is an architectural role, not a required third party. You can use a managed service, operate a separate facilitator, or self-facilitate inside your resource server." x402 V2 defines `/supported`, `/verify` and `/settle`. Resource servers should check `/supported` before advertising a network. — [Solana docs: Become an x402 Facilitator](https://solana.com/docs/tools/x402-facilitator)
- The x402-next template accepts only `solana-devnet` and `solana` as network names. With the testnet-only default facilitator, mainnet requests fail with "The facilitator did not provide a fee payer for network: solana." — [Solana X402 Next.js template](https://solana.com/developers/templates/x402-template)
- CDP lists Solana Devnet (`solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1`) with the `exact` scheme. The x402.org facilitator is free, testnet-only, needs no API key, and supports Base Sepolia and Solana Devnet. — [CDP x402 network support](https://docs.cdp.coinbase.com/x402/network-support.md); [CDP facilitator docs](https://docs.cdp.coinbase.com/x402/seller/facilitator.md) (via search summary)
- Kora can act as a gasless x402 facilitator. The official demo runs on `solana-devnet`, and "Users pay in USDC without needing SOL for gas fees". — [Solana docs: x402 Integration with Kora](https://solana.com/docs/tools/kora/guides/x402)
- Solana's share of x402 activity (2026):
  - About 70% of monthly x402 volume by mid-August 2026, per x402scan. — [Crypto Briefing](https://cryptobriefing.com/solana-x402-market-share-dominance/)
  - In early September 2026 Solana passed Base in x402 transaction count and volume for the first time in six months, with over 90% of transactions in the latest week (Artemis via SolanaFloor). — [Crypto Briefing](https://cryptobriefing.com/solana-surpasses-base-x402-transactions/); [Solana Compass](https://solanacompass.com/news/solana-flips-base-in-daily-x402-transactions-for-the-first-time-in-six-months)
  - Earlier in 2026, about 49%. — [SolanaFloor](https://solanafloor.com/news/solana-commands-49-of-x402-market-share-as-the-race-for-micropayment-dominance-intensifies) (date not captured)
  - Another report gives 76% over four weeks (23.2M transactions). — [Solana Compass](https://solanacompass.com/news/solana-processes-76-of-all-x402-ai-agent-transactions-232-million-in-four-weeks) (date not captured)
  - Concentration caveat: about 68.7% of Solana x402 transactions went through Dexter, and Artemis data suggests much of the activity may not reflect real economic demand. — [Crypto Briefing](https://cryptobriefing.com/solana-surpasses-base-x402-transactions/) (via search summary). TRM Labs has a methodology piece on measuring agent payments. — [TRM Labs blog](https://www.trmlabs.com/trm-tech-blog/whos-actually-paying-measuring-ai-agent-payments-onchain)
- Solana Foundation stance and resources:
  - The Agentic Payments docs say x402 "has emerged as an early" standard, and promote pay.sh, which handles both MPP and x402 `402` challenges. — [Solana docs: Agentic Payments](https://solana.com/docs/payments/agentic-payments) (via Solana MCP)
  - Payment channels support x402 `upto`, x402 batch-settlement and MPP sessions. — [Solana news: Payment Channels](https://solana.com/news/payment-channels-1-million-payments-per-second)
  - Allowances are framed as "the standing-budget complement to x402". — [Chainstack](https://docs.chainstack.com/docs/solana-agent-allowances-x402)
  - The March 2026 ecosystem roundup lists x402 adoption by QuickNode, Messari, Alchemy and others. — [Solana Ecosystem Roundup: March 2026](https://solana.com/news/solana-ecosystem-roundup-march-2026)

### Inferences
- x402 standardizes how an agent pays a seller per request. It does not limit how much the agent spends; that is the wallet's job. The learner's vault program is the budget side, and x402 would be the payment-request side. They are complementary, not competing.
- Most x402 payments on Solana are USDC (SPL token) transfers. A native-SOL vault would not plug into standard x402 `exact` flows without a custom scheme or a wrapping/swap step (not verified).
- Share figures vary by metric and week. For a public post, cite one dated figure with its source and add the concentration caveat.

### Gaps
- No December 2026 share figure was found. The latest is September 2026.
- PayAI and Corbits devnet support was not confirmed (check each facilitator's `/supported` endpoint).
- I could not confirm whether any x402 scheme on Solana pays in native SOL rather than SPL tokens.

## 6. Owner experience: does the owner's Phantom wallet need to stay connected or approve each payment?

### Takeaway
No. In a vault-PDA-plus-agent-key design, the owner's Phantom signs only setup, rule changes, pause/unpause and withdraw. The agent's own keypair signs each "please pay" instruction, and the program "signs" for the vault PDA internally. Existing systems work the same way: Squads spending limits, the Subscriptions program and Metaplex agent delegation.

### Cited Findings
- A PDA has no private key; only the program that owns it can sign for it. Anchor: "the creation of an account requires its signature which for PDAs only the currently executing program can provide." — [Anchor accounts derive docs](https://github.com/solana-foundation/anchor/blob/HEAD/lang/derive/accounts/src/lib.rs)
- Programs authorize PDA transfers "by signing the CPI with the PDA's seeds". — [Anchor docs: transfer tokens (PDA authority)](https://github.com/solana-foundation/anchor/blob/HEAD/docs-v2/src/content/docs/v1/tokens/spl-token-basics/transfer-tokens.mdx)
- Squads: spending-limit use is signed by `[feePayer, member]` only, with no proposal and no other members. — [Squads v4 SDK](https://github.com/Squads-Protocol/v4/blob/HEAD/sdk/multisig/src/rpc/spendingLimitUse.ts); [Squads docs](https://docs.squads.so/main/development/reference/spending-limits)
- Subscriptions program: "The agent gets its own keypair and draws against the budget without you signing each payment; the program enforces the cap and you can revoke at any time." — [Chainstack](https://docs.chainstack.com/docs/solana-agent-allowances-x402)
- Metaplex agents: "The owner doesn't need to approve every action", and the owner can revoke the executive. — [Metaplex: What is an agent](https://www.metaplex.com/docs/agents/what-is-an-agent)
- Contrast, a per-payment approval model: pay.sh "asks your local wallet to approve signing" on each 402 challenge. — [Solana docs: Agentic Payments](https://solana.com/docs/payments/agentic-payments)
- Implementation gotcha for a SOL vault: if the vault PDA stores data (an Anchor `#[account]`), it is owned by your program. `system_program::transfer` out of it fails with "Transfer: `from` must not carry data", so you must move lamports directly. `system_program::transfer` with `invoke_signed` works only for data-less PDAs (`SystemAccount`). — [Chainstack: PDAs and CPIs](https://docs.chainstack.com/docs/solana-program-derived-addresses-and-cross-program-invocations)

### Inferences
- Owner flow: connect Phantom once to `initialize` (create vault plus config with caps, allowlist and agent pubkey) and `deposit`. After that, reconnect only to `update_rules`, `pause`/`unpause`, `revoke_agent` or `withdraw`. Phantom does not need to stay connected.
- Agent flow: a script or server holding the agent keypair signs `pay(amount, seller)`. The program checks signer == stored agent, not paused, amount ≤ per-payment cap, rolling-day total ≤ daily cap, seller in allowlist. It then moves lamports from the vault PDA.
- Safety posture: if the agent key leaks, the attacker can spend at most the configured caps, only to allowlisted sellers, until the owner pauses or rotates the key. This is the same blast-radius argument Squads, Swig and the Subscriptions program make.
- Splitting the vault into a data-less SOL PDA (`SystemAccount`) and a separate config PDA lets the program use `system_program::transfer` with `invoke_signed`. Keeping SOL in the data PDA requires direct lamport edits, and the vault must stay rent-exempt.

### Gaps
- I did not verify Phantom-specific UX (e.g., whether Phantom shows the custom instruction's details clearly) for owner-side rule-change transactions.

## 7. Who pays the agent's transaction fees? Can a PDA be the fee payer?

### Takeaway
A PDA cannot be the fee payer. The fee payer must sign the transaction, and it must be a System-Program-owned account (or a nonce account); PDAs cannot produce transaction-level signatures. Realistic options: give the agent key a small SOL balance (the simplest, and what the official-style tutorial does), sponsor fees through Kora or another fee payer, or have the program reimburse the agent from the vault per payment (custom, capped).

### Cited Findings
- During fee validation, the fee-payer "Account must be a system account or nonce account, otherwise `InvalidAccountForFee`". Lamports must cover `min_balance + total_fee`, and the account must stay rent-exempt after the fee. — [Solana docs: Transaction Pipeline](https://solana.com/docs/core/transactions/transaction-pipeline)
- Transaction errors include `MissingSignatureForFee` ("Transaction requires a fee but has no signature present") and `InvalidAccountForFee` ("This account may not be used to pay transaction fees"). — [solana-sdk transaction-error](https://github.com/anza-xyz/solana-sdk/blob/HEAD/transaction-error/src/lib.rs)
- "Any EOA that signs the transaction can be the fee payer which enables native fee sponsorship." — [Solana Cookbook: Fee Sponsorship](https://solana.com/developers/cookbook/transactions/fee-sponsorship). "The first account in accountKeys is always the fee payer." — [Solana docs: Fee Abstraction](https://solana.com/docs/payments/send-payments/payment-processing/fee-abstraction)
- Agent-holds-SOL pattern: "The agent pays its own fees when it spends, so give it a little SOL" (0.05 SOL in the devnet tutorial). — [Chainstack](https://docs.chainstack.com/docs/solana-agent-allowances-x402)
- **Kora:**
  - Kora "introspects Solana transactions", checks them against configured rules, and "co-signs the transaction as the fee payer". — [Solana docs: Kora overview](https://solana.com/docs/tools/kora/getting-started)
  - Config includes `max_allowed_lamports`, `max_signatures`, `allowed_programs`, `allowed_tokens`, `disallowed_accounts`, per-wallet transaction limits, and a `fee_payer_policy` that blocks the fee payer from being used as a transfer source, approver and so on by default. — [Kora quick start](https://solana.com/docs/tools/kora/getting-started/quick-start); [Kora configuration](https://solana.com/docs/tools/kora/operators/configuration); [Kora operators](https://solana.com/docs/tools/kora/operators)
  - Signers can be a local private key, Turnkey, Privy or HashiCorp Vault. "Your signer keypair has direct access to your SOL funds used for paying transaction fees." — [Kora signers (last updated 2025-08-22)](https://solana.com/docs/tools/kora/operators/signers)
  - Install with `cargo install kora-cli`; client `@solana/kora`. — [Solana docs: Fee Abstraction](https://solana.com/docs/payments/send-payments/payment-processing/fee-abstraction)
  - The Kora x402 demo runs on `solana-devnet`. — [Solana docs: x402 with Kora](https://solana.com/docs/tools/kora/guides/x402)
- SDP has a fee sponsor that "sits outside wallet scope". — [SDP docs](https://docs.platform.solana.com/docs/wallet-operations/policies)

### Inferences
- Options for the learner's devnet project, from simplest to most involved:
  1. **Agent key holds a little devnet SOL for fees only.** This is the simplest, and it keeps "agent holds no spending money" mostly true, because the fee float cannot pay sellers through the program. It is still a small drainable balance if the key leaks.
  2. **Vault reimburses fees.** The `pay` instruction also moves a fixed small lamport amount to the agent key, capped per call and counted toward the daily cap. This keeps the agent self-funding, but adds a drain path that must be bounded.
  3. **Kora (self-hosted on devnet) as fee payer.** The agent key then holds zero SOL. This adds running a Kora node with its own funded signer, plus `allowed_programs` set to the learner's program ID. It is a good "stretch" step, but more moving parts.
- The owner's Phantom wallet could also be the fee payer, but that requires the owner to sign each transaction, which defeats the design.

### Gaps
- Exact current devnet fee per signature was not re-verified in this session (check the Solana fees docs before quoting a number).
- I did not confirm whether a public hosted Kora endpoint on devnet exists for general use. The docs describe self-hosting.

## 8. Net: what would a learner's custom Anchor program duplicate, and what would it honestly add?

### Takeaway
Most of it already exists, audited and on devnet. Squads v4 and Smart Account spending limits and Swig roles already provide on-chain SOL spending caps per period, destination allowlists, and restricted signer keys. The Subscriptions program adds caps, expiry and periods for tokens. A learner's program adds no new security primitive. Its honest value is a small, single-purpose, readable re-implementation for native SOL, with a few design choices not seen in the docs read: a separate per-payment cap alongside a period cap, a rolling (not fixed-reset) 24h window, and an explicit pause flag. Plus the public learning trail. It must be presented as an unaudited devnet learning project, not a product.

### Cited Findings
- **On-chain, SOL-capable, devnet-deployed and audited options exist:**
  - Squads v4 (`SQDS4ep65...`, mainnet and devnet; OtterSec, Neodyme, Trail of Bits, Certora). — [GitHub v4](https://github.com/Squads-Protocol/v4)
  - Squads Smart Account (`SMRTzfY6...`, mainnet and devnet; SpendingLimit with SOL via the System Program address, `period` oneTime/day/week/month, `signers`, `destinations`, `expiration`). — [repo](https://github.com/Squads-Protocol/smart-account-program); [types.ts](https://github.com/Squads-Protocol/smart-account-program/blob/HEAD/sdk/smart-account-core/src/types.ts)
  - Swig (`swigyp...`, mainnet and devnet; SOL and token limits with recurring windows, destination limits, program scope, session keys; Accretion and Halborn audits). — [GitHub swig-wallet](https://github.com/anagrambuild/swig-wallet)
- **The token-only on-chain option** is the Subscriptions & Allowances program (SPL Token and Token-2022; fixed and recurring delegations; Cantina-audited; MIT). — [GitHub solana-program/subscriptions](https://github.com/solana-program/subscriptions)
- **Off-chain options** (Turnkey, Privy, CDP) document per-transaction caps and allowlists for Solana, but no cumulative daily caps in the examples read. — [Turnkey](https://docs.turnkey.com/features/policies/examples/solana.md); [Privy](https://docs.privy.io/controls/policies/example-policies/solana.md); [CDP](https://docs.cdp.coinbase.com/wallets/security-and-policies/policy-engine/solana-policies.md)
- **Squads behavior to compare against:**
  - Spending-limit periods reset on a fixed schedule and unused amounts don't carry over. — [Squads docs (search summary)](https://docs.squads.so/main/navigating-your-squad/settings/spending-limits)
  - The SpendingLimit fields list has no separate per-transaction max. — [types.ts](https://github.com/Squads-Protocol/smart-account-program/blob/HEAD/sdk/smart-account-core/src/types.ts)
- **Similar on-chain projects already exist.** A search surfaced "AgentSafe", a separate Solana program advertising daily, hourly and per-transaction limits. — [GitHub 0xNaezo/AgentSafe](https://github.com/0xNaezo/AgentSafe) (not reviewed; unaudited status unknown)

### Inferences
- **What the custom program would duplicate:**
  - a vault PDA holding SOL that only a program can move (Squads vault, Swig wallet)
  - a restricted spender key (Squads members on a limit, Swig role/authority, Subscriptions delegatee)
  - a period cap (all three)
  - a destination allowlist (Squads, Swig)
  - revoke or pause (remove the limit or role, or revoke the delegation)
  - owner-only withdraw (multisig or wallet authority)
- **What it could honestly add (small, mostly educational):**
  1. **One small program with all five rules in one place.** Per-payment cap, rolling daily cap, seller allowlist, pause and withdraw for native SOL, short enough for a newcomer to read end to end. Squads and Swig are large general-purpose programs.
  2. **A per-payment cap separate from the daily cap.** Not seen as a Squads field; unknown for Swig.
  3. **A rolling 24h window instead of a fixed-schedule reset.** Squads resets on a fixed schedule; Swig is unknown. Note that a true rolling window needs more state (e.g., a small ring buffer of recent payments) or an approximation. That is a good learning exercise, but adds compute and complexity.
  4. **No wrapping needed.** Unlike `approve` or the Subscriptions program, it works directly on native SOL.
  5. **A public, honest write-up comparing it to Squads, Swig, Subscriptions and hosted policy engines.** That write-up is arguably the most useful public artifact.
- **What it would lack compared to existing tools:** audits, formal verification, verifiable builds, production use, SDKs and wallet UIs. Swig and Squads also have session keys, multi-asset support, program scoping and sub-accounts.
- **Suggested framing for posts:** "I re-built a minimal version of the agent-allowance pattern that Squads and Swig ship audited. Here is what each rule costs in code, and here is where mine is weaker." This is truthful and avoids claiming novelty.
- **Stretch ideas that would differentiate within devnet scope:**
  - emit events and build a tiny dashboard of agent spend
  - add an x402-style "pay this seller for this request" memo
  - compare against a Squads spending limit set up on devnet with the same rules

### Gaps
- I did not read Swig's instruction-level docs, so it is unconfirmed whether Swig already supports a separate per-transaction cap or rolling windows. If it does, "what it adds" shrinks further.
- I did not review AgentSafe or other community "agent vault" programs in detail. There may be more near-identical open-source examples.
- I found no source that measures how many people use Squads or Swig spending limits specifically for AI agents.

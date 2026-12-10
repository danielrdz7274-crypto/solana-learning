# AI-agent payments landscape: what agents buy, who sells, and who gives agents a wallet or card with limits (as of 2026-12-08)

Notes conventions: every source was accessed 2026-12-08. "pub." is the publication date shown on the page (or "n/d" if none shown). "[STALE?]" means older than about 6 months (before about 2026-06-08), so it may be out of date. "(snippet)" means the claim comes from a search-engine summary of that URL and I did not fetch the full page. Unmarked items were fetched and read. Secondary or aggregator sources are labelled as such.

## Q1. What do AI agents actually pay for today in production, and who are the sellers?

### Takeaway
The only agent payments that run at real volume without a human approving each one are **machine-to-machine API micropayments**. Most of that money goes to **LLM inference and model routing**, then data APIs (search and enrichment, social data, on-chain analytics, RPC). Consumer e-commerce checkout inside chatbots exists but is small. OpenAI pulled back its flagship in-chat checkout in March 2026. Card-network "agentic" payments are mostly live pilots and "first transaction" announcements, with no published volumes. Pay-per-crawl for web content is still in closed beta.

### Cited Findings
**Machine/API micropayments (x402, MPP): the bulk of observable activity**
- x402 lets an agent pay a server per request. The server answers HTTP 402 with a price, and the client signs a stablecoin transfer (usually USDC) and retries. The average payment is "about 32 cents" (x402's self-reported figure). — [CoinDesk, pub. 2026-07-15](https://www.coindesk.com/tech/2026/07/15/visa-mastercard-and-ripple-join-the-standard-letting-ai-agents-pay-in-stablecoins)
- Top x402 sellers by 30-day revenue (x402scan indexer, live 2026-07-17):
  - BlockRun (AI model routing / LLM inference): $177.26K, 14.48M tx, about 1.13K buyers
  - dTelecom (WebRTC, speech-to-text, TTS): $18.75K
  - StableEnrich (search and enrichment wrapping Exa, Firecrawl, Serper): $1.77K
  - twit.sh (X/Twitter data): $621
  - agentutility (762-endpoint pay-per-call catalog): $589
  - JarvisClaw (OpenAI-compatible gateway): $560
  - Nansen AI (on-chain intel): $131
  - OneSource (Ethereum RPC): $73

  "AI inference and routing" is about $179K of roughly $825K in 30-day indexer volume. — [Gökhan Turhan, "The x402 economy, July 2026", pub. 2026-07-17 rev. 2026-07-18; single-author secondary compilation citing x402scan](https://gokhanturhan.com/journal/x402-economy-july-2026/)
- Payment-size distribution in a scrubbed Solana x402 sample (n=1,506,245, $409,308 total): 78.5% of payments were under $0.10 but carried only about 7% of the value. Payments of $1–10 were 7.85% of the count and 53.61% of the value. — [same Turhan compilation, citing TWZRD](https://gokhanturhan.com/journal/x402-economy-july-2026/)
- Forkast: x402 activity over and under $1 "largely reflect[s] API costs, not consumer shopping carts", and much of the rest is "machines testing the plumbing". — [Forkast, pub. 2026-08-04](https://forkast.news/the-x402-foundation-activated-a-27-year-old-internet-code-200-million-transactions-later-the-real-volume-is-still-tiny/)
- TRM Labs (as reported by Spoted Crypto) did not break genuine spend down by category. It put verifiably agentic spend at a 2026 run-rate of only about $5K–$11K per month. — [Spoted Crypto, pub. 2026-09-15; TRM primary report not linked](https://www.spotedcrypto.com/trm-labs-x402-ai-agent-payments-report-2026/)
- Solana Foundation's `pay` CLI/MCP (pay.sh) runs a registry of paid APIs for agents. The snapshot generated 2026-10-14 listed 76 providers, led by Quicknode (137 endpoints), Arkham Intelligence (89) and Nansen (60). Prices range from free to $200 per call. — [pay.sh, n/d (registry 2026-10-14)](https://pay.sh)
- At MPP's launch (Tempo mainnet), its payments directory listed more than 100 services, including Anthropic, OpenAI and Shopify. — [The Block, pub. 2026-03-18, (snippet) [STALE?]](https://www.theblock.co/post/394131/tempo-mainnet-goes-live-with-machine-payments-protocol-for-agents)
- Metaplex's Nori (Solana) sells LLM chat completion, image generation and Solana RPC to agents per call. It is priced in USD and charged in SOL. — [Metaplex docs, "last verified 2026-07-08"](https://www.metaplex.com/docs/agents/nori)

**Consumer e-commerce checkout (agent buys a product for a person)**
- OpenAI pulled back ChatGPT Instant Checkout, which ran on ACP and Stripe, in March 2026 and moved to product discovery that sends buyers to the merchant's own site or app. Sources give March 4 or the March 24 "Powering Product Discovery" post as the date. Only about 12 to 30 Shopify merchants were ever live; the ~30 figure is attributed to Forrester analyst Emily Pfeiffer. — secondary: [alhena.ai](https://alhena.ai/blog/chatgpt-instant-checkout/), [heylumio](https://www.heylumio.ai/blog/openai-product-discovery-chatgpt), [seresa.io](https://seresa.io/blog/ai-data-readiness/why-openai-pulled-back-chatgpt-instant-checkout-and-what-it-means) (all snippet) [STALE? for the March event]
- Google's UCP-powered checkout in AI Mode in Search and in Gemini is "available for select merchants at this time". It covers eligible products in the US, Canada and Australia, and buyers pay with Google Pay (PayPal "soon"). The merchant stays Merchant of Record, and the Gemini app is "coming soon". — [Google Merchant Center Help (snippet)](https://support.google.com/merchants/answer/16837055?hl=en); [Google for Developers, UCP (snippet)](https://developers.google.com/merchant/ucp)
- Stripe Link Agent Wallet's example use cases: "Buy me this book from Stripe Press" (a one-time credential after the customer approves) and "Buy two tickets when they go on sale at midnight" (Link balance, under the customer's approval threshold). It is available to US and Canadian customers. — [Stripe docs, Link Agent Wallet, n/d](https://docs.stripe.com/agentic-commerce/agents/link-agent-wallet.md)

**B2B invoices and accounts payable**
- Visa, BILL and Billtrust run a live pilot in which a BILL Payment Agent, authenticated with Visa's Trusted Agent Protocol, pays approved buyer invoices through Billtrust supplier portals with tokenized cards. "No transaction volumes disclosed." The agent only executes payments the buyer has already approved. — [Visa press release, pub. 2026-10-20](https://usa.visa.com/about-visa/newsroom/press-releases.releaseId.22856.html)

**Travel and retail through card networks**
- Trade press reports live Visa Intelligent Commerce agentic transactions in July 2026 with about 30 European issuers at merchants including lastminute.com and Frasers. — secondary: [The Industry Spread (snippet)](https://theindustryspread.com/visa-agentic-payments-live-30-european-issuers/); I could not confirm this against a Visa release.

**Web content (publishers charging AI crawlers)**
- Cloudflare Pay per crawl is "currently in closed beta". Site owners set a per-request price, crawlers either send payment intent or receive HTTP 402 with pricing, and Cloudflare is Merchant of Record. — [Cloudflare docs, last modified 2026-07-28](https://developers.cloudflare.com/ai-crawl-control/features/pay-per-crawl/what-is-pay-per-crawl/)
- One headline claims "No AI Crawler Pays Publishers Through 402 Yet". — [agenticplug.ai, Sept 2026 (title only; not fetched; secondary)](https://agenticplug.ai/blog/agent-payment-rails-have-no-buyer-yet-september-2026)

### Inferences
- What agents "buy" today breaks down roughly into: (1) **compute and inference** (largest share); (2) **data** (search and scrape wrappers, social data, on-chain analytics, RPC); (3) **media and voice APIs**; and a thin layer of (4) **human-approved consumer purchases** and (5) **pre-approved B2B bill pay**. The sellers are mostly small API resellers and gateways that wrap existing Web2 APIs, not the big API vendors billing agents directly.
- "Paying other agents for services" exists mainly as agent-run API catalogs (agentutility, Otto AI, Nori). It is tiny in dollar terms.

### Gaps
- I found no source that breaks down card-network agentic transactions by category (travel vs retail vs B2B). Visa and Mastercard publish "firsts", not volumes.
- I found no verified evidence of AI crawlers actually paying publishers at scale through Cloudflare or 402.
- Travel booking by agents: only the secondary Visa Europe report above. I did not verify any Expedia or airline agent-payment program.

## Q2. Product by product: who backs it, status, rail, and how spending limits or mandates are enforced

### Takeaway
Limits are enforced in four different places:
1. **By the card network or issuer** (Visa and Mastercard agent tokens, issuer-side virtual-card limits)
2. **By a provider's server** (Stripe Shared Payment Tokens and Link, Coinbase Wallet MCP, Skyfire, Payman, Nevermined)
3. **On-chain by a program** (Solana Subscriptions & Allowances, Squads spending limits, MPP/pay payment channels)
4. **Only by the agent's own client software** (base x402: the protocol itself has no budget; the SDK added a default $1 per-payment cap only after a critical flaw report in 2026)

### Cited Findings
**Coinbase x402 / x402 Foundation (stablecoins; EVM chains plus Solana)**
- Coinbase built x402 in May 2025. — [CoinDesk, pub. 2026-07-15](https://www.coindesk.com/tech/2026/07/15/visa-mastercard-and-ripple-join-the-standard-letting-ai-agents-pay-in-stablecoins)
- Cloudflare and Coinbase announced the intent to form an x402 Foundation. — [Cloudflare press release, pub. 2025-09-23 (snippet) [STALE?]](https://www.cloudflare.com/press-releases/2025/cloudflare-and-coinbase-will-launch-x402-foundation)
- Linux Foundation announced the operational launch on 2026-07-14: open governance under the LF, Coinbase's contribution of the protocol "completed", 40 member organizations. Premier members: Adyen, AWS, American Express, Circle, Cloudflare, Coinbase, Fiserv, Google, Mastercard, Monad Foundation, MoonPay, Ripple, Shopify, Solana Foundation, Stellar Development Foundation, Stripe, Visa. The release gives no usage statistics. Ripple says x402 supports XRP and RLUSD on the XRP Ledger. — [Linux Foundation press release, pub. 2026-07-14](https://www.linuxfoundation.org/press/linux-foundation-announces-operational-launch-of-x402-foundation-to-standardize-internet-native-payments-for-ai-agents-and-applications)
- x402.org calls itself "blockchain-agnostic" and says it "supports all EVM-compatible chains, Solana, and more". The site shows no live statistics, only "has processed millions of transactions". — [x402.org, last updated 2026-12-07](https://www.x402.org/)
- x402 payment schemes listed in Coinbase's docs: `exact`, `upto`, `auth-capture` (Base mainnet only) and `batch-settlement` (prepaid channels). — [Coinbase CDP docs, Wallet MCP, n/d](https://docs.cdp.coinbase.com/agentic-wallet/welcome)
- **Limit enforcement (client side only).** A Cloud Security Alliance note covering a V12 review (25 findings: 3 critical, 13 high) reported:
  - The default x402 client had **no spending limit**. It took the first payment option the server offered, and the server set amount, token, recipient and network.
  - Since `@x402/fetch` and `@x402/axios` 2.23.0 (Python and Go releases of 2026-08-18), the SDK applies a **default $1 per-payment cap** and a USD-stablecoin allowlist. `spendControls: false` disables both.
  - The SDK has no cumulative or per-time-window cap.
  - Limits are "enforced in the SDK client, not on the blockchain".
  - Recommendation: enforce budgets in a signing proxy, policy engine or custodial wallet "the agent cannot override".

  — [CSA Research Note, pub. 2026-10-25](https://labs.cloudsecurityalliance.org/research/csa-research-note-x402-agent-payment-sdk-flaws-20261025-csa/)

**Coinbase agent wallets (custodial/server wallets; Base, other EVM, Solana)**
- Coinbase launched "Agentic Wallets" on 2026-02-11 with session and transaction spending caps. — [Coinbase launch page, pub. 2026-02-11 (snippet; page returned 403) [STALE?]](https://www.coinbase.com/developer-platform/discover/launches/agentic-wallets)
- Status now: the older Agentic Wallet (Payments MCP, `awal` CLI) is "being retired", and funds must be withdrawn by 2027-01-15. Its replacement, **Wallet MCP**, works like this:
  - The user saves a USD limit over a rolling 24-hour window, shared across tools, clients and chains. It can add rate limits, expiring signing grants and a one-time temporary limit.
  - "Wallet MCP enforces spend and policy controls before CDP signs" (server-side). The docs do not mention TEE or smart-contract enforcement.
  - x402 payments on Solana mainnet (USDC or USDT) work only in eligible agent-wallet sessions.
  - "Local Agent Wallet" (experimental, self-custodial) has **no user spending limit** and no Solana.

  — [Coinbase CDP docs, n/d](https://docs.cdp.coinbase.com/agentic-wallet/welcome)

**Google AP2, Agent Payments Protocol (rail-agnostic; cards and stablecoins)**
- Google donated AP2 to the FIDO Alliance and published v0.2. The stated goal is to keep it "platform-agnostic". v0.2 supports purchases "based on instructions the user pre-authorised", without real-time user interaction. The page names no production deployments. — [FIDO Alliance, pub. 2026-04-29 [STALE?]](https://fidoalliance.org/google-donates-agent-payments-protocol-to-fido-alliance/)
- AP2 launched in September 2025 with 60+ partners and now claims 100+ supporting organizations. Secondary sources describe "only demo and limited beta usage", and say average users cannot yet buy through AP2 in Google Search or Gemini as of mid-2026. — secondary: [eco.com (snippet)](https://eco.com/support/en/articles/14845479-ap2-agent-payments-protocol-explained), [useagentledger (snippet)](https://useagentledger.xyz/blog/ap2-protocol-explained/)
- Google's consumer checkout instead uses **UCP** (Universal Commerce Protocol, co-developed with Shopify, Etsy, Wayfair and Target) with Google Pay. Google says UCP "works alongside" A2A, AP2 and MCP. — [Search Engine Land (snippet)](https://searchengineland.com/google-universal-commerce-protocol-467290); [Google Merchant Center Help (snippet)](https://support.google.com/merchants/answer/16837055?hl=en)

**Stripe: ACP (with OpenAI), Shared Payment Tokens, Link Agent Wallet, machine payments (MPP and x402), Issuing**
- Stripe's agentic-commerce hub covers Link Agent Wallet, embedded commerce, WebMCP, selling to agents (retail, bookings, "tool calls and HTTP requests"), Shared Payment Tokens, catalog feed and UCP. It notes that "availability, launch stage, and supported countries vary by integration". — [Stripe docs, n/d](https://docs.stripe.com/agentic-commerce)
- **SPTs** are "scoped grants that let an agent use a customer's payment method… Each SPT includes usage and expiration limits". Enforcement is server-side by Stripe. Minimums: 0.50 USD for card payments through an SPT, 0.01 USDC for stablecoin payments. — [Stripe docs, Machine payments, n/d](https://docs.stripe.com/payments/machine.md)
- **Machine payments** networks:
  - MPP on **Tempo (USDC.e)** and **Solana (USDC)**
  - x402 on **Base (USDC)**

  Stablecoin acceptance is open to businesses in all US states except New York. — [Stripe docs, Machine payments](https://docs.stripe.com/payments/machine.md)
- **Link Agent Wallet**: the agent creates a spend request, the customer approves, and Link returns a **one-time-use payment credential**. Purchases from Link balance up to the customer's approval threshold need no approval. Enforcement sits on Stripe/Link servers. — [Stripe docs, Link Agent Wallet](https://docs.stripe.com/agentic-commerce/agents/link-agent-wallet.md)
- Stripe's changelog lists `SharedPaymentIssuedToken` and `SharedPaymentGrantedToken` (create, retrieve, revoke) as public preview in API version 2026-04-22. — [Stripe changelog (snippet) [STALE?]](https://docs.stripe.com/changelog/dahlia/2026-04-22/shared-payment-issued-token)
- **MPP** (Machine Payments Protocol), co-authored by Stripe and Tempo, launched with Tempo mainnet on 2026-03-18. It is reported to support "sessions" in which an agent authorizes a spending cap up front and then streams micropayments. — [CoinDesk, pub. 2026-03-18 (snippet) [STALE?]](https://www.coindesk.com/tech/2026/03/18/stripe-led-payments-blockchain-tempo-goes-live-with-protocol-for-ai-agents); [Global Banking Monitor (snippet), secondary](https://globalbankingmonitor.com/stripe-backed-tempo-launches-ai-payments-protocol-as-race-for-agentic-commerce-heats-up/)
- Stripe Issuing supports per-authorization and per-period limits, merchant-category controls and real-time webhook approval for agent cards. Enforcement happens at the issuer during authorization. — secondary: [vccdir (snippet)](https://www.vccdir.com/en/content/ai-agent-card-spending-limit-enforcement-2026). I did not fetch a Stripe "Issuing for agents" page.

**OpenAI / ChatGPT Instant Checkout (ACP)**: launched, then pulled back in March 2026. Shopify merchants paid a 4% fee on Instant Checkout orders. — secondary, see Q1 ([growthcentr (snippet)](https://www.growthcentr.com/how-to-sell-on-chatgpt-in-2026/))

**Visa Intelligent Commerce (VIC) and Trusted Agent Protocol (TAP) (cards, network tokens)**
- TAP registers and authenticates agents through Visa's "Agentic Directory", so merchant portals can recognize a trusted agent and let it past bot blocking. The agent pays with "tokenized credentials and controls aligned with the buyer's approved payment instructions". The BILL/Billtrust pilot is live. — [Visa, pub. 2026-10-20](https://usa.visa.com/about-visa/newsroom/press-releases.releaseId.22856.html)
- Agent credentials are network tokens provisioned per agent. Consumers register spending limits, merchant categories, time windows and approval rules. "Visa Intelligent Commerce Connect" (2026-04-08) reportedly checks that the agent is within the consumer's limits before passing credentials to the merchant, so enforcement sits in the network token layer. — secondary: [tacnode (snippet)](https://tacnode.io/post/visa-intelligent-commerce), [eco.com (snippet)](https://eco.com/support/en/articles/14845484-visa-intelligent-commerce-explained) [STALE? for April date]
- Visa reported "hundreds" of completed agent-initiated transactions as of 2025-12-18, with partners Skyfire, Nekuda, PayOS and Ramp. — secondary: [scriptmasterlabs (snippet)](https://scriptmasterlabs.com/visa-trusted-agent-protocol) [STALE?]

**Mastercard Agent Pay and Agent Pay for Machines (AP4M) (cards; AP4M adds bank and stablecoin payout)**
- In September 2025 Mastercard said "by the holiday season, all U.S. Mastercard cardholders will be enabled for the Mastercard Agent Pay program", with Citi and U.S. Bank cardholders first. — [Mastercard press release, pub. 2025-09-10 (snippet) [STALE?]](https://www.mastercard.com/us/en/news-and-trends/press/2025/september/mastercard-unveils-new-tools-and-collaborations-to-power-smarter.html). I found no Mastercard confirmation that this enablement was completed.
- Mastercard and Santander reported Europe's first live end-to-end agent payment in March 2026. Further "firsts" were reported in Australia, Singapore, Malaysia, Finland and Korea. — secondary: [FinTech Magazine (snippet)](https://fintechmagazine.com/news/santander-and-mastercard-complete-first-ai-payment) [STALE?]
- AP4M launched 2026-06-10 for always-on machine-to-machine micropayments. It supports cards, bank accounts and stablecoins, and agents must be registered and verified. Reported launch partners (30+) include Coinbase, Ripple, Stripe, **Solana Foundation**, Polygon, Stellar, Adyen and Checkout.com. Providers "aggregate transactions and submit them for settlement", with payout in fiat or stablecoin. — [Mastercard AP4M press page (snippet)](https://www.mastercard.com/id/id/news-and-trends/press/2026/june/mastercard-launches-agent-pay-for-machines.html); [The Block, pub. 2026-06-10 (snippet)](https://www.theblock.co/news/business/2026-06-10-mastercard-agent-pay-machines-support-autonomous-ai-transactions-stablecoins-404288); [The Defiant (snippet)](https://thedefiant.io/mastercard-agent-pay-machines-ap4m-ai-agents-crypto-partners)
- Mastercard's "Agentic Tokens" are described as carrying the agent's identity, the user's permissions and spend limits, so enforcement sits in network tokenization. Mastercard "has not published agentic transaction counts, volumes or revenue". — secondary: [vccdir (snippet)](https://www.vccdir.com/en/content/ai-agent-card-spending-limit-enforcement-2026), [bankingnewsai (snippet)](https://www.bankingnewsai.com/fintech/mastercard/agentic-commerce)

**PayPal Agent Ready and Store Sync (cards and PayPal wallet, through merchants)**
- PayPal announced Agent Ready on 2025-10-28, with availability planned for early 2026. — [PR Newswire (snippet) [STALE?]](https://www.prnewswire.com/news-releases/paypal-launches-agentic-commerce-services-to-power-ai-driven-shopping-302596548.html)
- PayPal's developer docs say Agent Ready lets Braintree and PayPal merchants accept payments from AI shopping assistants: ACP for ChatGPT through Braintree, and UCP for Google AI Mode and Gemini. — [PayPal developer docs (snippet)](https://developer.paypal.com/agent-ready/overview). Limits: merchant-side acceptance; I found no agent-side budget mechanism documented.

**Skyfire (KYAPay: identity plus payments; cards and USDC)**
- Agent Checkout on the open KYAPay protocol launched in June 2025. — [PYMNTS (snippet) [STALE?]](https://www.pymnts.com/artificial-intelligence-2/2025/skyfire-launches-ai-agent-checkout-to-enable-fully-autonomous-transactions/)
- IETF individual drafts exist for the KYAPay profile and an OAuth KYAPay token. These are drafts, not adopted standards. — [IETF datatracker](https://datatracker.ietf.org/doc/draft-skyfire-oauth-kyapay-token/)
- Apify's Skyfire integration is labelled "experimental". — [Apify docs (snippet)](https://docs.apify.com/integrations/skyfire)
- Users can configure spending thresholds, which Skyfire enforces server-side. — secondary (snippet of the same search); not verified on skyfire.xyz.

**Payman (bank-focused agent payments governance)**
- Payman partnered with Citizens State Bank (seven Colorado branches) on 2026-05-12 and launched "Payman Gateway" on 2026-11-04 for banks handling customers' external AI agents. — [RootData profile (snippet; aggregator)](https://www.rootdata.com/projects/detail/Payman?k=MTM4ODU%3D)
- Secondary guides position Payman's policy, quota and approval layer for agent payouts and bank deployments. — [getonlane (snippet)](https://www.getonlane.com/info/best-payment-infrastructure-for-ai-agents)

**Nevermined (metering, settlement, agent payments)**
- Nevermined raised $4M (total $7M) in January 2025. — [PYMNTS (snippet) [STALE?]](https://pymnts.com/news/investment-tracker/2025/nevermined-raises-4-million-to-help-ai-agents-pay-and-get-paid)
- Described as handling metering and settlement across virtual cards and x402/MCP/A2A integrations. — secondary and partly self-published: [Nevermined blog (snippet; promotional)](https://nevermined.ai/blog/skyfire-alternatives)

**Catena Labs (AI-native regulated financial institution; open-source Agent Commerce Kit, ACK-ID/ACK-Pay)**
- Catena raised a $30M Series A and filed for a national trust bank charter. — [The Block, pub. 2026-05-20 (snippet) [STALE?]](https://theblock.co/post/402029/catena-labs-lands-30-million-series-a-files-for-national-trust-bank-charter-to-underpin-agentic-finance)
- OCC preliminary conditional approval for "Catena Trust Bank, N.A." on 2026-09-18 (single source), and an ICBA objection in June 2026. — [Forkast (snippet)](https://forkast.news/catena-trust-bank-secures-preliminary-occ-approval-for-ai-agent-financial-infrastructure/)

**Cloudflare Pay per crawl**: closed beta, Cloudflare as Merchant of Record, HTTP 402 (see Q1). Cloudflare is also an x402 Foundation premier member. — [Cloudflare docs, mod. 2026-07-28](https://developers.cloudflare.com/ai-crawl-control/features/pay-per-crawl/what-is-pay-per-crawl/)

**Virtual-card issuers for agents (Ramp, Lithic, Privacy, AgentCard and others)**
- Ramp offers per-card limits by transaction, day or month, plus single-use cards, all enforced by the issuer at authorization. One comparison argues "a prompt budget is advice to the agent, not a control". — secondary: [vccdir (snippet)](https://www.vccdir.com/en/content/ai-agent-card-spending-limit-enforcement-2026), [privacy.com (snippet; vendor)](https://www.privacy.com/blog/payment-solutions-ai-agents-2026-compared)

### Inferences
The summary table below is my synthesis of the findings above. "Live" means real transactions are happening, not necessarily broad availability.

| Offering | Backer | Status (Dec 2026) | Rail | Where limits are enforced |
|---|---|---|---|---|
| x402 | Coinbase → x402 Foundation (Linux Foundation) | Live; production SDKs | USDC etc. on Base, other EVM chains, Solana, XRPL | Client SDK only (default $1/payment since v2.23.0, can be disabled); `upto` scheme sets a max per request |
| Coinbase Wallet MCP | Coinbase | Live; replaces retiring Agentic Wallets | Base, EVM chains, Solana (x402 on Solana in eligible sessions) | Coinbase server policy before signing (rolling 24h USD limit) |
| AP2 | Google → FIDO Alliance | Spec v0.2; no named production deployments | Rail-agnostic | Signed user pre-authorizations (mandates); enforcement depends on implementer |
| UCP + Google Pay checkout | Google, with Shopify and others | Live for select merchants (US, CA, AU) | Cards through Google Pay | Human checkout and wallet |
| ACP / Instant Checkout | OpenAI + Stripe | Pulled back in March 2026; residual | Cards through SPT | Stripe server (SPT scope, amount, expiry) |
| Stripe SPT / Link Agent Wallet | Stripe | SPT public preview; Link Agent Wallet available US/CA | Cards, Link balance | Stripe server plus human approval or threshold |
| Stripe machine payments (MPP / x402) | Stripe (+ Tempo) | Live in US (not NY) | USDC on Tempo, Solana, Base | Session caps (MPP); otherwise client |
| Visa VIC / TAP | Visa | Live pilots (BILL/Billtrust; EU issuers) | Cards (network tokens) | Network token layer and issuer |
| Mastercard Agent Pay / AP4M | Mastercard | Agent Pay live in many markets; AP4M early access | Cards; AP4M adds bank and stablecoin payout | Network tokens (agentic tokens) |
| PayPal Agent Ready | PayPal | Live per docs (request access) | PayPal, Braintree, cards | Merchant / PayPal side |
| Skyfire KYAPay | Skyfire (startup) | Live; integrations "experimental" | Cards, USDC | Skyfire server |
| Payman | Payman (startup) | Early; bank pilots | Bank rails | Provider policy engine |
| Nevermined | Nevermined (startup) | Live (self-reported) | Cards, x402 | Provider server |
| Catena Labs | Catena (startup) | Pre-bank (conditional OCC approval, single source) | Stablecoins and bank | Regulated institution (planned) |
| Cloudflare Pay per crawl | Cloudflare | Closed beta | Cloudflare-billed | Cloudflare (MoR) |
| Solana Subscriptions & Allowances | Solana Foundation | Live on mainnet and devnet | SPL / Token-2022 tokens on Solana | **On-chain program** |
| Squads v4 spending limits / Smart Account | Squads | Live | Solana | **On-chain program** |

- Only the **on-chain programs** and the **card-network or issuer controls** hold if the agent software is compromised or misbehaves. Server-side controls hold only as long as you trust the provider. Plain x402 offers no budget guarantee beyond what the client code chooses to enforce, which is exactly the gap the CSA note flags.

### Gaps
- AP2 v0.2 mandate mechanics (intent and cart mandates as verifiable credentials): the FIDO page did not describe them, and I did not fetch the AP2 spec or GitHub.
- No primary Visa or Mastercard page fetched that documents exactly who enforces consumer-set agent limits (network vs issuer). The token-layer claims come from secondary sources.
- Stripe Issuing "for agents": no primary Stripe page fetched.
- Not researched: American Express's agent program, Amazon "Buy for Me", Perplexity checkout, Crossmint, Privy, Turnkey, Lithic specifics, Adyen, Worldpay, Checkout.com agent products.
- Skyfire, Payman and Nevermined current pricing and limit mechanics: only secondary or aggregator sources.

## Q3. Roughly how many products and protocols exist, and how should they be categorized?

### Takeaway
The space is crowded. Counting only the offerings named in this research, there are about **12 protocols or standards** and **25+ named companies or products**. The x402 Foundation alone has 40 member organizations, AP2 claims 100+ supporters, and Mastercard AP4M launched with 30+ partners. No authoritative census exists.

### Cited Findings
- x402 Foundation: 40 member organizations at operational launch. — [Linux Foundation, pub. 2026-07-14](https://www.linuxfoundation.org/press/linux-foundation-announces-operational-launch-of-x402-foundation-to-standardize-internet-native-payments-for-ai-agents-and-applications)
- AP2: 60+ partners at launch, 100+ supporting organizations claimed since. — secondary: [eco.com (snippet)](https://eco.com/support/en/articles/14845479-ap2-agent-payments-protocol-explained)
- Mastercard AP4M: 30+ named launch partners. — [The Defiant (snippet)](https://thedefiant.io/mastercard-agent-pay-machines-ap4m-ai-agents-crypto-partners)
- Third-party landscape maps and comparisons exist, for example "Agentic Transaction Infrastructure Landscape", "The 12 Best Payment Platforms for AI Agents (2026)" and "Best Agentic Payment Platforms (2026)". — [axomap (title only)](https://axomap.com/maps/agentic-infrastructure), [getonlane (snippet)](https://www.getonlane.com/info/best-payment-infrastructure-for-ai-agents), [PSPDex (snippet)](https://pspdex.com/blog/best-agentic-payment-platforms)
- A recurring point in secondary comparisons: Skyfire, Payman and Nevermined can use x402 as a settlement rail, and their value lies in governance more than payment routing. Only Nevermined and Dodo Payments publish full fee schedules. — secondary: [search summary of nevermined.ai / pspdex / getonlane (snippet)](https://pspdex.com/blog/best-agentic-payment-platforms)
- Protocols and standards named across sources in this research:
  - x402 ([LF](https://www.linuxfoundation.org/press/linux-foundation-announces-operational-launch-of-x402-foundation-to-standardize-internet-native-payments-for-ai-agents-and-applications))
  - AP2 ([FIDO](https://fidoalliance.org/google-donates-agent-payments-protocol-to-fido-alliance/))
  - ACP and UCP ([Stripe docs](https://docs.stripe.com/agentic-commerce); [PayPal docs (snippet)](https://developer.paypal.com/agent-ready/overview))
  - MPP ([Stripe docs](https://docs.stripe.com/payments/machine.md))
  - Visa TAP ([Visa](https://usa.visa.com/about-visa/newsroom/press-releases.releaseId.22856.html))
  - Mastercard Agent Pay and AP4M ([Mastercard (snippet)](https://www.mastercard.com/id/id/news-and-trends/press/2026/june/mastercard-launches-agent-pay-for-machines.html))
  - KYAPay ([IETF](https://datatracker.ietf.org/doc/draft-skyfire-oauth-kyapay-token/))
  - Catena ACK ([Forkast (snippet)](https://forkast.news/catena-trust-bank-secures-preliminary-occ-approval-for-ai-agent-financial-infrastructure/))
  - Cloudflare 402 pay-per-crawl ([Cloudflare](https://developers.cloudflare.com/ai-crawl-control/features/pay-per-crawl/what-is-pay-per-crawl/))
  - Solana Subscriptions & Allowances ([Solana docs via Solana MCP](https://solana.com/docs/payments/subscriptions/overview))
- Agent-payment protocols also need a wallet and an identity layer. Examples: Metaplex agent registry and delegation on Solana ([Metaplex](https://www.metaplex.com/docs/agents/nori)); Visa "Agentic Directory" ([Visa](https://usa.visa.com/about-visa/newsroom/press-releases.releaseId.22856.html)).

### Inferences
Suggested categories:
1. **Card-network programs**: Visa VIC/TAP, Mastercard Agent Pay and AP4M, plus Amex as an x402 member. Network tokens, issuer-enforced limits, human-linked cards.
2. **Commerce and checkout protocols run by AI platforms and PSPs**: OpenAI/Stripe ACP, Google UCP (+ AP2 for authorization), PayPal Agent Ready, Stripe SPT and Link Agent Wallet. The aim is to let a chatbot complete a human's purchase. Limits are human approval plus provider-scoped tokens.
3. **Stablecoin / HTTP-402 machine-payment protocols**: x402, MPP/Tempo, Cloudflare pay-per-crawl, Solana `pay`. Pay-per-request, agent-to-API.
4. **Agent wallet and spend-control providers**: Coinbase Wallet MCP, Skyfire, Payman, Nevermined, Catena (bank), virtual-card issuers (Ramp, Lithic, Privacy, AgentCard, Stripe Issuing). Limits live mostly on their servers or with the card issuer.
5. **On-chain spend primitives**: Solana Subscriptions & Allowances, Squads spending limits and Smart Accounts, MPP/pay payment channels, plus many open-source hobby repos.
6. **Marketplaces and directories**: x402scan / Bazaar, Stripe Directory, MPP directory (100+), pay.sh registry (76 providers), agent-run API catalogs.

For a newcomer, "an agent with a spending limit" is not an empty niche. Every category above has some form of budget control.

### Gaps
- No authoritative, dated count of companies in the space. The 12+ protocols and 25+ products are my count from this research only.
- I did not open the third-party landscape maps to check their counts.

## Q4. Adoption and volume numbers, and critiques of hype vs actual usage

### Takeaway
x402 has the only public on-chain numbers. Headline figures run to **~200M transactions and ~$24M per month (self-reported)**, but independent analyses (Artemis/Visa, TRM Labs, an academic forensic paper) find that **most of it is wash trading, self-dealing, tests or protocol "signaling"**. Verifiably agentic spend is estimated at **$154K–$1.92M lifetime** and **about $5K–$11K per month in 2026** (TRM). Card networks and OpenAI publish no agentic volumes.

### Cited Findings
**Headline (self-reported or raw) figures**
- x402 self-reports about 75M transactions and $24M over the past 30 days, with about 94,000 buyers and 22,000 sellers. These figures come from x402's homepage, not a named analytics firm. — [CoinDesk, pub. 2026-07-15](https://www.coindesk.com/tech/2026/07/15/visa-mastercard-and-ripple-join-the-standard-letting-ai-agents-pay-in-stablecoins)
- One analyst says that x402.org panel (75.41M tx / $24.24M) was "hard-coded static text in the page markup, manually edited". — [Turhan compilation, pub. 2026-07-17 (secondary)](https://gokhanturhan.com/journal/x402-economy-july-2026/)
- As of 2026-12-07, x402.org shows no live counters at all. — [x402.org](https://www.x402.org/)
- DefiLlama's x402 volume series: about $970K on one day in December 2025 (Dec 3), about $16K on 2026-07-13, about $572K over 30 days, and "fallen steadily since December". — [CoinDesk, pub. 2026-07-15](https://www.coindesk.com/tech/2026/07/15/visa-mastercard-and-ripple-join-the-standard-letting-ai-agents-pay-in-stablecoins)
- x402scan indexer: 195M tx / $52.31M all-time, and 17.28M tx / $825.26K over 30 days (as of 2026-07-18). Dune community board: 153.3M tx / $40.87M (around 2026-06-21). — [Turhan compilation (secondary)](https://gokhanturhan.com/journal/x402-economy-july-2026/)
- "Over 200 million transactions as of June 2026" (Major Matters' x402 Adoption Tracker). — [Forkast, pub. 2026-08-04](https://forkast.news/the-x402-foundation-activated-a-27-year-old-internet-code-200-million-transactions-later-the-real-volume-is-still-tiny/)

**Adjusted figures and critiques**
- **Visa × Artemis** (data as of 2026-04-21): raw 178.3M tx / $135.7M, against wash/test-adjusted 109.6M tx / **$15.0M**. About 89% of raw volume was excluded. — [Turhan compilation (secondary)](https://gokhanturhan.com/journal/x402-economy-july-2026/) [STALE? data date]
- A later Visa–Artemis figure (August) puts adjusted volume at about **$19M**. — [Startup Fortune, pub. 2026-10-14 (secondary)](https://startupfortune.com/ai-agents-have-moved-over-200-million-payments-on-x402-but-half-may-be-fake/)
- **Artemis** wash filter (by analyst "OnchainLu"): over one 30-day window, the dashboard showed $24.24M while the adjusted figure was **$1.6M**. As of December (2025), about 48% of transactions and 81% of volume were linked to gamed activity. — [Artemis on X (snippet; date not confirmed)](https://x.com/artemis/status/2031768320081277029)
- Artemis: 86% of Solana x402 payment activity was flagged inorganic (2026-01-30). — [Turhan compilation (secondary)](https://gokhanturhan.com/journal/x402-economy-july-2026/) [STALE?]
- Artemis: "more than 95%" of x402 activity is protocol signaling, not buyer-seller exchange. Daily commercial volume was about $28,000 (CoinDesk, March 2026). — [Forkast, pub. 2026-08-04](https://forkast.news/the-x402-foundation-activated-a-27-year-old-internet-code-200-million-transactions-later-the-real-volume-is-still-tiny/)
- CoinDesk (2026-03-11): about 131,000 daily transactions at about $0.20 each, or about $28K per day. Real commercial participants were "extremely rare", and about half of transactions looked artificial. — secondary relays: [MEXC (snippet)](https://www.mexc.com/news/901865), [KuCoin (snippet)](https://www.kucoin.com/news/flash/coinbase-backed-x402-protocol-reports-daily-volume-of-28-000-amid-high-valuation) [STALE?]
- **Academic forensic study** ("How Agentic Is Agentic Commerce?", Ling, Zhou, Wu, Wang; arXiv:2607.12575, submitted 2026-07-14):
  - 136,708,672 settlements worth $44.12M on **Base** over 280 days
  - 21.20% "fictitious"; 63.78% internal to linked clusters
  - Volume that provably reaches a nameable service: only **$187,861**
  - Upper bound of volume "not provably manufactured": $20.26M
  - The authors describe an operator-driven economy that is "star-shaped, machine-timed, and gas-subsidized"

  — [arXiv](https://arxiv.org/abs/2607.12575)
- **TRM Labs** (as reported):
  - Lifetime x402 settlements: $52.7M across 198.9M settlement transactions on Base, Solana and Polygon; USDC was 99.6% of value
  - Screened commerce: $25.62M
  - Verifiably agentic: **0.6%–7.5% ($154K–$1.92M)**
  - 2026 run-rate: **$5K–$11K per month**
  - TRM says it "cannot conclusively separate agents from automation"

  — [Spoted Crypto, pub. 2026-09-15 (secondary; TRM report not linked)](https://www.spotedcrypto.com/trm-labs-x402-ai-agent-payments-report-2026/)
- 21Shares (June 2026): an estimated 46.7% of x402 services are dead. — [Turhan compilation (secondary)](https://gokhanturhan.com/journal/x402-economy-july-2026/)
- Pro-adoption counterpoint: a builder argues CoinDesk measured the wrong metrics. This is an opinion piece. — [DEV Community (snippet)](https://dev.to/ai-agent-economy/x402-demand-is-here-youre-just-not-looking-in-the-right-places-4f35)

**Card networks, checkout and others**
- The Visa/BILL/Billtrust pilot discloses no volumes. — [Visa, pub. 2026-10-20](https://usa.visa.com/about-visa/newsroom/press-releases.releaseId.22856.html)
- Mastercard has published no agentic transaction counts or volumes. — secondary: [bankingnewsai (snippet)](https://www.bankingnewsai.com/fintech/mastercard/agentic-commerce)
- For scale: Visa handled $14.2 trillion in fiscal 2025, about $40B per day. — [CoinDesk, pub. 2026-07-15](https://www.coindesk.com/tech/2026/07/15/visa-mastercard-and-ripple-join-the-standard-letting-ai-agents-pay-in-stablecoins)
- ChatGPT Instant Checkout had about 12–30 live Shopify merchants before the pullback. — secondary (see Q1)

**Chain split (sources conflict)**
- Visa × Artemis (adjusted, cumulative): Base has about 90% of transactions and 93% of volume. Turhan's own 30-day on-chain slice to 2026-07-16 instead showed Solana ahead: 433,872 tx / $78.28K vs Base's 62,905 tx / $10.89K. — [Turhan compilation (secondary)](https://gokhanturhan.com/journal/x402-economy-july-2026/)
- Solana passed Base in daily x402 payments on 2026-01-20 (518,400 vs about 505,000), and CryptoBriefing says Solana had about 70% of monthly x402 volume by mid-August. — [Startup Fortune, pub. 2026-10-14 (secondary)](https://startupfortune.com/ai-agents-have-moved-over-200-million-payments-on-x402-but-half-may-be-fake/). This contradicts the Visa × Artemis Base-dominant split.

### Inferences
- The honest summary: x402 is real infrastructure with real but **tiny genuine demand**. A reasonable range is low six figures to low seven figures of verifiable agent spend since May 2025, against tens to hundreds of millions in headline numbers. Much of the raw activity came from incentive farming (for example the "$PING" farming spike referenced by Chainalysis via Turhan) and self-dealing.
- Chain-share claims swing with whichever operator, such as BlockRun, moves traffic. Single-chain "dominance" headlines should not be treated as signs of adoption.
- Card-network "live" announcements are about capability and firsts, not volume.

### Gaps
- I could not fetch primary Artemis, Visa–Artemis or TRM Labs reports. Their figures here come through secondary outlets.
- No dated, primary figure for Solana-only x402 volume from a neutral analytics firm.
- No agentic volume data from Stripe (SPT/MPP), Google (UCP), PayPal or Coinbase.

## Q5. Which of these work on Solana specifically, and what that means for an "agent with a spending limit" learning project

### Takeaway
Solana is a first-class chain for agent micropayments: x402, Stripe MPP (USDC on Solana), Coinbase Wallet MCP x402 payments, the Solana Foundation's `pay` CLI/MCP, and Mastercard AP4M (Solana Foundation is a launch partner). Critically for the planned project, **the core primitive already exists and is audited**. The Solana Foundation's **Subscriptions & Allowances program** (live on mainnet and devnet since 2026-06-02) offers capped, expiring, revocable agent budgets and per-period caps that reset. Squads v4 spending limits and several open-source "agent allowance" repos do similar things. The idea is therefore crowded as a product but well suited as a learning exercise.

### Cited Findings
**Payment protocols that support Solana**
- x402 supports "all EVM-compatible chains, Solana, and more". — [x402.org](https://www.x402.org/)
- The Solana facilitator package is `@x402/svm`. A critical bug in 2.0.0–2.22.0 read an `ApproveChecked` instruction as `TransferChecked`, letting a token *approval* pass as a payment. Fixed in 2.23.0. — [CSA, pub. 2026-10-25](https://labs.cloudsecurityalliance.org/research/csa-research-note-x402-agent-payment-sdk-flaws-20261025-csa/)
- Stripe machine payments accept **MPP on Solana (USDC)**. Stripe's x402 support is on Base only. — [Stripe docs](https://docs.stripe.com/payments/machine.md)
- Coinbase Wallet MCP makes x402 payments on Solana mainnet with USDC or USDT, only in eligible agent-wallet sessions. Local Agent Wallet has no Solana support. — [Coinbase CDP docs](https://docs.cdp.coinbase.com/agentic-wallet/welcome)
- Solana Foundation's `pay` (npm `@solana/pay`, repo `solana-foundation/pay`) handles x402 and MPP challenges for agents and includes an MCP server. Its registry lists 76 providers (2026-10-14). Its source code includes an MPP "delegated session" backed by a payment-channels program with an escrow token account, plus a `--sandbox` mode that refuses to sign mainnet challenges. — [pay.sh](https://pay.sh); [solana-foundation/pay source via Solana MCP search (payer_proxy.rs, pay-worker README)](https://github.com/solana-foundation/pay/blob/HEAD/rust/crates/cli/src/commands/payer_proxy.rs)
- Solana Foundation is a premier member of the x402 Foundation. — [Linux Foundation, pub. 2026-07-14](https://www.linuxfoundation.org/press/linux-foundation-announces-operational-launch-of-x402-foundation-to-standardize-internet-native-payments-for-ai-agents-and-applications)
- Solana Foundation is a Mastercard AP4M launch partner. — [The Defiant (snippet)](https://thedefiant.io/mastercard-agent-pay-machines-ap4m-ai-agents-crypto-partners)
- Ramp added x402 wallet support on Solana on (2026-)08-21. — [Startup Fortune (secondary)](https://startupfortune.com/ai-agents-have-moved-over-200-million-payments-on-x402-but-half-may-be-fake/)
- Metaplex Nori sells LLM, image and RPC services to agents on Solana:
  - The primary rail is "delegate-pay": an execution delegate on the agent's PDA wallet through `mpl-agent-tools`, with Memo receipts.
  - x402 v2 is the fallback rail.
  - Revoking the delegation hard-stops charges.

  — [Metaplex docs, verified 2026-07-08](https://www.metaplex.com/docs/agents/nori)

**On-chain spending-limit primitives already on Solana (direct overlap with the project idea)**
- **Solana Subscriptions & Allowances** (Solana Foundation; pub. 2026-06-02 [STALE? by days]):
  - "Allowances (Fixed Delegation) let a user pre-authorize a one-time spend up to a defined cap, with an optional expiration… This is the building block for AI agents that need to act autonomously within a budget."
  - Recurring delegations let a delegate pull up to a set amount each period, with the cap resetting each cycle.
  - "Live on mainnet", audited and open source.

  — [Solana news (via Solana MCP; direct fetch returned 429)](https://solana.com/news/subscriptions-and-allowances)
- Official docs for the same program:
  - Program ID `De1egAFMkMWZSN5rYXRj9CAdheBamobVNubTsi9avR44`
  - Three models: fixed delegation (total cap plus optional expiry), recurring delegation (limit "that resets every period, such as daily, weekly, or monthly"), and subscription plan
  - A per-(user, mint) Subscription Authority PDA "cannot move funds by itself"
  - Supports all SPL Token and Token-2022 mints

  — [Solana docs, Subscriptions overview (via Solana MCP)](https://solana.com/docs/payments/subscriptions/overview)
- The program is written in Pinocchio, audited by Cantina, and deployed under a Squads multisig upgrade authority. Launch design partners: Helius, Confirmo, Dynamic, Majority, Mesh, Meow. Live on mainnet and devnet. — [Chainstack docs, n/d (via Solana MCP)](https://docs.chainstack.com/docs/solana-subscriptions-and-allowances)
- Chainstack's devnet tutorial shows an agent keypair spending against a fixed delegation. An overspend fails on-chain with `AmountExceedsLimit` (0x12c), and the owner revokes with `revokeDelegation`. It frames allowances as "the standing-budget complement to x402". — [Chainstack docs, n/d](https://docs.chainstack.com/docs/solana-agent-allowances-x402)
- **Squads v4** multisig has spending limits (per day, week or month), and its Smart Account program adds session keys and programmable policies. One project uses Squads to give each agent a capped wallet that pays over x402. — [Wallet402 GitHub](https://github.com/fozagtx/Wallet402); [cryptoskills.dev Squads (snippet)](https://cryptoskills.dev/skills/squads)
- Open-source hobby repos doing almost exactly the planned design:
  - **allowance** (Ted1166): an Anchor program holding funds, with per-call cap, daily cap, merchant allowlist and freeze switch; x402 v2 headers; devnet default. It has 1 star, and the author says `anchor build`, deploy and devnet payment are not yet verified. — [GitHub](https://github.com/Ted1166/allowance)
  - **onchain-agent-wallets**: an MCP server using SPL Token delegation caps. — [GitHub (snippet)](https://github.com/nirholas/onchain-agent-wallets)
  - **x402-agent-wallet**: an off-chain policy daemon (budgets, per-merchant caps, approval thresholds) for Base and Solana. — [GitHub (snippet)](https://github.com/nirholas/x402-agent-wallet)
- Solana Foundation's own messaging: "smart contracts enforce hard spending limits… 'you can spend up to $50/day on inference'". — [Solana news, "Solana x AI: The Democratization Layer" (via Solana MCP; n/d)](https://solana.com/news/solana-ai-the-democratization-layer)

### Inferences
- **Crowded, not trivial.** On-chain capped budgets for an agent key, controlled by the owner's wallet, are now a shipped and audited Solana Foundation primitive, plus Squads, plus several repos. As a *product* the idea is not novel. As a *learning project* it is a good fit: it exercises PDAs, signer and authority checks, Clock-based daily resets, owner-only config instructions and revocation, which are exactly the mechanics the official program uses.
- **Where the planned design differs from the official program** (from the docs read here; verify against the repo):
  - It holds **native SOL in a vault**. The official program works with SPL Token and Token-2022 mints and uses delegation, so funds stay in the user's token account.
  - It combines a **per-payment cap and a daily cap** in one rule set. The official program documents a total cap (fixed) or a per-period cap (recurring); I did not see a per-transaction cap.
  - The agent **"requests"** payments. A one-line honest framing for a public post: "a from-scratch, native-SOL version of what the Solana Foundation's Subscriptions & Allowances program does for tokens."
- **The real-world lesson worth showing**: base x402's limits live only in client code, and the Solana facilitator had an approve-vs-transfer bug. That is the clearest public argument for on-chain enforcement, and it makes a good "why" for the post.
- Usage reality check for the post: genuine agent spend is small (TRM: about $5K–$11K per month verifiable in 2026). Avoid claiming a large market.

### Gaps
- I did not read the `solana-program/subscriptions` repo source to confirm there is no per-transaction cap, nor whether wrapped SOL (native mint) works as the mint. Both should be checked before claiming a difference in a public post.
- Squads v4 spending-limit details (period options, who can use them) come from a third-party repo and skill page, not Squads' own docs.
- No neutral, dated Solana-only x402 volume figure. Chain-share sources contradict each other.
- AP2, Visa and Mastercard card programs are chain-agnostic. I did not research Visa's or Mastercard's stablecoin settlement on Solana, which is a separate topic from agent payments.

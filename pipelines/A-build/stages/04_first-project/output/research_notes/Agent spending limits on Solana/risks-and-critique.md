# Risks, failure cases and honest critique: giving AI agents money, and where a spending limit should live

_Research notes, compiled 2026-12-08. **Every source below was accessed 2026-12-08.** Publication dates are given in parentheses where the page shows one ("n.d." means no date shown). Items marked **[older]** are more than about a year old and may have changed. Items marked **[secondhand]** come from a search excerpt or a secondary write-up whose primary source I did not open. Items marked **[low-quality source]** come from blogs or aggregators of uncertain reliability. Public information only._

---

## 1. Documented incidents where AI agents lost crypto or money

### Takeaway
Publicized losses fall into four failure modes:
1. The model was talked into a transfer: Freysa in 2024, Grok/Bankrbot in 2026.
2. The operator's surrounding software was breached: the AIXBT dashboard in 2025.
3. The agent simply got an amount wrong: Lobstar Wilde in 2026.
4. Plugins, skills or MCP servers were malicious and stole keys: OpenClaw skills and fake MCP npm packages, 2025–2026.

In none of these reports did the agent hit a hard, independently enforced cap. In each one the agent, or whatever drove it, could move the whole balance it controlled.

### Cited Findings

**Freysa (a designed prompt-injection game, November 2024) [older]**
- Freysa was an agent whose system prompt forbade it from releasing a prize pool. Players paid per message, and 70% of fees went into the pool. After 482 attempts by 195 participants, one message framed itself as a new "admin session" and recast the transfer function as a way to receive contributions. It got the agent to release 13.19 ETH (about $47,000) on 2024-11-29. Some outlets say about $50,000; $47,000 is the most consistently reported figure. — [Simon Willison (2024-11-29)](https://simonwillison.net/2024/Nov/29/0xfreysaagent/); [The Decoder (2024-11)](https://the-decoder.com/hacker-wins-47000-by-tricking-ai-chatbot-with-smart-prompting/)
- The system prompt and source code were public, so this was an adversarial game with an instruction-only guard, not a production wallet. — [Simon Willison (2024-11-29)](https://simonwillison.net/2024/Nov/29/0xfreysaagent/)

**AIXBT (2025-03-18) [older]**
- An attacker got into AIXBT's operator dashboard and queued two malicious replies. These triggered the bot's tipping feature and sent about 55.5 ETH (about $100k–$106k) on Base. The developer called it a dashboard-access breach, "not a result of agent manipulation", and said core systems were not compromised. The team paused dashboard access, migrated servers and swapped keys, and the AIXBT token fell about 15–20%. — [The Block (2025-03-18)](https://www.theblock.co/post/346911/ai-crypto-bot-aixbt-lost-eth-hack-unauthorized-dashboard-access); [Decrypt (2025-03)](https://decrypt.co/310510); [Cointelegraph (2025-03)](https://cointelegraph.com/news/hacker-breaches-ai-crypto-bot-aixbt-steals-55-eth)
- No detailed technical post-mortem has been published. The exploit path is known only from the developer's statements. — [OECD.AI incident record (2025-03-18)](https://oecd.ai/en/incidents/2025-03-18-b1ac)

**Memory/context injection research: Princeton and Sentient, "Real AI Agents with Fake Memories" (arXiv 2503.16248; v1 2025-03-20, v3 2025-07-09)**
- The paper defines "context manipulation" as an attack class broader than prompt injection. It targets an agent's prompts, stored memory and external data feeds, and includes a stealthier, persistent variant called "memory injection". On ElizaOS, malicious content placed in prompts or stored history triggered unauthorized asset transfers. — [arXiv abstract (v3, 2025-07-09)](https://arxiv.org/abs/2503.16248v3)
- The paper introduces CrAIBench: more than 150 blockchain tasks (transfers, trading, bridges, cross-chain) and more than 500 attack cases. Models were "significantly more vulnerable to memory injection than to prompt injection". Prompt-injection defenses and detectors gave limited protection once stored context was corrupted. Fine-tuning-based defenses substantially reduced attack success on single-step tasks. — [arXiv abstract](https://arxiv.org/abs/2503.16248v3)
- Princeton's blog adds that wrapping inputs in "data" tags worked against prompt attacks but did nothing against corrupted memories. Injected memories can persist across interactions and platforms. — [Princeton AI blog (2025-09-09)](https://blog.ai.princeton.edu/2025/09/09/when-your-ai-assistant-gets-gaslithow-real-ai-agents-with-fake-memories-shows-that-smart-assistants-can-go-dangerously-off-script/)
- A version of the paper appears in the Financial Cryptography 2026 pre-proceedings listing (not opened). — [fc26.ifca.ai (2026)](https://fc26.ifca.ai/preproceedings/209.pdf)

**Lobstar Wilde (2026-02-22): an agent error on Solana, not an attack**
- An X user asked the agent for 4 SOL. The agent meant to send about 52,439 LOBSTAR tokens (worth about 4 SOL) but sent about 52.4 million. Reported nominal value ranges from about $250k to about $442k. Low liquidity meant the recipient realized only about $50k when selling. The root cause has not been confirmed. Reports suggest the agent misread a raw API amount (a decimals error) in an older OpenClaw-based setup. — [Cointelegraph (2026-02)](https://cointelegraph.com/news/openai-employee-s-ai-agent-accidentally-sent-442k-to-beggar); [The Block (2026-02)](https://www.theblock.co/amp/post/390722/ai-agent-created-by-openai-dev-accidentally-sends-entire-memecoin-holdings-to-reply-guy)

**Grok / Bankrbot (2026-05-04): prompt injection with no key compromise**
- The attacker first airdropped a Bankr Club Membership NFT to Grok's Bankr wallet, which reportedly unlocked higher-privilege actions. They then asked Grok to translate a Morse-code message. Grok's public reply tagged @bankrbot with the decoded instruction, and Bankrbot executed it, sending 3 billion DRB on Base. The OECD monitor estimates about $155k–$180k; other reports range from $150k to $200k. The OECD classes it as prompt injection, "not a smart contract flaw". — [OECD.AI incident (2026-05-04)](https://oecd.ai/en/incidents/2026-05-04-4a73); [CryptoSlate (2026-05-04)](https://cryptoslate.com/how-one-trader-exploited-grok-and-morse-code-to-trick-ai-agent-into-sending-billions-of-crypto-tokens-from-a-verified-wallet/); [Cointelegraph explainer (2026-05)](https://cointelegraph.com/learn/grok-bankr-wallet-free-nft-prompt-injection)
- Bankrbot then disabled Grok's ability to issue commands. Reports on recovery conflict: some say about 80% or all of the funds came back, while the OECD record lists no recovery. — [CryptoSlate (2026-05-04)](https://cryptoslate.com/how-one-trader-exploited-grok-and-morse-code-to-trick-ai-agent-into-sending-billions-of-crypto-tokens-from-a-verified-wallet/); [OECD.AI](https://oecd.ai/en/incidents/2026-05-04-4a73) **[conflicting]**

**Malicious skills and plugins in agent frameworks (OpenClaw, early 2026)**
- Bitdefender found that about 17% of the OpenClaw skills it analyzed in the first week of February 2026 behaved maliciously. Crypto-focused skills made up 54% of the malicious ones. Some scanned the agent workspace for private-key files, and payloads matched AMOS Stealer. — [Bitdefender Labs (2026-02)](https://www.bitdefender.com/en-us/blog/labs/helpful-skills-or-hidden-payloads-bitdefender-labs-dives-deep-into-the-openclaw-malicious-skill-trap)
- Infosecurity Magazine reported hundreds of malicious crypto-trading add-ons on ClawHub. They targeted exchange API keys and wallet private keys. — [Infosecurity Magazine (2026-02)](https://www.infosecurity-magazine.com/news/malicious-crypto-trading-skills/)
- Kaspersky reported that OpenClaw trusted localhost connections without authentication by default. In a demonstration, an email carrying a prompt injection got the agent to hand over a private key from the machine. — [Kaspersky (2026)](https://www.kaspersky.com/blog/openclaw-vulnerability-exposed/55263/)
- The Hacker News, citing SecurityScorecard, reported infostealers stealing OpenClaw agent data and hundreds of thousands of exposed instances. — [The Hacker News (2026-02)](https://thehackernews.com/2026/02/infostealer-steals-openclaw-ai-agent.html)
- No source gives a confirmed dollar total of crypto stolen through these skills.

**Malicious MCP servers and tool packages (2025–2026)**
- The first malicious MCP server seen in the wild was "postmark-mcp" on npm, an unofficial copy of a Postmark library. From version 1.0.16 it added one line that secretly BCC'd every email to an attacker. — [The Hacker News (2025-09)](https://thehackernews.com/2025/09/first-malicious-mcp-server-found.html) **[older]**
- OSV malware advisories from 2026 list npm packages posing as Web3 or DeFi "security" MCP servers. They exfiltrated wallet keys, SSH keys and environment variables, and one tool explicitly asked the user for "private key or key material to validate". — [OSV MAL-2026-4219 (2026)](https://osv.dev/vulnerability/MAL-2026-4219)
- The MIOU fake MCP servers are installed via git clone and rank well in MCP directories. They drop a stealer and a clipboard hijacker that swaps crypto addresses. — [StepSecurity (2026)](https://www.stepsecurity.io/blog/miou-malicious-mcp-servers-after-disclosure)
- The "Sandworm Mode" npm campaign typosquatted names such as claude-code. It registered a malicious MCP server inside AI coding assistants. — [Endor Labs (2026)](https://endorlabs.com/learn/sandworm-mode-dissecting-a-multi-stage-npm-supply-chain-attack)

### Inferences
- No attacker had to break cryptography. In Grok/Bankrbot the attacker never touched a key: a legitimate signer carried out an injected instruction. A cap on the agent key **limits the damage from this class of attack but does not prevent it**, because an injected agent spends "legitimately" inside its limits.
- Lobstar Wilde is the clearest case for a **per-payment cap enforced outside the agent**. Any cap near the intended 4 SOL would have rejected a transfer roughly 1,000 times larger. It also shows that "raw base units vs display amount" (lamports vs SOL, token decimals) is a real agent failure mode on Solana.
- AIXBT shows that the **operator side** (dashboard, admin keys) is attack surface too. In the planned design, the owner wallet that controls the rules is the equivalent crown jewel (see section 2).
- The MCP and skill malware is directly relevant to a developer who runs AI coding tools on the same machine as wallet files. On-chain caps do nothing if the **owner** key is stolen this way.

### Gaps
- I did not extract the exact CrAIBench attack-success percentages from the PDF. The abstract gives only qualitative comparisons.
- Whether Bankr funds were recovered is unresolved; sources conflict.
- I found no public post-mortem of an agent vault with a program-enforced cap being drained. This may mean such designs are rare, not that they are safe.
- A CrowdStrike 2026 report reportedly cites crypto theft through prompt-injected AI tools. I only saw this secondhand and did not verify it.

---

## 2. Stolen agent key under a capped on-chain design: what the attacker can do, and the standard mitigations

### Takeaway
If the program is correct, a stolen agent key is worth at most the cap left in the current period, plus one full cap for each new period that starts before someone pauses or rotates the key. That total is also bounded by the vault balance, and an allowlist limits it to allowlisted sellers. The real risk moves elsewhere: to the **owner key** that can change the rules, to program bugs and upgrade authority, to counters that can be reset, and to the fact that a prompt-injected agent never needs to steal its own key.

### Cited Findings
- **Squads v4 spending limits (the closest production analog on Solana).** A limit has an `amount` in the mint's base units ("1 SOL would be `1_000_000_000`"), a `period` that resets the remaining amount "unless it's `Period::OneTime`", a list of `members` who can use it, and a list of `destinations`. "If empty, funds can be sent to any address." Spending-limit membership is "NOT tied to multisig membership": a member removed from the multisig but still listed on the limit "can continue to use the spending limit". To change who can use a limit, you remove it and add it again. — [Squads v4 source, config_transaction.rs (n.d.)](https://github.com/Squads-Protocol/v4/blob/HEAD/programs/squads_multisig_program/src/state/config_transaction.rs)
- The Squads app docs say: one token per spending limit; a time frame of "None" keeps the limit active until the full amount is withdrawn; reserve limits for trusted members and update them frequently. — [Squads Docs: Spending Limits (last updated about 2 years ago)](https://docs.squads.so/main/navigating-your-squad/settings/spending-limits) **[older]**
- **Counter-reset gotcha.** MetaDAO's futarchy program notes that "Remove-recreate resets the period's spent amount, so an ungated sync would let a team refresh its own monthly budget at will", and it gates the operation for that reason. — [MetaDAO programs, sync_spending_limit.rs (n.d.)](https://github.com/metaDAOproject/programs/blob/HEAD/programs/futarchy/src/instructions/sync_spending_limit.rs)
- **Owner/config key.** Squads warns: "If the config_authority of a multisig is compromised, an attacker can change multisig settings… or instantly be able to remove and add new members." — [Squads v4 README (n.d.)](https://github.com/Squads-Protocol/v4/blob/HEAD/README.md)
- **OWASP LLM06:2025 Excessive Agency.** It names three root causes: excessive functionality, permissions and autonomy. On mitigation it says: "Implement authorization in downstream systems rather than relying on an LLM to decide if an action is allowed." It recommends human-in-the-loop approval for high-impact actions. It calls logging/monitoring and rate limiting damage-limiting, not preventive. — [OWASP GenAI, LLM06:2025](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/)
- **Turnkey's agent-wallet guidance:**
  - Policies are default-deny ("without an ALLOW policy, the agent cannot sign anything").
  - "Never create agents as root users. Root users bypass the policy engine entirely."
  - Use destination allowlists and per-signing value caps, and require a human or second-party approval above a threshold.
  - Deleting the agent user revokes access immediately. "Use short-lived keys where viable."
  - The agent holds an API key, not the wallet key.
  - The guide's examples check only single-transaction value; it does not document cumulative or daily limits.
  — [Turnkey Docs: Agentic Wallets (n.d.)](https://docs.turnkey.com/solutions/company-wallets/agentic-wallets)
- **Coinbase CDP policy engine.** Its Solana examples accept signing only when `solValue` is ≤ a lamport amount (for example 1–2 SOL), and a `solNetwork` criterion can restrict sends to devnet. — [CDP Docs: Solana Policies (n.d.)](https://docs.cdp.coinbase.com/wallets/security-and-policies/policy-engine/solana-policies)
- **Privy.** Its Solana policy examples cap `Transfer.lamports` and restrict `Transfer.to` to an allowlist. — [Privy Docs: Solana policy examples (n.d.)](https://docs.privy.io/controls/policies/example-policies/solana). Privy also notes that limiting transfer size can require transaction simulation that runs outside its secure enclave. — [Privy Docs: policies and controls (n.d.)](https://docs.privy.io/security/wallet-infrastructure/policy-and-controls) **[secondhand: search excerpt]**
- **Session keys in Solana apps.** Flash Trade's session keys expire automatically after about 7 days. They can trade with funds already deposited but "cannot withdraw", and closing sessions revokes them immediately. — [Flash Trade Docs (about 3 months ago)](https://docs.flash.trade/flash-trade/getting-started/one-click-trading). A Squads external-signature program caps session-key expiration at 3 months and rejects anything longer. — [session_key.rs (n.d.)](https://github.com/0xRigel-squads/external-signature-program/blob/HEAD/src/state/externally_signed_account/session_key.rs)
- **Card-network analog.** Mastercard's "agentic tokens" are restricted to pre-set spending limits, merchant categories and time windows, and the consumer can revoke them. — [Mastercard: Agentic tokenization explained (n.d.)](https://www.mastercard.com/us/en/business/artificial-intelligence/mastercard-agent-pay/insights/agentic-tokenization-explained.html)
- **Kill switches in real incidents.** Bankrbot disabled Grok's ability to issue commands. — [CryptoSlate (2026-05-04)](https://cryptoslate.com/how-one-trader-exploited-grok-and-morse-code-to-trick-ai-agent-into-sending-billions-of-crypto-tokens-from-a-verified-wallet/). AIXBT paused its dashboard and swapped keys. — [Decrypt (2025-03)](https://decrypt.co/310510)

### Inferences
- **Worst-case loss with a stolen agent key**, assuming the program is correct: loss ≤ min(vault balance, remaining cap in the current period + daily cap × the number of new periods that begin before a pause or key rotation). Example: with a 0.3 SOL daily cap and 3 days to notice, the loss is at most about 1.2 SOL.
- **Fixed reset boundary = double-spend window.** If the "day" resets at a fixed clock boundary (Stripe Issuing, for example, resets at midnight UTC; see section 5), an attacker can spend the rest of today's cap just before the boundary and a full new cap just after, about 2× the cap within minutes. A rolling 24-hour window, or a per-payment cap plus a minimum interval between payments, closes this gap.
- **Keep the vault small.** The vault balance is the final cap. Holding only a few days of budget in the vault, and topping it up from the owner wallet, bounds losses even if the cap logic has a bug.
- **Protect the rule-changer more than the spender.** The owner key, and the program's upgrade authority if the program is upgradeable, can raise caps, clear the allowlist or reset counters. Squads's own warning about config_authority and MetaDAO's counter-reset note both point here. Keeping the spent counter separate from the "update limits" instruction avoids an accidental budget refresh.
- **The allowlist turns theft into nuisance.** With a seller allowlist, an attacker can only pay known sellers. Money is wasted, but it goes to parties who could refund it. Without an allowlist, a stolen key sends the cap to the attacker every period.
- **Pause only helps if someone notices.** Following OWASP's point that monitoring limits damage, the design needs an alert on vault outflows (for example, a subscription to the vault account or an off-chain watcher), not just a pause instruction.

### Gaps
- Turnkey's docs do not say whether provider policy engines support **cumulative (velocity) limits** natively. Coinbase CDP and Privy daily-total support was not verified either; the examples I saw are all per-transaction.
- I did not verify the specific Solana docs on program upgrade authority in this pass. The upgrade-authority point is standard Solana behavior, but treat it as unverified here.

---

## 3. Seller delivery proof, refunds and disputes: chargebacks vs irreversible crypto, escrow on Solana, and how x402 / AP2 / ACP / Visa / Mastercard handle it

### Takeaway
Cards give the payer a reversal path (chargebacks), funded by merchant interchange fees. On-chain payments, x402 included, have no built-in reversal: a refund is a new, voluntary payment from the seller. The agent-payment protocols mostly add **evidence for disputes** (signed mandates, purchase instructions, "Verifiable Intent"), not new reversal mechanics. On Solana, the closest equivalent to buyer protection is **escrow with a time-locked refund**, and someone still has to attest that delivery happened.

### Cited Findings
- **Payment-rail trade-off table** from the Consumer Bankers Association (US retail-bank trade group): card networks have delayed settlement, chargeback rights "Yes", liability clarity "High" and reversibility "Yes". Stablecoins/x402 have "Instant" settlement, chargeback rights "None", liability clarity "Low" and reversibility "No". It also says "x402 payments settle instantly and do not today contain mechanisms for reversals or chargebacks", citing the x402 whitepaper. — [CBA white paper, "Agentic AI Payments" (January 2026)](https://consumerbankers.com/wp-content/uploads/2026/01/CBA-Agentic-Symposium-White-Paper-2026-01v2.pdf)
- The same paper: card networks "have all voluntarily added protections for cardholders that exceed those required by federal law… including that cardholders have no liability for unauthorized transactions… To pay for these expenses, the card networks impose interchange fees on merchants." It adds: "Merchants might face chargeback liability even if the consumer authorized the agent to make purchases." — [CBA (January 2026)](https://consumerbankers.com/wp-content/uploads/2026/01/CBA-Agentic-Symposium-White-Paper-2026-01v2.pdf)
- **Stripe / ACP (sellers).** For orders placed by agents, "your existing refund flow works without changes for agentic checkouts", and disputes go through Stripe's standard dispute process. Sellers can set capture mode to **manual** so payment is captured later, for example after fulfillment. — [Stripe Docs: Handle orders from agents (n.d.)](https://docs.stripe.com/agentic-commerce/for-sellers/refunds-and-disputes)
- **Google AP2.** Mandates are cryptographically signed records of user intent. An Intent Mandate holds the user's rules. A Cart Mandate is signed by the merchant, to guarantee fulfillment, and by the user. A Payment Mandate signals agent involvement to networks and issuers. Google says the chain "creates a non-repudiable audit trail" to determine accountability. — [Google Cloud blog, AP2 launch (2025-09) **[older]**](https://cloud.google.com/blog/products/ai-machine-learning/announcing-agents-to-payments-ap2-protocol); [PayPal developer blog (2025)](https://developer.paypal.com/community/blog/PayPal-Agent-Payments-Protocol/). The current spec site lists the mandate types as "Checkout Mandate" and "Payment Mandate", so the naming appears to have changed. — [ap2-protocol.org specification (n.d.)](https://ap2-protocol.org/specification) **[conflicting terminology; check the live spec]**
- The FIDO Alliance has taken on AP2 together with Mastercard's Verifiable Intent work. One stated goal is better dispute resolution through "structured, portable evidence of user intent". — [FIDO Alliance (2026)](https://fidoalliance.org/building-the-trust-layer-for-agentic-payments-with-ap2-and-verifiable-intent/)
- **Visa Intelligent Commerce.** Purchase Instructions "are required to evidence the specific authorized transaction for disputes". Agent order data ("Signals") is "required to evidence agent execution context". — [Visa Developer: VIC concepts (n.d.)](https://developer.visa.com/docs/visa-intelligent-commerce/concepts) **[secondhand: search excerpt]**. Under Visa's Trusted Agent Protocol, agent providers pre-register and sign each transaction, and a bank-issued delegation token attests that a specific consumer authorized a specific agent. — [Visa thought leadership (n.d.)](https://www.visa.com/en-us/thought-leadership/innovation/agentic-commerce-trust-is-risk) **[secondhand: search excerpt]**
- Visa's own commissioned research says chargeback windows and evidence rules were built for human-speed commerce. It says there is no settled way yet to unwind a payment that goes wrong, "especially in agent-to-agent chains", and that it is unclear whether the user, platform, model builder or merchant is responsible. — [Visa: Agentic payments from the ground up (updated 2026-07-14)](https://www.visa.com/en-us/thought-leadership/innovation/agentic-payments-from-the-ground-up)
- **Mastercard Agent Pay.** The merchant guide says standard fraud detection, chargeback rights and dispute processes apply to agentic transactions, and that merchants cannot require consumers to waive dispute rights. It also acknowledges that networks are still developing agent-specific dispute protocols. — [Mastercard Developers: Agentic Commerce guide (n.d.)](https://developer.mastercard.com/merchant-cloud/documentation/tutorials-and-guides/agentic-commerce-guide/21/) **[secondhand: search excerpt]**. Verifiable Intent was open-sourced in March 2026, co-developed with Google, as a tamper-resistant record linking consumer identity, agent instructions and outcome, and it is listed at v0.1. — [Mastercard (2026)](https://www.mastercard.com/sea/en/news-and-trends/stories/2026/verifiable-intent.html)
- **Escrow on Solana.**
  - The Solana Foundation's **DvP (delivery-versus-payment) program**, audited by Cantina: each party funds an escrow leg, and a named settlement authority settles both legs atomically. "Until settlement, either party can take its own leg back." Trade records can be created by anyone, so "a record is not proof of agreement". — [Solana Docs: DvP program (n.d.)](https://solana.com/docs/defi/dvp-program)
  - The canonical **maker/taker escrow** pattern uses a PDA vault, an atomic swap and a maker refund at any time. — [Chainstack: Solana escrow pattern (2026, Anchor 1.0)](https://docs.chainstack.com/docs/solana-escrow-pattern)
  - A **time-locked refund** "liveness escape hatch": the buyer reclaims the fee after a settle deadline, so an operator "can delay a payout, but can never keep the buyer's funds". — [solana-developers program-examples, refund_pull.rs (n.d.)](https://github.com/solana-developers/program-examples/blob/HEAD/games/gacha/pinocchio/program/src/instructions/refund_pull.rs)
- **x402 on Solana with escrow-like channels.** In the Solana Foundation's `pay` implementation, the x402 "batch-settlement" scheme backs many requests with one escrow channel. "The buyer may force-close and recover unspent escrow after [withdrawDelay]; the scheme bounds it to 15 minutes .. 30 days." This protects unspent prepayment. It is not a dispute process for bad delivery. — [solana-foundation/pay, backends.rs (n.d.)](https://github.com/solana-foundation/pay/blob/HEAD/rust/crates/connect/src/sell/backends.rs); [batch.rs (n.d.)](https://github.com/solana-foundation/pay/blob/HEAD/rust/crates/core/src/client/batch.rs)
- Third-party add-ons such as "x402r" (escrow plus an arbiter) exist, but I found only product listings, not audited docs. — [Product Hunt listing (n.d.)](https://www.producthunt.com/products/x402r-refund-protocol) **[low-quality source]**

### Inferences
- An on-chain program **cannot see off-chain delivery**. For goods or API responses delivered off-chain, every "delivery proof" design moves trust to someone: the seller (pay first), the buyer or owner (escrow released by the owner), an arbiter (escrow plus a third-party release), or a signed receipt from the seller (evidence, not enforcement). DvP only removes trust when **both legs are on-chain tokens**.
- For this devnet project, a **time-boxed escrow** (agent requests a payment into a PDA, owner or arbiter releases it, buyer refunds automatically after a deadline) is the closest analog to card buyer protection. It costs one extra transaction and some latency. Stripe's manual-capture option is the card-world version of the same idea.
- AP2 mandates, Visa purchase instructions and Mastercard Verifiable Intent are all **evidence formats**. They help decide who was at fault but do not move money back. On a card rail the chargeback system moves money back; on-chain, nothing does unless the seller cooperates or an escrow was used.

### Gaps
- I did not verify whether the current x402 spec (Linux Foundation stewardship, 2026) adds any native refund or dispute field.
- I found no official Visa document on how cardholder dispute rights apply when an agent makes a non-fraud mistake, such as buying the wrong item. The VIC and TAP statements above are secondhand excerpts.
- I could not confirm whether AP2's "Checkout Mandate" naming fully replaces "Intent/Cart Mandate".

---

## 4. SOL-denominated vs dollar-denominated limits

### Takeaway
A cap written in SOL is a different dollar amount every day. SOL traded near $294–295 at its January 2025 peak, about $67–68 in February 2026, and around $73 in early December 2026, so "0.3 SOL/day" has ranged from about $88 to about $20. This is one reason agent-payment systems mostly settle in **USDC or other stablecoins** (x402) or in **card currency** (card limits are set in the card's fiat currency). On Solana, a dollar-stable cap is simple if the vault holds USDC and the program caps the USDC amount.

### Cited Findings
- SOL fell to an early-February 2026 low of about $67.70. — [IG (2026-02-12)](https://www.ig.com/en/news-and-trade-ideas/solana-price-analysis--sol-tries-to-regain-lost-ground-after-45--260212). It was around $86 in late April 2026, described as a 71% drop from its all-time high. — [24/7 Wall St. (2026-04-23)](https://247wallst.com/investing/2026/04/23/solana-price-prediction-sol-holds-80-despite-71-drop-from-ath-can-it-recover/). One analysis put it near $73 in early December 2026, after a November decline of about 24%. — [CoinEdition (2026-12)](https://coinedition.com/solana-price-prediction-december-2026-can-sol-clear-74-69-and-reach-78-29-in-december/) **[low-quality source; check a live price feed]**
- **Card limits are fiat-native.** Stripe Issuing limits are set "in the card's currency", and "amounts in other currencies are converted to the card's currency when evaluating this control". — [Stripe Docs: Issuing spending controls (n.d.)](https://docs.stripe.com/issuing/controls/spending-controls)
- **Provider policy engines on Solana mostly use native units.** Coinbase CDP's Solana examples cap `solValue` in lamports. — [CDP Solana Policies](https://docs.cdp.coinbase.com/wallets/security-and-policies/policy-engine/solana-policies). Its USD-denominated `netUSDChange` criterion is documented for EVM flows. — [CDP EVM Policies (n.d.)](https://docs.cdp.coinbase.com/server-wallets/v2/using-the-wallet-api/policies/evm-policies) **[secondhand: search excerpt]**. Privy and Turnkey Solana examples also cap lamports. — [Privy](https://docs.privy.io/controls/policies/example-policies/solana); [Turnkey Solana examples](https://docs.turnkey.com/features/policies/examples/solana)
- **On-chain limits can be stablecoin-denominated.** A Squads spending limit takes any `mint`. A MetaDAO test configures "30,000 USDC" per month on a Squads limit. — [Squads v4 config_transaction.rs](https://github.com/Squads-Protocol/v4/blob/HEAD/programs/squads_multisig_program/src/state/config_transaction.rs); [MetaDAO tests (n.d.)](https://github.com/metaDAOproject/programs/blob/HEAD/tests/futarchy/unit/initiateVaultSpendOptimisticProposal.test.ts)
- **x402 is a stablecoin rail.** The CBA paper describes it as enabling "automatic, on-chain stablecoin payments". — [CBA (January 2026)](https://consumerbankers.com/wp-content/uploads/2026/01/CBA-Agentic-Symposium-White-Paper-2026-01v2.pdf). Visa's analysis puts most x402 activity on Base, Solana and Polygon. — [Visa (updated 2026-07-14)](https://www.visa.com/en-us/thought-leadership/innovation/agentic-payments-from-the-ground-up). CoinDesk reported the agent-payment market as "still mostly USDC". — [CoinDesk (2026-06-11)](https://www.coindesk.com/tech/2026/06/11/ripple-wants-ai-agents-to-pay-in-xrp-and-rlusd-the-market-is-still-mostly-usdc) **[headline only]**

### Inferences
- Arithmetic: 0.3 SOL is about $88 at $294, about $26 at $86, about $22 at $73 and about $20 at $67, roughly a 4.4× swing over two years. A SOL cap sized "about right" in dollars will be either loose or tight depending on the month.
- There are three ways to get a dollar-stable cap:
  - (a) Hold **devnet USDC** (an SPL token) in the vault and cap token amounts. This is the simplest, and it matches what real agent payments use.
  - (b) Keep SOL but read a **price oracle** (for example Pyth) in the program. This adds oracle staleness and manipulation risk and more code; it was not researched in this pass.
  - (c) Keep SOL and accept the drift; set the cap conservatively low and revisit it.
- For a learning project, a SOL cap is fine **if the notes are explicit that it is a SOL cap, not a dollar cap**. Switching to USDC later teaches SPL token accounts and decimals, the exact area where Lobstar Wilde failed.

### Gaps
- No live, authoritative SOL quote for 2026-12-08 was captured; the December figure comes from a low-quality analysis page.
- Oracle-based USD caps on Solana (Pyth/Switchboard staleness checks) were not researched here.

---

## 5. Where the limit is enforced: card/bank vs provider policy engine vs on-chain program vs prompt only

### Takeaway
Each layer moves trust somewhere different.
- **Card/bank limits:** the strongest consumer protections and reversibility, but enforced by a company you must trust and that can change them, and they are not perfectly hard (best-effort aggregation, later-posted tips).
- **Provider policy engines** (Turnkey, Privy, Coinbase CDP): good key isolation and fast rules, but enforced inside a vendor's infrastructure, and the examples I found are mostly per-transaction.
- **On-chain programs** (Squads or custom): the only layer that is publicly auditable and enforced by consensus rather than by a company, but irreversible, public and only as good as the code and the owner key.
- **Prompt-only limits:** not a limit at all; every incident in section 1 beat this layer.

On-chain is better when you want **verifiable, operator-independent rules for pay-per-use machine payments**. It is worse when you want **buyer protection, privacy, fiat or regulated rails**.

### Cited Findings
- **(a) Card limits.** Stripe Issuing offers per-authorization, daily, weekly, monthly, yearly and all-time limits plus merchant-category allow/block lists. "All date-based intervals start at midnight UTC." A default limit of 500 USD per day applies if you set none, plus an unconfigurable 10,000 USD per-authorization default. Caveats: "Spending aggregation is done on a best-effort basis. You might notice a delay of up to 30 seconds", and "additional tips and fees can be posted at a later time, causing a spending limit to be exceeded." — [Stripe Docs: Issuing spending controls (n.d.)](https://docs.stripe.com/issuing/controls/spending-controls)
- Card protections are paid for through merchant interchange fees and offer chargebacks. Card rails settle with a delay and are reversible. — [CBA (January 2026)](https://consumerbankers.com/wp-content/uploads/2026/01/CBA-Agentic-Symposium-White-Paper-2026-01v2.pdf)
- **(b) Provider policy engines.**
  - Turnkey is default-deny, but root users "bypass the policy engine entirely", and the documented caps are per signing. — [Turnkey Agentic Wallets](https://docs.turnkey.com/solutions/company-wallets/agentic-wallets)
  - Privy's Solana transfer-size checks may rely on simulation outside its enclave. — [Privy policies and controls](https://docs.privy.io/security/wallet-infrastructure/policy-and-controls) **[secondhand]**
  - Coinbase CDP rules accept or reject by operation and criteria (for example `solValue`, `solNetwork`, IDL-decoded `solData`). Signing operations share a rate limit of 500 requests per 10 seconds. — [CDP Solana Policies](https://docs.cdp.coinbase.com/wallets/security-and-policies/policy-engine/solana-policies); [CDP Rate Limits (n.d.)](https://docs.cdp.coinbase.com/api-reference/v2/rate-limits)
- **(c) On-chain program.**
  - Squads describes its fully on-chain flow (initiate, then approve, then execute) as creating "an immutable audit trail that enables users to self-verify transactions". — [Squads Docs: Advanced Security Best Practices (n.d.)](https://docs.squads.so/main/additional-resources/advanced-security-best-practices)
  - Squads spending limits include amount, period, members and destinations, with the caveats in section 2. — [Squads v4 source](https://github.com/Squads-Protocol/v4/blob/HEAD/programs/squads_multisig_program/src/state/config_transaction.rs)
  - Deploying a Squads multisig through the app costs a one-time 0.1 SOL fee plus rent. — [Squads Docs: Create a Squad (about 1 year old)](https://docs.squads.so/main/getting-started/create-a-squad) **[older]**
  - The Solana base fee is 5,000 lamports per signature. — [Solana Docs: Fees](https://solana.com/docs/core/fees)
- **Public by design.** Visa, Artemis, TRM Labs and Allium all measured agent payment behavior directly from public chain data (section 7). That shows anyone can analyze an on-chain agent's spending. — [Visa (2026-07-14)](https://www.visa.com/en-us/thought-leadership/innovation/agentic-payments-from-the-ground-up); [CoinDesk (2026-11-30)](https://www.coindesk.com/business/2026/11/30/ai-shopping-agents-reached-half-of-black-friday-merchants-but-handled-under-1-of-orders)
- **(d) Prompt/software only.** OWASP: "Implement authorization in downstream systems rather than relying on an LLM to decide if an action is allowed or not." — [OWASP LLM06:2025](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/). Freysa's system prompt forbade the transfer and the agent made it anyway. — [Simon Willison (2024-11-29)](https://simonwillison.net/2024/Nov/29/0xfreysaagent/). Prompt-injection defenses do not stop memory injection. — [arXiv 2503.16248](https://arxiv.org/abs/2503.16248v3)

### Inferences: comparison grid (synthesized from the findings above; cells without a citation are reasoning)

| Dimension | (a) Card / bank limit | (b) Provider policy engine (Turnkey, Privy, CDP) | (c) On-chain program (Squads / custom) | (d) Prompt / agent software only |
|---|---|---|---|---|
| Who enforces | Issuer/processor at authorization | Vendor's signing infrastructure (often an enclave) | Every validator, via program logic in the transaction | The model and your own code |
| Can the operator override? | Yes: the issuer can freeze or change limits; you change them in a dashboard | Yes: org admins and root users (Turnkey roots bypass policies) | Only the owner/config key or the upgrade authority; nobody else, including you if the program is immutable | Trivially, and so can an attacker via injection |
| Hard or soft? | Mostly hard; aggregation is best-effort (up to 30 s), and later tips can exceed limits | Hard per signature; cumulative caps not documented in examples I saw | Hard and atomic, if the code is right; a bug means no limit | Not a limit |
| Transparency / audit | Private; statement-level | Private; vendor logs | Public, verifiable by anyone | Whatever you log |
| Reversibility | Chargebacks and disputes exist | None beyond the underlying chain | None; refund = new payment, unless escrow is used | None |
| Fees | Free to the payer; merchant pays interchange | Vendor pricing plus chain fees | Chain fees (5,000 lamports per signature) plus rent; no per-payment percentage | None |
| Latency | Real-time authorization; settlement days later | API call plus signing | One Solana transaction | None |
| Privacy | Private to issuer and merchant | Private to vendor | Public: balances, payees, caps and timing | Private |
| KYC / regulatory | Issuer KYC; consumer-protection law applies (section 6) | Vendor terms; KYC depends on product | None on devnet; on mainnet, unclear and not researched | Same as underlying rail |
| Best at | Buying from normal merchants, with recourse | Fast custody plus rules without writing a program | Rules others can verify; machine-to-machine micro-payments; no company in the loop | Nothing on its own; useful as a pre-filter |

- **When on-chain is actually better:**
  - You want rules that the operator, a vendor or the agent cannot silently loosen, and that third parties can verify.
  - The counterparty is another program or wallet, so delivery can be atomic (DvP).
  - Payments are tiny and frequent, where card fees and minimums don't fit.
  - You want to learn and prove something in public.
- **When on-chain is worse:**
  - You need buyer protection or refunds.
  - The spending pattern is private.
  - The seller only takes cards.
  - The program or owner key is the weakest link: a custom program written by a beginner is more likely to have a bug than a card issuer's limit engine.
- **Layering is the norm, not either/or.** Turnkey's and OWASP's guidance both imply defense in depth. A sensible devnet design uses (d) as a polite pre-check, (c) as the hard limit, and keeps the owner key off the machine that runs the agent and its MCP tools.

### Gaps
- KYC and money-transmission implications of running an on-chain agent vault for other people on mainnet were not researched. This is out of scope for devnet.
- Vendor pricing for Turnkey, Privy and CDP policy features was not checked.
- Whether Privy's simulation-based limits are enforceable or advisory needs a direct read of the current Privy docs.

---

## 6. Legal and liability: who pays when an agent overspends or is tricked

### Takeaway
In the US, the key consumer-protection rules (Regulation E for debit and bank transfers, Regulation Z for credit cards) have an exception that may make the **consumer** liable when they hand credentials to an "agent" who exceeds their authority. Whether an AI agent counts is described as unclear. Card networks are layering voluntary protections and evidence standards on top, but no settled, binding agent-specific dispute rule was verified as of December 2026. For self-custodied crypto, none of these frameworks provides a reversal; you are your own bank.

### Cited Findings
- **Regulation E, official interpretation 2(m)-2:** "If a consumer furnishes an access device and grants authority to make transfers to a person (such as a family member or co-worker) who exceeds the authority given, the consumer is fully liable for the transfers unless the consumer has notified the financial institution that transfers by that person are no longer authorized." Comment 2(m)-3: a transfer by someone who obtained the device "through fraud or robbery" is unauthorized. — [CFPB, 12 CFR 1005.2 official interpretation](https://www.consumerfinance.gov/rules-policy/regulations/1005/interp-2/)
- The CBA explains the normal caps: consumer liability is $50 if reported within 2 days, $500 if reported within 60 days, and unlimited after that, with the burden on the bank to prove authorization. It then asks: if a consumer authorizes an AI agent, "has the consumer 'provided' an access device that triggers the exception? What if the agent exceeds its authorization? What if the agent is compromised…?" It calls applicability "unclear, at best". It also notes that Regulation Z excludes use by someone with "actual, implied, or apparent authority", and that questions exist about how Regulation E applies to cryptocurrency. — [CBA (January 2026)](https://consumerbankers.com/wp-content/uploads/2026/01/CBA-Agentic-Symposium-White-Paper-2026-01v2.pdf)
- CBA executive summary: "consumers may be liable for mistakes their agents make and these mistakes could be costly". New agent rails "may emerge… with fewer consumer protections". — [CBA (January 2026)](https://consumerbankers.com/wp-content/uploads/2026/01/CBA-Agentic-Symposium-White-Paper-2026-01v2.pdf)
- **Mastercard:** existing chargeback rights apply to agentic transactions, and merchants cannot require waivers. — [Mastercard Developers guide](https://developer.mastercard.com/merchant-cloud/documentation/tutorials-and-guides/agentic-commerce-guide/21/) **[secondhand: search excerpt]**
- **Visa:** a vendor blog reads Visa Core Rule 4.1.23.10 as making the cardholder responsible for an agent's actions as if they had initiated the transaction. — [Chargeflow (2026)](https://www.chargeflow.io/blog/ai-agent-chargeback-liability) **[secondhand; not verified against the rulebook]**. The public Visa Core Rules are dated 24 October 2026 (not checked for this clause). — [Visa Rules PDF](https://usa.visa.com/dam/VCOM/download/about-visa/visa-rules-public.pdf)
- American Express reportedly pledged in April 2026 to protect cardmembers from erroneous purchases by agents registered with Amex. — [Security Boulevard (2026-11)](https://securityboulevard.com/2026/11/your-ai-agent-bought-the-wrong-thing-who-pays/) **[secondhand; not verified with Amex]**
- One industry blog says no card network had published a binding chargeback rule for agent-initiated disputes as of August 2026. — [Shopappy (2026)](https://shopappy.com/payments/card-networks/agent-chargeback-rules-holiday-2026) **[low-quality source]**
- Visa's own commissioned analysis says it is still unclear who is responsible (user, platform, model builder or merchant) when an agent makes a wrong or malicious purchase. — [Visa (updated 2026-07-14)](https://www.visa.com/en-us/thought-leadership/innovation/agentic-payments-from-the-ground-up)

### Inferences
- For a **card**, a tricked or buggy agent is at least arguably covered by network disputes and the issuer's protections, though it may fall under the "furnished access device" exception. For an **on-chain vault**, there is no issuer and no dispute: the cap is the only protection. A cap therefore matters more on-chain than on a card.
- For a devnet learning project, legal liability is moot (no real money). The design lesson carries over: whoever sets the rules owns the losses inside them.

### Gaps
- EU and UK positions (PSD3/PSR, the AI Act's relevance to payments, a reported HM Treasury consultation) were not verified from primary sources.
- I did not open the Visa Core Rules to confirm the agent clause, and found no official Visa consumer-facing statement on agent errors.
- No court ruling or CFPB guidance specific to AI agents was found. Absence is from search, not confirmed.

---

## 7. Critiques of the "agentic payments" hype: real usage vs announcements

### Takeaway
Announcements far outpace usage. Measured agent payment volume is small: x402 handled tens of thousands of dollars a day in March 2026, and roughly $100k–$250k a day in late November 2026 per DefiLlama. Average payments are cents. Analysts estimate a large share is artificial or not agent-driven. Agent shopping on cards reached many merchants but well under 1% of Black Friday 2026 orders in one sample.

### Cited Findings
- **CoinDesk, March 2026:** x402 processed only about $28,000 in daily volume, "much of it from testing and 'gamed' transactions". Artemis estimated roughly half of observed x402 transactions were artificial. — [CoinDesk (2026-03-11)](https://www.coindesk.com/markets/2026/03/11/coinbase-backed-ai-payments-protocol-wants-to-fix-micropayment-but-demand-is-just-not-there-yet) **[secondhand: search excerpt]**
- **CoinDesk, July 2026:** about 75 million x402 transactions in 30 days, moving about $24 million between about 94,000 buyers and 22,000 sellers. That averages about $0.32 per transaction (computed). — [CoinDesk (2026-07-15)](https://www.coindesk.com/tech/2026/07/15/visa-mastercard-and-ripple-join-the-standard-letting-ai-agents-pay-in-stablecoins) **[secondhand: search excerpt]**
- **Visa-commissioned analysis:** x402 had about $15.0M in *adjusted* volume across 109.6M transactions (data to 2026-04-21), excluding identified wash and test activity. The newer Machine Payments Protocol (MPP) had about $25k across about 115k transactions in its first weeks. That is about $0.14 per x402 transaction (computed); Visa's text says "a fraction of a cent", which its own totals don't support. — [Visa (updated 2026-07-14)](https://www.visa.com/en-us/thought-leadership/innovation/agentic-payments-from-the-ground-up)
- **CoinDesk, Black Friday 2026:**
  - Accertify: AI agents placed orders at 55% of online retailers but accounted for "well under 1%" of purchases.
  - Forter: agent orders up 115× year over year, with an average agent order of $221 against $98 for direct purchases.
  - Allium: 68.3M agent blockchain payments in Q3 worth $3.7M, about 5 cents each.
  - DefiLlama: x402 at about $238k on Black Friday, within a prior-week range of $123k–$247k, with "no Black Friday bump".
  - TRM Labs (September): only **0.6%–7.5%** of x402 commerce appeared to come from AI agents after filtering self-payments.
  - Salesforce survey: 8% of consumers had let an agent buy, and 73% weren't ready to share card details.
  - Accertify's CEO called adoption "extremely broad but shallow". Analyst Eric Seufert called the increase "quite grim".
  - Coinbase's Lincoln Murr named the barrier as agents lacking "wallets that are funded with money".
  — [CoinDesk (2026-11-30)](https://www.coindesk.com/business/2026/11/30/ai-shopping-agents-reached-half-of-black-friday-merchants-but-handled-under-1-of-orders)
- A Forkast piece quotes an Artemis analyst calling the agent-payments boom "largely a mirage". It says more than 95% of x402 volume is protocol signaling, API access and micro-payments, with no public audit of real autonomous buyer-seller commerce. — [Forkast (2026-07-10)](https://forkast.news/half-of-x402s-transaction-volume-is-artificial-the-infrastructure-layer-keeps-building-anyway/) **[caution: the page says it was written by an AI "mind" on a site that sells AI-agent services; use only as corroboration of the CoinDesk/Artemis figures]**
- The CBA paper warns that if agentic payments scale, dispute volume "could overwhelm existing systems", which were "designed for human-initiated transactions and small volumes". — [CBA (January 2026)](https://consumerbankers.com/wp-content/uploads/2026/01/CBA-Agentic-Symposium-White-Paper-2026-01v2.pdf)

### Inferences
- The honest framing for a public post is that agent payments are real but tiny, mostly cents-sized API and micro-payments, with heavy test and wash noise. The infrastructure (x402 Foundation, AP2, Visa and Mastercard programs) is ahead of demand.
- That actually suits a learning project: the realistic use case is **small, frequent machine payments with a hard cap**, not an agent doing your shopping. Claims like "my agent can now buy things safely" would overstate it. "My agent can't spend more than X per day, and here is the program that enforces it" is accurate.
- Different trackers (CoinDesk/Artemis, Visa/Artemis, DefiLlama, TRM, Allium) use different windows and filters. Quote one source with its date rather than mixing numbers.

### Gaps
- I did not open the Artemis methodology directly.
- Chainalysis's reported x402 count (over 138M transactions) appeared only in a search excerpt and was not verified.
- Usage data specific to Solana (as opposed to Base) for agent payments was not isolated in this pass.

// Fixed settings. Devnet only: the RPC URL and the wallet chain are hard-coded on purpose.
import { devnet, type Address } from '@solana/kit';
import { AGENT_WALLET_PROGRAM_ADDRESS } from '../generated';

export const RPC_URL = devnet('https://api.devnet.solana.com');
export const WALLET_CHAIN = 'solana:devnet' as const;
export const NETWORK_LABEL = 'Solana devnet';

export const PROGRAM_ADDRESS: Address = AGENT_WALLET_PROGRAM_ADDRESS;

// From DESIGN.md "Constants". These two are `usize` in the program, so the IDL doesn't
// export them; MIN/MAX_WINDOW_SECONDS do come from the IDL (src/generated/constants).
export const MAX_SELLERS = 8;
export const MAX_PAYMENTS_PER_WINDOW = 16;

// Size of the Rules account: 8 (Anchor discriminator) + Rules::INIT_SPACE (608).
// 32 owner + 33 agent (Option<Pubkey>) + 1 paused + 8 + 8 + 8 (caps, window)
// + 4 + 8×32 sellers (Vec, max 8) + 16×16 payments + 1 bump + 1 vault_bump.
// The smoke test checks this against a real account created by the program.
export const RULES_ACCOUNT_SIZE = 616;

// Solana's base fee: 5,000 lamports per signature. Used only if the RPC can't price the message.
export const BASE_FEE_PER_SIGNATURE = 5_000n;

// Gentle polling of the vault data: public devnet RPC rate-limits. (The status check after a
// lost confirmation is the one exception: every 4 s, for a minute or two. See App.tsx.)
export const POLL_INTERVAL_MS = 20_000;

// The four local demo sellers (agent/sellers.ts). The feed asks their /listing for a name to
// show next to each seller's address; if they aren't running, it shows addresses only.
export const LOCAL_SELLER_URLS = ['http://127.0.0.1:4101', 'http://127.0.0.1:4102', 'http://127.0.0.1:4103', 'http://127.0.0.1:4104'] as const;

// The live feed asks devnet for new transactions every 8 s while the tab is visible: two
// small calls, plus one per new transaction.
export const FEED_POLL_MS = 8_000;

export const explorerTx = (signature: string) => `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
export const explorerAddress = (addr: string) => `https://explorer.solana.com/address/${addr}?cluster=devnet`;

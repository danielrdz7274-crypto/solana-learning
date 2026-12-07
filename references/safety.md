# Safety (L3): the rules that cost people real money

## Keys
- **The recovery phrase never goes anywhere:** not in code, not on GitHub, not in a chat with a person or an AI. Paper only.
- **Key files never go on GitHub.** Bots scan public repos around the clock and can empty a wallet within minutes. `.gitignore` blocks `wallet.json`, `*-keypair.json`, `*.key`, `.env`. Check `git status` before every commit.
- **AI agents never read key files.** No `cat wallet.json`, no printing keys "to debug".
- **Pre-commit check (second lock behind `.gitignore`).** `.githooks/check-secrets.mjs` blocks key-like file names and any real Solana private key (64-number list or base58 text) before a commit is made. After a fresh clone, turn it on with `git config core.hooksPath .githooks`. Scan the whole repo by hand with `node .githooks/check-secrets.mjs --all`. Never bypass it with `--no-verify`. It can't catch a seed phrase written as words.
- **A pushed key is gone for good.** Deleting it in a later commit doesn't remove it from history. Treat it as stolen: move any funds and make a new key.

## Public repo hygiene
- **Everything committed is public forever:** files, every past version, commit messages, author name, email and time.
- **Commit email = the GitHub noreply address** (`git config --local user.email`). GitHub settings → Emails: "Keep my email addresses private" and "Block command line pushes that expose my email" are both on (2026-12-07).

## Separation
- **Dev wallet ≠ investing wallet.** Real crypto lives in a wallet that never touches code.
- **Code wallets ≠ Phantom.** Scripts get their own throwaway key (`npm run new-wallet`), so a bug can't touch Phantom.
- **Separate browser profile** for dev (not signed in to sync).

## Scams to expect
- **Fake wallet downloads.** Type the official site yourself (phantom.com). Don't click search ads.
- **"Connect your wallet" links** from strangers or DMs. Don't.
- **Fake recruiters:** "download this app or file for your assessment" is malware.
- **Pay to earn:** paying for training, equipment or "task" jobs.
- **Signing what you don't understand.** If a site asks you to sign and you can't say what the transaction does, don't sign.

## Networks
- Devnet only, unless the owner says otherwise for a specific project. Phantom shows a testnet banner when it's on test networks: check it.

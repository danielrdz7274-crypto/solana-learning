# A·03 — First program · Status: ✅ DONE (2026-12-08: deployed to devnet and called from a web app with Phantom)

## Purpose
Write your own on-chain program (the "vending machine"), deploy it on devnet and call it from JavaScript.

## Inputs
| File | Layer | Why |
|---|---|---|
| `references/solana-basics.md` | L3 | What a program is |
| `references/safety.md` | L3 | Program keys are keys too |
| `references/devnet-sol.md` | L3 | Deploying costs devnet SOL |

## Process
1. **Browser first: Anchor's Solana Playground guide** ([anchor-lang.com/docs/quickstart/solpg](https://www.anchor-lang.com/docs/quickstart/solpg), runs at beta.solpg.io). It's browser only: create a Playground wallet, build, deploy to devnet, test, then close the program. Read the live page; don't work from memory.
   - _Checked 2026-12-07 with the Solana MCP server and the `solana-foundation/solana-com` source:_ solana.com's Quickstart (redesigned 2026-11-24) now covers tokens and assets, not programs. solana.com's program guide moved to `/docs/programs/build-first-program` and runs locally only (steps 2–3). Anchor's Playground page was last changed 2026-06-09, and both pages answered 200.
   - **Funding:** the guide says to run `solana airdrop 5`, but that's closed on devnet (`references/devnet-sol.md`). Fund the new Playground wallet from faucet.solana.com by hand, or send SOL from Phantom. The guide's last step ("Close program") gets the deploy SOL back.
   - **Key:** Playground's "Save keypair" downloads a key file. Keep it out of this repo.
   - **⛔ Blocked for devnet deploys (tried 2026-12-08).** Build worked and the upload finished (206 transactions, rate-limited), but the final deploy failed with `Detected sbpf_version required by the executable which are not enabled`. Cause: SIMD-0500 ("new deploys must be sBPFv3") **activated on devnet at slot 528,768,000 (2026-12-02 19:22 UTC)**, read from feature account `B8JJXCy5amZyWG9r7EnUYLwzXSXTxG7GZ1qZ1qggo83g`. solana.com's sBPFv3 page still said "Devnet Activation: To be determined" that day. Playground's build server runs `cargo-build-sbf` with no `--arch v3` flag on an old toolchain, so its programs can't deploy to devnet until Playground updates. Re-check before retrying. Details: `output/notes.md`.
2. Install the local tools with the installer on solana.com's Quickstart page, under "Follow along locally" (on Windows it runs in WSL). The installer also puts the Solana agent skills in globally, and they overlap with our pinned copy (D9): decide which one wins before installing. A local validator also ends the faucet problem.
   - _Checked 2026-12-08:_ WSL2 with Ubuntu 24.04 is already on this machine. Inside it, git, gcc and Node 18 were present; Rust, the Solana CLI and Anchor were not. `sudo` asks for a password, so the owner runs the installer in their own Ubuntu window.
   - _The installer, read before running (2026-12-08):_ apt packages, Rust, Solana CLI (Anza `stable`), **Anchor 1.1.2 (pinned) through AVM**, nvm + Node 24.10.0, Yarn, Surfpool 1.4.0, then `npx skills add solana-dev-skill -g`. That last step installs into WSL's home only, so it doesn't touch this Windows Claude Code setup or our pinned copy (D9).
   - **After the installer: `avm install 1.2.2 && avm use 1.2.2`** (latest stable, released 2026-10-28). Anchor 1.2.x builds sBPFv3 by default and pairs with Solana CLI 4.1.2 or later.
   - **✅ Done 2026-12-08.** The installer gave Rust 1.100.1, Solana CLI 3.1.10, Anchor 1.1.2, Node 24.10.0, Yarn 1.22.22 and Surfpool 1.9.0. Surfpool reported "Not installed" only because `~/.local/bin` wasn't on PATH yet. Then: Anchor 1.2.2 (prebuilt download, 7 s) and `avm self-update` to AVM 1.2.2 (3 m 50 s compile). AVM 1.2.2 adds `avm solana resolve|install`, which picks the Solana CLI from the project's `anchor-lang` version: it resolved **Solana 4.1.2 + platform-tools v1.57** for this project. AVM 1.1.2 doesn't do this, which left Solana at 3.1.10 and tools at v1.52, too old for v3. The first `anchor` 1.2.2 command downloads platform-tools v1.57 by itself (about 2 minutes, no output).
   - **The build must target sBPFv3, or devnet rejects the deploy (see step 1).** Use Anchor **1.2.0 or later**: `anchor build` defaults to `--arch v3` there (Anchor CLI docs). Don't use the program guide's tested pairing (Anchor 1.1.2 + Solana CLI 3.1.10) or its `--arch v0` workaround: v0 still runs in local tests but can't deploy to devnet anymore. Before deploying, check that the ELF header of the `.so` reads `Flags: 0x3` (`readelf -h target/deploy/<name>.so`; Chainstack's sBPFv3 migration guide).
3. Rebuild locally in `projects/02-first-program/`, following solana.com's "Build your first program": the `anchor init` counter template, tests with LiteSVM, deploy with `anchor program deploy --provider.cluster devnet`.
   - v3 programs need LiteSVM **0.13.1 or later** in tests (Anchor CLI docs). The guide warns that Anchor 1.2.x's template pins LiteSVM 0.10, which can't load v3: bump it instead of building for v0.
   - **✅ Done 2026-12-08.** Anchor 1.2.2's template already pins LiteSVM 0.15.0, so no bump was needed. Build → sBPFv3 (`Flags: 0x3`), `anchor test` passed, deployed in 20 s, IDL on-chain. Program ID `HVNL85dui272LRjV1mKmyaMMHFs8VhiJ4iRy7XKBd1fa`. Gotcha: run Anchor with nvm's Node 24 loaded, or the IDL upload fails. Full record: `output/notes.md`.
4. Call it from JavaScript in the same project. **Decide first:** a terminal script or a one-page web app (Connect Phantom, Create counter, +1, showing the count and Explorer links). The second is the visible version the owner asked about on 2026-12-08. Also decide **who owns the counter**: the template keeps one counter per program, the first wallet to call `initialize` owns it for good, and only that wallet can increment, up to 10. If Phantom should click +1, Phantom has to initialize. Another option, a good first edit to the program: seed the counter by user (`[b"counter", user]`), so every wallet gets its own. That needs a rebuild and an upgrade.
   - **✅ Done 2026-12-08.** Owner's decisions: the web app, and Phantom owns the counter, with no program change. Built in `projects/02-first-program/app/` with the solana-dev skill's client stack: Vite + React, `@solana/kit` 8.6 plugin clients, Phantom through `@solana/kit-plugin-wallet`, and the program client generated by Codama from a copy of the IDL (no rebuild). Phantom created the counter (`CaixoK…nihL`, owner `DbNw…XuNh`) and pressed +1 → count 1. Both transactions were v1. Gotchas: the generated client needs a `process.env.NODE_ENV` define for `vite dev`, and rent is 2,575 lamports per byte, not the 6,960 older guides use. Full record: `output/notes.md`.

## Outputs
- `projects/02-first-program/`: program, tests, README, web app (`app/`)
- `output/notes.md`: what was learned, program ID, Explorer link

## Verify
- [x] The program ID shows on Explorer (Devnet): checked over RPC on 2026-12-08 (`executable: true`, deploy tx finalized with no error)
- [x] Tests pass locally (`test_initialize ... ok`)
- [x] Project README explains it in plain English
- [x] No keypair files tracked by git (`git ls-files --others --exclude-standard` shows only source and config; `check-secrets --all` is clean)
- [x] Called from JavaScript (step 4): the web app with Phantom on 2026-12-08. Create counter + +1 both finalized with no error, and the counter reads count 1 with Phantom as owner, read back over RPC.

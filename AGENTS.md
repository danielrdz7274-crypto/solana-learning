# AGENTS.md — Layer 0: Where am I?

You are in **solana-learning**: a public workspace for learning to build on Solana, in public. It uses ICM (Interpretable Context Methodology): the folder structure *is* the architecture, files on disk are the state, numbered folders are the order, and each stage's `CONTEXT.md` is a contract that says exactly what to load.

## Who this is for
The owner is an experienced web developer (JavaScript, production apps, uses AI coding agents daily) who is **new to Solana**. Explain Solana concepts in plain English: analogy first, jargon second.

## The mission (one line)
Learn to build on Solana by **shipping small things and posting each one**, so the repo and the posts become a public trail of receipts.

## How to load context (ICM rules — follow strictly)
1. Read `CONTEXT.md` (Layer 1) to find the active stage. Don't browse the whole tree.
2. Open that stage's `CONTEXT.md` (Layer 2). Load **only** the files in its **Inputs** table.
3. `_config/` and `references/` are **Layer 3 = constraints and knowledge**. Internalize them; don't rewrite them unless that's the task.
4. Stage `output/` folders and `projects/` are **Layer 4 = working artifacts**. Use them as input to the next stage.
5. Write results only to the current stage's `output/` (code goes in `projects/NN-name/`). Never edit an earlier stage's output to fix a later problem: fix the source (see the edit-source rule).
6. When a stage step finishes: run its **Verify** checklist, update the status board in `CONTEXT.md`, and add one line to `logs/build-log.md`.
7. **Status lives in one place: the status board in `CONTEXT.md`.** A stage contract's title carries only its mark (`✅ DONE (date)`, `🟡 IN PROGRESS`, `⬜ NOT STARTED`); a project README says only Done or Building. What happened goes in the build log, one line of about 300 characters at most; the details go in the stage's `output/`. Never write a status paragraph anywhere else: copies drift (D12).

## Non-negotiable rules
- **Devnet only.** Mainnet (real money) only when the owner explicitly says so for a specific project.
- **Keys are untouchable.** Never read, print, copy or commit `wallet.json` or any key file. Never ask for a seed or recovery phrase. Full rules: `references/safety.md`.
- **This repo is public.** No employer or client information, no personal finances, no personal contact details. The owner's career planning lives in a separate private workspace: never copy anything from it here.
- **Truth over polish.** Logs, READMEs and post drafts say what actually happened, including what broke. No inflated numbers.
- **Verify before recommending.** Faucets, bounties, hackathons and library APIs change. Check the live page or the installed package first, and date what you record. For Solana docs and APIs, use the Solana MCP server (`solana-mcp-server`, from `.mcp.json`) when it's connected. If solana.com rate-limits page fetches, read the page's source in the `solana-foundation/solana-com` GitHub repo (`apps/docs/content/docs/en/…`).
- **Self-audit checkpoint** after every multi-step phase: on task? on scope? what's next? (the owner's standing preference)

## Edit-source rule (ICM §6.3)
If the owner corrects the same kind of thing twice, it's a source bug, not an output bug. Log it in `logs/edit-source.md` and fix the contract, config or reference file that caused it.

## Map
```
AGENTS.md            L0  you are here
CONTEXT.md           L1  status board + routing
README.md                public front door
_config/             L3  goals, constraints, voice
references/          L3  Solana basics, safety, devnet SOL, kit cheatsheet, opportunities + vetting, building in public, ICM method
pipelines/A-build/stages/0N_*/    L2 contract + L4 output: learning and building
pipelines/B-public/stages/0N_*/   L2 contract + L4 output: profiles and posts
projects/NN-name/    L4  code: one self-contained folder per project
logs/                build log, decisions, edit-source log
.kiro/steering/      L3 injection for Kiro (safety always on)
.githooks/           pre-commit key check (enable per clone: git config core.hooksPath .githooks)
.mcp.json            Solana MCP server for Claude Code (live Solana docs; no key, no wallet access)
.claude/skills/solana-dev/   official Solana skill, a pinned copy (MIT); see logs/decisions.md D9
```

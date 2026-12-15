# How this workspace works: ICM (L3)

ICM (Interpretable Context Methodology) treats the folder tree as the program. A person or an AI agent can find anything by following the numbers, and each step loads only what it needs.

## Layers
| Layer | Where | What it's for |
|---|---|---|
| L0 | `AGENTS.md` | Where am I? Rules and map. |
| L1 | `CONTEXT.md` | Where do I go? Status board and routing. |
| L2 | `pipelines/*/stages/0N_*/CONTEXT.md` | The stage contract: Purpose / Inputs / Process / Outputs / Verify. |
| L3 | `_config/`, `references/` | Constraints and knowledge. Internalize; don't rewrite as a side effect. |
| L4 | stage `output/`, `projects/` | Working artifacts. The next stage's input. |

## Rules
- The **Inputs** table in a stage contract is an allowlist. Load only those files.
- Write only to the current stage's `output/` (or the project folder it names).
- **Edit-source principle:** a correction that repeats is a bug in a source file. Log it in `logs/edit-source.md` and fix the source, not the output.
- Finish every step with its **Verify** checklist, a status-board update and one line in `logs/build-log.md`.
- **One home for status:** the L1 board. Stage titles carry only the mark (✅ / 🟡 / ⬜); the build log says what happened in one short line; details live in `output/`. A status paragraph copied into a contract, a plan or a README drifts within a day (D12).
- **A contract stays a contract.** Inputs, Process, Outputs and Verify describe the stage; they don't collect its history. When the work outgrows the Inputs table, update the table: it's the allowlist.

## Adding things
- **New project:** `projects/NN-name/` with its own `package.json` and `README.md`; add a row to the README's Projects table.
- **New stage:** next number in the pipeline, with a `CONTEXT.md` contract and an `output/` folder; add it to the status board and routing table.
- **New pipeline:** `pipelines/<Letter>-<name>/stages/`, plus a section on the status board.

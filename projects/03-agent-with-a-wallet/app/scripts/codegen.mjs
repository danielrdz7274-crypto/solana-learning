// Generates the typed TypeScript client for the agent_wallet program from its Anchor IDL.
//
// Input:  idl/agent_wallet.json, a copy of the program's IDL (target/ is git-ignored and
//         lives in the WSL build mirror). The IDL is the program's public "menu":
//         instructions, accounts, errors, events.
// Output: src/generated/ (committed, so the app runs without re-running codegen).
//
// Run: npm run codegen   (after the program changes: copy the new IDL in first)

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createFromRoot } from 'codama';
import { rootNodeFromAnchor } from '@codama/nodes-from-anchor';
import { renderVisitor } from '@codama/renderers-js';

const appDir = fileURLToPath(new URL('..', import.meta.url));
const idl = JSON.parse(readFileSync(new URL('../idl/agent_wallet.json', import.meta.url), 'utf8'));

const codama = createFromRoot(rootNodeFromAnchor(idl));

await codama.accept(
  renderVisitor(appDir, {
    generatedFolder: 'src/generated',
    kitImportStrategy: 'rootOnly', // import everything from @solana/kit (the one Kit package we install)
    syncPackageJson: false, // keep package.json's exact pins untouched
  }),
);

console.log('Generated src/generated/ from idl/agent_wallet.json');

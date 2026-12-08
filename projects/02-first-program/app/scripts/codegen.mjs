// Generates the typed TypeScript client for the counter program from its Anchor IDL.
//
// Input:  idl/counter.json, a copy of ../target/idl/counter.json (target/ is git-ignored).
//         The IDL is the program's public "menu": instructions, accounts, errors.
// Output: src/generated/ (committed, so the app runs without re-running codegen).
//
// Run: npm run codegen   (after the program changes: copy the new IDL in first)

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createFromRoot } from 'codama';
import { rootNodeFromAnchor } from '@codama/nodes-from-anchor';
import { renderVisitor } from '@codama/renderers-js';

const appDir = fileURLToPath(new URL('..', import.meta.url));
const idl = JSON.parse(readFileSync(new URL('../idl/counter.json', import.meta.url), 'utf8'));

const codama = createFromRoot(rootNodeFromAnchor(idl));

await codama.accept(
  renderVisitor(appDir, {
    generatedFolder: 'src/generated',
    kitImportStrategy: 'rootOnly', // import everything from @solana/kit (the one Kit package we install)
    syncPackageJson: false, // keep package.json's exact pins untouched
  }),
);

console.log('Generated src/generated/ from idl/counter.json');

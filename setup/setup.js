// One-time setup: copies the GitHub Pages workflow and the VS Code launch config into place.
// Run with:  npm run setup
import { mkdirSync, copyFileSync } from 'node:fs';

const copy = (from, dir, to) => { mkdirSync(dir, { recursive: true }); copyFileSync(from, `${dir}/${to}`); console.log(`  ${dir}/${to}`); };
console.log('Copied:');
copy('setup/deploy.yml', '.github/workflows', 'deploy.yml');
copy('setup/launch.json', '.vscode', 'launch.json');
console.log('Done. Commit .github/workflows/deploy.yml along with everything else.');

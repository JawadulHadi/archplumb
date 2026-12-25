// Compiles src/ into plugin/lib as readable ES modules: one file per source file,
// nothing bundled or minified, so reviewers can read exactly what runs.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';

const out = 'plugin/lib';
rmSync(out, { recursive: true, force: true });
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
execFileSync(process.execPath, [tsc, '-p', 'tsconfig.build.json'], { stdio: 'inherit' });

const loader = join(out, 'core', 'typescript-loader.js');
for (const name of readdirSync(out, { recursive: true })) {
  const file = join(out, String(name));
  if (!file.endsWith('.js') || file === loader) continue;
  let target = relative(dirname(file), loader).replace(/\\/g, '/');
  if (!target.startsWith('.')) target = `./${target}`;
  const code = readFileSync(file, 'utf8');
  writeFileSync(file, code.replace(/^import ts from 'typescript';$/m, `import ts from '${target}';`));
}
writeFileSync(join(out, 'package.json'), '{ "type": "module" }\n');

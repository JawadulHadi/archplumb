// Builds the GitHub Pages site into _site/ by running the built CLI on the sample
// project, so every picture published is real output. Run `npm run build` first.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';

const out = '_site';
const cli = resolve('dist/cli/bin.js');
const { version, repository } = JSON.parse(readFileSync('package.json', 'utf8'));
const repo = repository.url.replace(/^git\+|\.git$/g, '');

// The CLI writes only inside the repository it analyses, so work on a copy.
const shop = mkdtempSync(join(tmpdir(), 'archplumb-site-'));
cpSync('test/fixtures/shop', shop, { recursive: true, filter: (path) => !path.endsWith(`${sep}reports`) });
const archplumb = (...args) => execFileSync(process.execPath, [cli, ...args, '--root', shop], { stdio: 'inherit' });

archplumb('draw'); // documents the sample, so the report has something to check drift against
archplumb('draw', '--format', 'svg', '--out', 'site/diagrams');
archplumb('report', '--format', 'html', '--out', 'site');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(shop, 'site', 'diagrams'), join(out, 'diagrams'), { recursive: true });
cpSync(join(shop, 'site', 'report.html'), join(out, 'report.html'));
cpSync('docs/assets/banner.png', join(out, 'banner.png'));
rmSync(shop, { recursive: true, force: true });

const escape = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const svgs = readdirSync(join(out, 'diagrams'), { recursive: true })
  .map((name) => String(name).replace(/\\/g, '/'))
  .filter((name) => name.endsWith('.svg'))
  .sort();

const GROUPS = [
  ['Architecture and dependencies', (name) => !name.startsWith('er-') && !name.startsWith('flows/')],
  ['Database schemas', (name) => name.startsWith('er-')],
  ['Request flows', (name) => name.startsWith('flows/')],
];
const figure = (name) => {
  const src = escape(`diagrams/${name.split('/').map(encodeURIComponent).join('/')}`);
  const title = escape(name.replace(/\.svg$/, ''));
  return `<figure><a href="${src}"><img src="${src}" alt="${title}" loading="lazy"></a><figcaption>${title}</figcaption></figure>`;
};
const gallery = GROUPS.map(([heading, belongs]) => {
  const figures = svgs.filter(belongs).map(figure);
  return figures.length ? `<h2>${heading}</h2>\n<div class="grid">\n${figures.join('\n')}\n</div>` : '';
}).join('\n');

writeFileSync(
  join(out, 'index.html'),
  `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>archplumb: architecture diagrams and drift checks from your code</title>
<meta name="description" content="Draw backend architecture, database schema and request flows from the code, and catch drift.">
<style>
  body { font: 16px/1.6 system-ui, sans-serif; max-width: 68rem; margin: 0 auto; padding: 1.5rem; color: #1c2b2a; background: #fff; }
  img { max-width: 100%; height: auto; }
  pre { background: #eef4f2; padding: 1rem; overflow-x: auto; border-radius: 8px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(20rem, 1fr)); gap: 1rem; }
  figure { margin: 0; border: 1px solid #cfdcd8; border-radius: 8px; padding: .75rem; }
  figure img { width: 100%; height: 14rem; object-fit: contain; }
  figcaption { text-align: center; font-family: ui-monospace, monospace; font-size: .85rem; }
</style>
<img src="banner.png" alt="archplumb">
<p>Draw your backend's architecture, database schema and request flows from the code, and fail the build
when the code drifts from what you documented.</p>
<p><a href="${repo}">Source</a> · <a href="https://www.npmjs.com/package/archplumb">npm</a> ·
<a href="${repo}/blob/main/plugin/README.md">Claude Code plugin</a> ·
<a href="${repo}/blob/main/plugin/PRIVACY.md">Privacy</a></p>
<h2>Install</h2>
<pre><code>npm install --global archplumb@${version} --ignore-scripts
archplumb draw</code></pre>
<p>Everything below is what version ${version} produced from the
<a href="${repo}/tree/main/test/fixtures/shop">sample shop project</a>. Open a diagram for full size, or read the
<a href="report.html">HTML report</a>.</p>
${gallery}
</html>
`,
);
console.log(`Wrote ${out}/index.html with ${svgs.length} diagrams.`);

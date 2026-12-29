# Contributing

## Setup

Node.js 22.12 or later for development (the shipped CLI runs on 20).

```bash
npm ci
npm run check   # typecheck, lint, coverage, build, drift gate
```

## Rules

1. Branch from `dev`; `main` takes pull requests only.
2. Imports point down: `cli` > `integrations` > `extractors` | `analyzers` | `diagrammers` |
   `reporters` > `core`. Feature modules do not import each other, except that reporters may use the
   renderer. ESLint and a test enforce this.
3. Cross-module imports go through the module's `index.ts`.
4. The plugin ships in `plugin/` and holds only Markdown, JSON and images, which the plugin directory
   requires. The CLI is compiled into `dist/` (not committed) and ships as the `archplumb` npm package.
   The plugin does not call it, so users have nothing to install.
5. If the architecture changes, run `npm run build && npm run map` and commit the result.
6. A change to output must update the golden files (`npx vitest run -u`); review that diff.
7. Update `CHANGELOG.md`.
8. Treat anything read from an analysed repository as untrusted.
9. Add only original code and content, or content whose licence and author are recorded here.

Each `plugin/skills/*/SKILL.md` shares its common behaviour through `plugin/shared/ground-rules.md`.

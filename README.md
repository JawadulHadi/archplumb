# archplumb

Draw your backend's architecture, database schema and request flows from the code, and fail the build
when the code drifts from what you documented. A Claude Code plugin with a deterministic command-line
tool inside.

![archplumb](docs/assets/banner.png)

## The plugin

Everything that gets installed is in [plugin/](plugin/). See [plugin/README.md](plugin/README.md) for
setup, commands, example prompts and troubleshooting, and [plugin/PRIVACY.md](plugin/PRIVACY.md).

```json
/plugin marketplace add JawadulHadi/archplumb
/plugin install archplumb@archplumb
```

Setup needs Node.js 20 or later and one pinned package, installed once:

```bash
npm install --prefix ~/.archplumb/deps typescript@5.9.3 --ignore-scripts
```

## Gallery

Rendered from the sample project in `test/fixtures/shop`.

| Architecture | ER diagram |
|---|---|
| ![Architecture](docs/assets/screenshots/architecture.png) | ![ER diagram](docs/assets/screenshots/er.png) |

| Request flow | NestJS modules |
|---|---|
| ![Request flow](docs/assets/screenshots/request-flow.png) | ![NestJS modules](docs/assets/screenshots/nest-modules.png) |

## CLI

`archplumb <command> [options]`

| Command | Purpose |
| --- | --- |
| `extract` | Write `model.json` (default `reports/model.json`) |
| `drift` | Compare code with the documented architecture |
| `draw` | Generate diagrams; with no filters, also refreshes the documented model |
| `map` | `draw --type arch` |
| `compare` | Changes between an earlier checkout (`--base <dir>`) and this one |
| `report` | Write all report formats |
| `all` | Extract, drift and report. `--update` refreshes the documentation instead of gating |

| Option | Meaning |
| --- | --- |
| `--root <dir>` | Repository to analyse |
| `--config <file>` | Config file |
| `--out <path>` | Output file or directory, inside the repository |
| `--base <dir>` | Earlier checkout to compare with |
| `--type arch,deps,er,flow` | Diagram types |
| `--backend mermaid,d2,dot` | Diagram language (flows are Mermaid only) |
| `--format` | `draw`: `mermaid,d2,dot,svg`. `report`: `md,html,json,sarif` |
| `--threshold <n>` | Unaccepted drift items allowed |
| `--baseline <file>` | Accepted-drift file |
| `--accept` | Record current drift as accepted |

| Exit code | Meaning |
| --- | --- |
| 0 | Success |
| 1 | Drift over threshold, or nothing documented |
| 2 | Usage error |
| 3 | Configuration error |
| 4 | Extraction error |

SVG is drawn by archplumb itself; no other renderer is needed. Library use: import from
`plugin/lib/index.js` (`loadConfig`, `runPipeline`, `extract`, `draw`, `report`).

## Config

Optional `archplumb.config.json` at the project root, validated against
[the schema](src/core/config.schema.json).

```json
{
  "sourceRoots": ["apps/api/src"],
  "ignore": ["**/*.generated.ts"],
  "sql": ["db/migrations/*.sql"],
  "moduleDepth": 1,
  "outDir": "docs/architecture",
  "reportDir": "reports",
  "drift": { "threshold": 0, "baseline": "archplumb.baseline.json" }
}
```

Tests, declaration files and folders named `test`, `tests`, `fixtures` or `examples` are ignored by
default, as are `node_modules`, `dist`, `build`, `coverage` and `vendor`.

## Architecture diagram

`architecture.mmd` arranges the source folders in layers by what depends on what: **entry points**
(they serve endpoints, or nothing depends on them), **application**, and **foundation** (depended on,
depending on nothing). It adds API clients, the relational and document databases, external HTTP
services, queues and event buses found in the code. Dependency cycles are drawn in red. Files
directly in the source root (bootstrap code) are left out so they do not connect to everything.
Stores are labelled by kind, not product, because the code does not reliably say which one is used.

## Drift workflow

1. `draw`, then commit `docs/architecture/`.
2. Run `drift` in CI. It reports `added`, `removed`, `renamed`, `moved`, `signature-changed`,
   `dep-added`, `dep-removed`, `table-changed` and `stale` diagrams.
3. Intended change: run `draw` and commit the new documentation with the code.
4. Drift you want to tolerate for now: `drift --accept`, and commit `archplumb.baseline.json`.

## Development

`npm ci`, then `npm run check`. See [CONTRIBUTING.md](CONTRIBUTING.md), the
[architecture diagram](docs/architecture/architecture.md) and [SECURITY.md](SECURITY.md).

MIT, see [LICENSE](LICENSE).

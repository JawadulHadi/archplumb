# archplumb

Plumb lines for your backend: archplumb reads a TypeScript or SQL codebase, draws its architecture, database schema, module dependencies and request flows, and tells you when the code has drifted from what you documented.

- **Static and repeatable.** The same code produces the same files. No project code is executed and no database is contacted.
- **Self-contained diagrams.** Its own SVG renderer, plus Mermaid, D2 and DOT text.
- **No size limits.** Every module, table and call in scope is drawn.
- **A drift gate.** Commit the generated model, then fail a build when the code no longer matches it.

## What it reads

| Area | Supported |
| --- | --- |
| Services | NestJS, Express, TypeScript imports |
| Data | TypeORM, Prisma, Mongoose, SQL (PostgreSQL, MySQL, SQLite, Oracle, SQL Server) |

## Setup

From its marketplace, in Claude Code:

```
/plugin install archplumb --marketplace JawadulHadi/archplumb
```

The plugin holds instructions only. The analysis runs in the `archplumb` command-line tool, which you install yourself:

1. Install Node.js 20 or later.
2. Install version 1.0.0 of the [`archplumb` package](https://www.npmjs.com/package/archplumb) globally, following [npm's instructions](https://docs.npmjs.com/downloading-and-installing-packages-globally). The TypeScript compiler comes with it.
3. Check that `archplumb --version` prints `1.0.0`.

## Try these

- "Draw the architecture of this backend and point out any dependency cycles."
- "Make an ER diagram of our database and check the entities against the migrations."
- "Trace what happens on POST /orders as a sequence diagram."
- "What changed in the architecture on this branch compared with main?"

## Commands

| Command | Does |
| --- | --- |
| `/archplumb:draw` | Writes diagrams into `docs/architecture` |
| `/archplumb:extract` | Writes the model to `reports/model.json` |
| `/archplumb:drift` | Compares the code with the documented model |
| `/archplumb:report` | Writes Markdown, HTML, JSON and SARIF reports |
| `/archplumb:all` | Extract, drift and report |

## Configuration

Optional `archplumb.config.json` in the repository root:

```json
{ "sourceRoots": ["src"], "sql": ["db/**/*.sql"], "moduleDepth": 1, "drift": { "threshold": 0 } }
```

## What it runs and touches

It runs the installed `archplumb` command, and `git` and `tar` when comparing branches. The CLI makes no network requests and writes only inside the repository you analyse. See [PRIVACY.md](PRIVACY.md).

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `archplumb` is not found | Install the CLI as described under Setup |
| `Nothing is documented yet` | Run `/archplumb:draw` and commit `docs/architecture` |
| A module or table is missing | Check `sourceRoots`, `sql` and `ignore`; test, fixture and example folders are skipped by default |
| Entries listed as `unverified` | The code resolves them at run time; confirm them in the source |
| A very large diagram is hard to read | Open the `.svg` in a browser and zoom, or ask for a view of specific tables or modules |

## Limits

Analysis is static: dependencies built at run time may be missed. Sequelize, Drizzle, Knex and Python ORMs are not extracted. A SQL schema is rebuilt by replaying files in order, so unusual migration naming can change the result.

## Support

Open an issue at <https://github.com/JawadulHadi/archplumb/issues>. MIT licensed.

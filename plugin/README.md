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

You need Node.js 20 or later. The only runtime dependency is the TypeScript compiler, installed once, pinned, outside your projects:

```bash
npm install --prefix ~/.archplumb/deps typescript@5.9.3 --ignore-scripts
```

To use another folder, set `ARCHPLUMB_HOME` and install into `$ARCHPLUMB_HOME/deps`. If it is missing, the CLI prints the exact command, and Claude asks before running it.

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

It runs `node` on the readable JavaScript in `lib/`. It starts no other processes and makes no network requests. It writes only inside the repository you analyse. See [PRIVACY.md](PRIVACY.md).

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `TypeScript 5.9.3 is required` | Run the install command the message prints |
| `Nothing is documented yet` | Run `/archplumb:draw` and commit `docs/architecture` |
| A module or table is missing | Check `sourceRoots`, `sql` and `ignore`; test, fixture and example folders are skipped by default |
| Entries listed as `unverified` | The code resolves them at run time; confirm them in the source |
| A very large diagram is hard to read | Open the `.svg` in a browser and zoom, or ask for a view of specific tables or modules |

## Limits

Analysis is static: dependencies built at run time may be missed. Sequelize, Drizzle, Knex and Python ORMs are not extracted. A SQL schema is rebuilt by replaying files in order, so unusual migration naming can change the result.

## Support

Open an issue at <https://github.com/JawadulHadi/archplumb/issues>. MIT licensed.

# archplumb

Plumb lines for your backend: archplumb has Claude read your code, draw its architecture, database schema, module dependencies and request flows as Mermaid diagrams, and check whether your documentation still matches.

The plugin holds instructions only. There is nothing to install besides the plugin, and no code of its own runs.

## Setup

From its marketplace, in Claude Code:

```
/plugin install archplumb --marketplace JawadulHadi/archplumb
```

## Skills

| Skill | Does |
| --- | --- |
| `architecture-map` | Layered architecture and module dependencies, including cycles |
| `db-diagram` | ER diagrams from TypeORM, Prisma, Mongoose or SQL, checked against migrations |
| `request-flow` | A sequence diagram for one endpoint, with missing guards noted |
| `change-compare` | What changed in the architecture since a branch or commit |
| `drift-check` | Where the documented architecture no longer matches the code |

## Try these

- "Draw the architecture of this backend and point out any dependency cycles."
- "Make an ER diagram of our database and check the entities against the migrations."
- "Trace what happens on POST /orders as a sequence diagram."
- "What changed in the architecture on this branch compared with main?"
- "Is our architecture documentation still accurate?"

## What it touches

Claude reads the project's files and writes diagrams under `docs/architecture`, or where you ask. To compare branches it uses read-only `git` commands. See [PRIVACY.md](PRIVACY.md).

## Limits

The diagrams come from Claude reading the source, not from a parser. Two runs can differ, and very large repositories may not be read in full, so confirm findings in the code. Runtime wiring and dynamic imports are reported as unconfirmed.

## Support

Open an issue at <https://github.com/JawadulHadi/archplumb/issues>. MIT licensed.

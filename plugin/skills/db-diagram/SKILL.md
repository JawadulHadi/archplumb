---
name: db-diagram
description: This skill should be used when the user asks to "draw the database", "diagram the schema", "make an ER diagram", "show table or collection relationships" or "check the entities against the migrations" from TypeORM, Prisma, Mongoose or SQL sources.
argument-hint: "[folder or table names]"
---

# Database diagram from code

Read `${CLAUDE_PLUGIN_ROOT}/shared/ground-rules.md` first.

## 1. Draw
```bash
node "${CLAUDE_PLUGIN_ROOT}/lib/cli/bin.js" draw --type er --format svg --out reports/diagrams
```
Under `reports/diagrams` there is one diagram per source that exists: `er-typeorm`, `er-prisma`, `er-mongoose` and `er-sql`, each as `.svg` and `.mmd`. SQL covers PostgreSQL, MySQL, SQLite, Oracle and SQL Server, replaying `CREATE`, `ALTER`, `RENAME` and `DROP` in file order. Set the `sql` globs in `archplumb.config.json` if schema files are elsewhere or are picked up from the wrong folder.

## 2. Validate
```bash
node "${CLAUDE_PLUGIN_ROOT}/lib/cli/bin.js" extract
```
In `reports/model.json`:
- compare the table count with the source files, and explain every difference;
- read each `unverified` entry in the source;
- spot-check primary keys, foreign keys and `onDelete` rules on the busiest tables;
- when entities and SQL or migrations describe the same tables, list each mismatch in column, type, nullability or relation.

Say if migration order cannot be determined. A Mongoose `ref` is a reference, not an enforced foreign key.

## 3. Focused views
If the user asked about particular tables, keep the full diagram and add a Mermaid `erDiagram` in the reply limited to those tables and their direct neighbours.

## Not covered
Other ORMs and migration tools that express the schema in code (for example Sequelize, Drizzle, Knex or Python ORMs) are not extracted. Say so instead of guessing.

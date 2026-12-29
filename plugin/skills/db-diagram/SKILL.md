---
name: db-diagram
description: This skill should be used when the user asks to "draw the database", "diagram the schema", "make an ER diagram", "show table or collection relationships" or "check the entities against the migrations" from TypeORM, Prisma, Mongoose or SQL sources.
argument-hint: "[folder or table names]"
---

# Database diagram from code

Read `${CLAUDE_PLUGIN_ROOT}/shared/ground-rules.md` first.

## 1. Find the schema
Search for TypeORM entities, `schema.prisma`, Mongoose schemas and SQL files. For SQL, apply `CREATE`, `ALTER`, `RENAME` and `DROP` statements in migration order, and say if the order cannot be determined.

## 2. Draw
Write `docs/architecture/database.md` with one Mermaid `erDiagram` per source, showing columns, primary and foreign keys and relationships. A Mongoose `ref` is a reference, not an enforced foreign key.

## 3. Validate
- Compare the table count in each diagram with the source files, and explain every difference.
- Spot-check primary keys, foreign keys and `onDelete` rules on the busiest tables.
- When entities and SQL or migrations describe the same tables, list each mismatch in column, type, nullability or relation.

## 4. Focused views
If the user asked about particular tables, keep the full diagram and add one in the reply limited to those tables and their direct neighbours.

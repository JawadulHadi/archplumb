# extractors

Turns source files into the IR. `languages/` handles TypeScript, NestJS and Express; `db/` handles TypeORM, Prisma, Mongoose and SQL.

## Interface

`index.ts`: `extract(config, registry?)` and `defaultRegistry()`. Add a backend by implementing `Extractor` and registering it.

## Depends on

`core`.

## Notes

Static analysis only: project code is never run and values (defaults, literals, constants) are never recorded. Anything that cannot be confirmed goes to `model.unverified`.

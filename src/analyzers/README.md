# analyzers

`graph/` finds cycles, fan-in, unguarded endpoints and ORM/SQL mismatches. `drift/` compares the documented model with the current one.

## Interface

`graph/index.ts`: `analyze`, `findCycles`. `drift/index.ts`: `diffModels`, `detectDrift`.

## Depends on

`core`.

## Notes

Delta IDs include a hash of the change, so accepting one change does not hide a later change to the same table or endpoint.

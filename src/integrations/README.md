# integrations

Adapters to the surrounding environment: the committed documentation, the accepted-drift file, Git metadata and CI annotations.

## Interface

`index.ts`: `readDocumented`, `staleDiagrams`, `updateDocs`, `readBaseline`, `writeBaseline`, `headCommit`, `annotations`.

## Depends on

`core`, and `diagrammers` for the generated-file header.

## Notes

Only files carrying the archplumb header are ever deleted.

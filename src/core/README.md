# core

Shared foundation: the intermediate representation (IR), config loading and validation, typed errors, safe file access and the extractor registry.

## Interface

`index.ts`: `loadConfig`, `Registry`, `Extractor`, `ArchModel` and related types, `ArchplumbError` subclasses with `EXIT`, `snapshot`, `modelHash`, `resolveInside`.

## Depends on

Nothing inside this repository.

## Notes

IR types live here, not in `extractors`, so analyzers, diagrammers and reporters never import each other. Config and file paths are treated as untrusted: they come from the analysed repository.

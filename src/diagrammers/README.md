# diagrammers

Turns the IR into Mermaid, D2 or DOT text and a laid-out picture that `svg/` draws natively.

## Interface

`index.ts`: `draw(model, { types, backend, cycles })`, `driftDiagram`, `toSvg(picture, title)`.

## Depends on

`core`.

## Notes

Names from the analysed repository are escaped in `text.ts`. Flow diagrams are Mermaid only.

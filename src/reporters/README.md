# reporters

Builds Markdown, HTML, JSON and SARIF reports.

## Interface

`index.ts`: `report(format, input)`, `REPORT_FORMATS`.

## Depends on

`core`.

## Notes

HTML is self-contained under a restrictive Content-Security-Policy; SVG is embedded as an image so it cannot run script.

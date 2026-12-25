# Security Policy

## Reporting a vulnerability

Open a private GitHub security advisory on this repository, not a public issue.

## Supported versions

The latest `main`.

## Trust model

The repository being analysed is untrusted input.

- Its code is parsed, never executed. Config is JSON only, for the same reason.
- Output paths from config or flags must stay inside the repository, including through symlinks.
- Only TypeScript/JavaScript, `.prisma`, `.sql`, `tsconfig.json` and archplumb's own files are read.
  `.env` and credential files are not opened.
- Literal values, column defaults and constant values are not recorded in the model.
- Names are escaped before they reach diagrams, HTML, Markdown or CI annotations.
- The CLI starts no other processes. The one dependency, TypeScript 5.9.3, is installed by the user
  with install scripts disabled.

## Privacy

The CLI makes no network requests and collects no telemetry. Diagrams and reports describe your
system's internal structure, so treat them as you would the source. See
[plugin/PRIVACY.md](plugin/PRIVACY.md).

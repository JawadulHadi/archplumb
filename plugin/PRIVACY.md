# Privacy

archplumb collects no data. It has no telemetry, analytics, accounts or remote service, and neither the plugin nor the `archplumb` CLI makes network requests.

- **Read:** source, Prisma and SQL files in the repository you point it at, `tsconfig.json`, `archplumb.config.json`, and `.git/HEAD` to label reports with a commit ID.
- **Written:** diagrams and `model.json` in `docs/architecture`, reports in `reports/`, and `archplumb.baseline.json` when you accept drift, all inside that repository.
- **Downloaded:** nothing by the plugin itself. You install the CLI from npm yourself, which contacts your npm registry.

What Claude reads while using the plugin's skills and commands is handled under your agreement with Anthropic.

Questions: <https://github.com/JawadulHadi/archplumb/issues>

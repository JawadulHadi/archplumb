# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.0.2] - 2026-12-29

### Changed
- The Claude Code plugin no longer uses the CLI. Its skills read the code directly, so nothing needs installing.

### Removed
- The plugin's slash commands, which ran the CLI. A `drift-check` skill covers the drift check.

### Fixed
- Dependency diagrams for a root module labelled each file with a single letter instead of its name.

## [1.0.1] - 2026-12-26

### Changed
- Releases are published to npm from GitHub Actions through trusted publishing. No change in behaviour.

## [1.0.0] - 2026-12-26

First release of archplumb. The CLI ships as the `archplumb` npm package; the Claude Code plugin holds
instructions only.

### Added
- CLI and library: `extract`, `drift`, `draw`, `map`, `compare`, `report`, `all`.
- Extractors for TypeScript/JavaScript, NestJS, Express, TypeORM, Prisma, Mongoose and SQL
  (PostgreSQL, MySQL, SQLite, Oracle, SQL Server).
- Layered architecture, module, ER/collection and sequence diagrams with no size limits, drawn as
  self-contained SVG, plus Mermaid, D2 and DOT text.
- Drift detection with a threshold, an accepted-drift baseline and stale-diagram checks.
- Markdown, HTML, JSON and SARIF reports.
- Claude Code plugin with skills and slash commands.

---
description: Run extract, drift and report in one step
argument-hint: "[--update] [--threshold n]"
disable-model-invocation: true
---

Read `${CLAUDE_PLUGIN_ROOT}/shared/ground-rules.md` first. Run this from the project root, adding only the archplumb options the user gave in "$ARGUMENTS":

```bash
node "${CLAUDE_PLUGIN_ROOT}/lib/cli/bin.js" all
```

Exit code 1 means drift or nothing documented yet. Use `--update` only when the user wants the documented architecture refreshed. Summarise `reports/report.md`.

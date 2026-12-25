---
description: Write Markdown, HTML, JSON and SARIF architecture reports
argument-hint: "[--format md,html,json,sarif] [--out dir]"
disable-model-invocation: true
---

Read `${CLAUDE_PLUGIN_ROOT}/shared/ground-rules.md` first. Run this from the project root, adding only the archplumb options the user gave in "$ARGUMENTS":

```bash
node "${CLAUDE_PLUGIN_ROOT}/lib/cli/bin.js" report
```

Read `report.md` and summarise drift, cycles, unguarded endpoints and schema mismatches. These come from static analysis, so confirm a finding in the source before calling it a defect.

---
description: Check the code against the documented architecture
argument-hint: "[--threshold n] [--accept]"
disable-model-invocation: true
---

Read `${CLAUDE_PLUGIN_ROOT}/shared/ground-rules.md` first. Run this from the project root, adding only the archplumb options the user gave in "$ARGUMENTS":

```bash
node "${CLAUDE_PLUGIN_ROOT}/lib/cli/bin.js" drift
```

Exit code 1 means drift or nothing documented yet; it is a result, not a failure of the tool. Summarise the changes by risk. Pass `--accept` only when the user asked to accept the drift, because it silences those items.

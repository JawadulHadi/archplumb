---
description: Extract the architecture model (modules, endpoints, tables) to model.json
argument-hint: "[--out path]"
disable-model-invocation: true
---

Read `${CLAUDE_PLUGIN_ROOT}/shared/ground-rules.md` first. Run this from the project root, adding only the archplumb options the user gave in "$ARGUMENTS":

```bash
archplumb extract
```

Report the output path, the counts of modules, endpoints and tables in it, and every "unverified" line.

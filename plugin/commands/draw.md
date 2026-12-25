---
description: Generate architecture, ER, dependency and request-flow diagrams from the code
argument-hint: "[--type arch,deps,er,flow] [--backend mermaid|d2|dot] [--format svg]"
disable-model-invocation: true
---

Read `${CLAUDE_PLUGIN_ROOT}/shared/ground-rules.md` first. Run this from the project root, adding only the archplumb options the user gave in "$ARGUMENTS":

```bash
node "${CLAUDE_PLUGIN_ROOT}/lib/cli/bin.js" draw
```

With no options this writes `docs/architecture` and removes diagrams archplumb generated earlier that no longer apply. `--format svg` needs no other tool. List the files written.

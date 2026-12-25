---
name: architecture-map
description: This skill should be used when the user asks to "draw the architecture", "map the system", "show the components and how they connect", "map the modules", "show module dependencies" or "find circular dependencies".
argument-hint: "[app or folder]"
---

# Architecture diagram from code

Read `${CLAUDE_PLUGIN_ROOT}/shared/ground-rules.md` first.

## 1. Set scope
Use the argument if given. In a repository with several apps, ask which one and pass it as `--root`.

## 2. Draw
```bash
node "${CLAUDE_PLUGIN_ROOT}/lib/cli/bin.js" draw --type arch,deps --format svg --out reports/diagrams
```
Under `reports/diagrams`, `architecture.svg` is the layered view: entry points, application, foundation, data stores, and external or asynchronous systems. `deps/` holds one dependency diagram per module, and NestJS projects also get `nest-modules.svg`. Each has a `.mmd` next to it that renders on GitHub.

If modules come out too coarse or too fine, set `sourceRoots` or `moduleDepth` in `archplumb.config.json`, with the user's agreement, and draw again.

## 3. Check it against the source
Open the modules that carry the most arrows. Confirm each dependency cycle in the code before calling it one (`forwardRef`, `@Global` and dynamic modules can mislead), and name stores or vendors from client libraries and configuration key names.

## 4. Report
Name the most depended-on modules and each confirmed cycle with its files. Suggest one concrete fix per cycle without changing code.

---
name: change-compare
description: This skill should be used when the user asks to "compare architecture between branches", "show what changed in the architecture", "diagram the impact of these changes" or "review this branch for architecture changes".
argument-hint: "[base ref]"
---

# Architecture changes since a base ref

Read `${CLAUDE_PLUGIN_ROOT}/shared/ground-rules.md` first.

## 1. Pick the base
Use the argument, otherwise the default branch. Compare from the merge base (`git merge-base <base> HEAD`) so unrelated work on the base is excluded. The working tree is the new side, so say if it has uncommitted changes.

## 2. Read both sides without switching branches
`git diff --name-status <merge-base-sha>` lists what changed, and `git ls-files --others --exclude-standard` adds new files not yet tracked. Read the old version of a file with `git show <merge-base-sha>:<path>`. Never check out, stash, reset, merge or fetch. If the ref is missing locally, tell the user.

## 3. Compare
Note added, removed and renamed modules, endpoints, tables and dependencies. Draw one Mermaid diagram of the affected part, marking what was added and what was removed.

## 4. Report
Give both commit IDs, then the risky changes first: removed or newly unguarded endpoints, new external calls, new dependency cycles, and schema changes without a migration. Confirm each in the source. If nothing changed structurally, say so.

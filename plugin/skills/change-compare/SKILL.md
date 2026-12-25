---
name: change-compare
description: This skill should be used when the user asks to "compare architecture between branches", "show what changed in the architecture", "diagram the impact of these changes" or "review this branch for architecture changes".
argument-hint: "[base ref]"
---

# Architecture changes since a base ref

Read `${CLAUDE_PLUGIN_ROOT}/shared/ground-rules.md` first.

## 1. Pick the base
Use the argument, otherwise the default branch. Compare from the merge base (`git merge-base <base> HEAD`) so unrelated work on the base is excluded. The working tree is the new side, so say if it has uncommitted changes.

## 2. Export the base without switching branches
Create a new empty temporary directory outside the project, then:

```bash
git archive --format=tar --output="<tmp>/base.tar" <merge-base-sha>
mkdir "<tmp>/base"
tar -xf "<tmp>/base.tar" -C "<tmp>/base"
```
Never check out, stash, reset, merge or fetch. If the ref is missing locally, tell the user.

## 3. Compare
```bash
node "${CLAUDE_PLUGIN_ROOT}/lib/cli/bin.js" compare --base "<tmp>/base"
```
It lists the changes and, when there are any, writes `reports/changes.svg`. Remove the temporary directory you created.

## 4. Report
Give both commit IDs, then the risky changes first: removed or newly unguarded endpoints, new external calls, new dependency cycles, and schema changes without a migration. Confirm each in the source. If nothing changed structurally, say so.

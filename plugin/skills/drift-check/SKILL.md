---
name: drift-check
description: This skill should be used when the user asks to "check for architecture drift", "is the architecture documentation still accurate", "compare the code with the docs" or "update the outdated diagrams".
argument-hint: "[documentation file or folder]"
---

# Check the code against the documented architecture

Read `${CLAUDE_PLUGIN_ROOT}/shared/ground-rules.md` first.

## 1. Find what is documented
Use the argument, otherwise `docs/architecture`. If nothing is documented, say so and offer to draw it.

## 2. Check each claim
For every module, dependency, endpoint, table and relationship in the documentation, find it in the code. Then search the code for ones the documentation does not mention.

## 3. Report
List each difference as added, removed or changed, with the file that shows it, riskiest first. Say which parts you checked. Change the documentation only when the user asks.

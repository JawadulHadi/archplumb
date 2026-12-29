---
name: architecture-map
description: This skill should be used when the user asks to "draw the architecture", "map the system", "show the components and how they connect", "map the modules", "show module dependencies" or "find circular dependencies".
argument-hint: "[app or folder]"
---

# Architecture diagram from code

Read `${CLAUDE_PLUGIN_ROOT}/shared/ground-rules.md` first.

## 1. Set scope
Use the argument if given. In a repository with several apps, ask which one.

## 2. Find the parts
List the source files, then treat each top-level folder under the source root as a module unless the project defines its own, such as NestJS modules. For each module, search its imports to find which other modules it uses. Find the entry points (routes, controllers, consumers, scheduled jobs), and name data stores and external systems from client libraries and configuration key names.

## 3. Draw
Write `docs/architecture/architecture.md` with a Mermaid `flowchart` in layers: entry points, application, foundation, data stores, and external or asynchronous systems. Add one diagram of dependencies between modules. Put a table under them listing each module, its folder and the modules it uses.

## 4. Check it against the source
Open the modules that carry the most arrows. Confirm each dependency cycle in the code before calling it one (`forwardRef`, `@Global` and dynamic modules can mislead).

## 5. Report
Name the most depended-on modules and each confirmed cycle with its files. Suggest one concrete fix per cycle without changing code.

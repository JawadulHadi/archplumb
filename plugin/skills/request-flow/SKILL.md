---
name: request-flow
description: This skill should be used when the user asks to "draw the request flow", "make a sequence diagram for this endpoint", "trace what happens on POST /orders", "show how this API call works" or "find unguarded endpoints" in NestJS or Express code.
argument-hint: "[HTTP method and path, or handler name]"
---

# Request flow for an endpoint

Read `${CLAUDE_PLUGIN_ROOT}/shared/ground-rules.md` first.

## 1. Draw
```bash
node "${CLAUDE_PLUGIN_ROOT}/lib/cli/bin.js" draw --type flow --format svg --out reports/diagrams
```
There is one diagram per endpoint under `reports/diagrams/flows/`, named after the method and path. Use the argument to pick one. If none is given or several match, list the candidates and ask.

## 2. Verify the trace
Follow the handler in the source. Check global, controller and route level in order: middleware, guards, interceptors, pipes and validation, handler, services and repositories, external calls, then interceptors and exception filters. Follow injected dependencies to their real implementation, including custom provider tokens. Note transactions, retries, queued jobs and emitted events. Add what the diagram misses to your reply, marked as read from source.

## 3. Report
Show the success path and the most important failure branch. Note any missing authorisation check, unguarded external call or non-idempotent retry, with file and line. For other frameworks, trace by reading the source and say that the CLI did not produce it.

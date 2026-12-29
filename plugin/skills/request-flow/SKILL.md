---
name: request-flow
description: This skill should be used when the user asks to "draw the request flow", "make a sequence diagram for this endpoint", "trace what happens on POST /orders", "show how this API call works" or "find unguarded endpoints".
argument-hint: "[HTTP method and path, or handler name]"
---

# Request flow for an endpoint

Read `${CLAUDE_PLUGIN_ROOT}/shared/ground-rules.md` first.

## 1. Pick the endpoint
Search for route declarations. Use the argument to pick one. If none is given or several match, list the candidates and ask.

## 2. Trace
Follow the handler in the source. Check global, controller and route level in order: middleware, guards, interceptors, pipes and validation, handler, services and repositories, external calls, then interceptors and exception filters. Follow injected dependencies to their real implementation, including custom provider tokens. Note transactions, retries, queued jobs and emitted events.

## 3. Draw
Write a Mermaid `sequenceDiagram` to `docs/architecture/flows/`, named after the method and path.

## 4. Report
Show the success path and the most important failure branch. Note any missing authorisation check, unguarded external call or non-idempotent retry, with file and line.

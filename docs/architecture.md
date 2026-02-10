# Architecture

This document explains how a message travels through AgentDesk: from the chat box,
through the agent loop and the tools, and back to the screen as a stream of events.

## The agent loop

`AgentLoop` ([`apps/api/src/agent/agent-loop.ts`](../apps/api/src/agent/agent-loop.ts))
is a plain `while` loop around the model:

1. Load the conversation history from PostgreSQL and convert it to a provider-neutral
   `ChatMessage[]`.
2. Stream a completion from the configured provider, passing the JSON schemas of the
   tools the current user may run. Text deltas are forwarded to the client immediately.
3. If the model answered in plain text, persist it and stop.
4. Otherwise, for each requested tool call:
   - look the tool up in the registry (unknown or forbidden tools become an error result),
   - validate the arguments with the tool's Zod schema (validation errors are sent back to
     the model so it can fix its call),
   - if the tool changes data, **pause** and ask the user (see below),
   - otherwise run it and append the result to the history.
5. Go back to step 2.

The loop never throws on tool failures: domain errors (`Order A-1 not found`) are handed
to the model, unexpected ones are logged and replaced by a generic message.

### Step budget

`AGENT_MAX_STEPS` caps the number of tool calls per request. When a turn would exceed it,
the requested calls are stored as skipped (every call needs a result, or the history
becomes invalid for the provider) and the user is asked to narrow the request down.

## Human in the loop

All loop state lives in the conversation, which is what makes pausing possible:

```mermaid
sequenceDiagram
    participant U as React UI
    participant A as Agent API
    participant L as LLM
    participant DB as PostgreSQL

    U->>A: POST /api/agent/chat "Open a ticket for A-1042"
    A->>L: history + tools
    L-->>A: tool_call create_ticket(...)
    A->>DB: store tool call as PENDING
    A-->>U: confirmation_required, done(awaiting_confirmation)
    Note over U: ConfirmDialog shows the arguments
    U->>A: POST /api/agent/confirm { toolCallId, approved: true }
    A->>DB: run tool, store result as SUCCESS
    A-->>U: tool_result
    A->>L: history incl. result
    L-->>A: "Ticket #87 is open."
    A-->>U: text…, done(completed)
```

Declining stores a `DECLINED` result telling the model not to retry. Sending a new message
while a call is pending declines it automatically, so the history is always consistent.

## Providers

Each provider implements one method:

```ts
interface LlmProvider {
  stream(request: LlmRequest): AsyncIterable<LlmStreamEvent>; // text | tool_call | done
}
```

- **OpenAI** — tool call fragments arrive interleaved by index and are assembled before
  being emitted.
- **Gemini** — tool schemas are reduced to the OpenAPI subset Gemini accepts, consecutive
  tool results are grouped into one `function` turn, and call ids are generated because
  Gemini doesn't return any.
- **Scripted** — plays back predefined turns. Unit and e2e tests use it, so the whole loop
  is tested deterministically without an API key.

## Streaming protocol

`POST /api/agent/chat` and `POST /api/agent/confirm` respond with `text/event-stream`.
Each event has the form `event: <type>` / `data: <json>`:

| Event                   | Payload                                                               |
| ----------------------- | --------------------------------------------------------------------- |
| `conversation`          | `conversationId`, `title` (first event of a chat)                     |
| `text`                  | `delta`                                                               |
| `tool_call`             | `id`, `name`, `arguments`                                             |
| `confirmation_required` | `id`, `name`, `arguments`                                             |
| `tool_result`           | `id`, `name`, `status`, `result`, `latencyMs`                         |
| `done`                  | `status` (`completed`, `awaiting_confirmation`, `max_steps`), `usage` |
| `error`                 | `message`                                                             |

The browser reads the stream with `fetch` rather than `EventSource`, which only supports
GET requests and can't send an `Authorization` header. When the client disconnects, the
request's `AbortSignal` cancels the upstream LLM call.

## Guardrails

| Concern          | Where                                                              |
| ---------------- | ------------------------------------------------------------------ |
| Tool permissions | `roles` on a tool; filtered in `ToolRegistry.availableFor()`       |
| Input validation | Zod schema per tool, class-validator DTOs on HTTP endpoints        |
| Runaway loops    | `AGENT_MAX_STEPS` tool call budget                                 |
| Abuse / cost     | Per-user rate limit (`RATE_LIMIT_PER_MINUTE`) on agent endpoints   |
| Context size     | Tool results truncated to 12k characters before reaching the model |
| Data isolation   | Conversations are scoped to their owner (404 for anyone else)      |

## Observability

`RunsService.track()` wraps the event stream of every request and records an `AgentRun`
(provider, model, status, latency, token usage, estimated cost) plus one `ToolInvocation`
per tool result. Admins can inspect them with `GET /api/runs` and `GET /api/runs/stats`.

# AgentDesk — AI Agent with Tool Calling

> A full-stack AI assistant that doesn't just chat — it **acts**. The agent calls real backend endpoints (search orders, create tickets, query data) through LLM tool calling, with a React chat UI that shows every step it takes.

![CI](https://github.com/alamiouali/agentdesk/actions/workflows/ci.yml/badge.svg)
![NestJS](https://img.shields.io/badge/NestJS-10-E0234E?logo=nestjs&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![OpenAI](https://img.shields.io/badge/OpenAI-tool%20calling-412991?logo=openai&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini-supported-4285F4?logo=google&logoColor=white)

<p align="center">
  <img src="docs/demo.gif" alt="AgentDesk demo: the agent calls search_orders, asks for approval before create_ticket, then answers" width="800">
</p>

<p align="center"><a href="docs/demo.mp4">Watch in full quality (MP4)</a></p>

---

## What it does

Ask in plain language, and the agent decides which tools to use:

> **You:** "Which orders from last week are still unpaid? Open a support ticket for the biggest one."
>
> **Agent:** 🔧 `search_orders(status: "unpaid", from: "2026-02-10")` → 🔧 `create_ticket(orderId: "A-1042", priority: "high")`
> "There are 3 unpaid orders. I opened ticket #87 for order A-1042 (€2,340)."

Every tool call is shown in the UI with its input and result, so the agent's reasoning is transparent — not a black box.

## Features

- **LLM tool calling** — the model chooses and chains tools to complete multi-step tasks
- **Provider-agnostic** — switch between OpenAI and Google Gemini with one env variable
- **Typed tool registry** — tools are defined once with a Zod schema; the JSON schema for the LLM is generated automatically
- **Streaming responses** — tokens and tool steps stream to the UI in real time (SSE)
- **Human-in-the-loop** — sensitive tools (e.g. `create_ticket`, `refund_order`) require user confirmation before running
- **Conversation memory** — chat history stored in PostgreSQL, per user
- **Guardrails** — max tool iterations, input validation, per-user rate limits, tool-level permissions
- **Observability** — every run is logged: prompts, tool calls, latency, token usage and cost
- **Auth** — built on [nestjs-starter](https://github.com/alamiouali/nestjs-starter) (JWT, roles, Swagger, Docker)

## Architecture

```mermaid
sequenceDiagram
    participant U as React UI
    participant A as NestJS Agent Service
    participant L as LLM (OpenAI / Gemini)
    participant T as Tool Registry
    participant D as PostgreSQL

    U->>A: user message (SSE stream)
    A->>L: messages + tool schemas
    L-->>A: tool_call: search_orders(...)
    A->>T: validate args (Zod) & execute
    T->>D: query
    D-->>T: rows
    T-->>A: tool result
    A-->>U: stream step: tool call + result
    A->>L: tool result
    L-->>A: final answer
    A-->>U: stream answer tokens
```

## Available tools (demo domain)

| Tool             | Description                                   | Needs confirmation |
|------------------|-----------------------------------------------|:------------------:|
| `search_orders`  | Filter orders by status, date range, customer |                    |
| `get_order`      | Fetch one order with its line items           |                    |
| `get_customer`   | Look up a customer and their history          |                    |
| `create_ticket`  | Open a support ticket linked to an order      | ✅                 |
| `update_ticket`  | Change status or priority of a ticket         | ✅                 |
| `get_stats`      | Revenue / order counts for a time range       |                    |
| `refund_order`   | Refund a paid order (admins only)             | ✅                 |

Tools a user's role can't run are never sent to the model. The demo uses seeded sample data (fictional shop). Adding a new tool takes ~20 lines:

```ts
export const getCustomer = defineTool({
  name: 'get_customer',
  description: 'Look up a customer by email or ID',
  schema: z.object({
    email: z.string().email().optional(),
    id: z.string().optional(),
  }),
  handler: async (args, ctx) => ctx.customers.find(args),
});
```

Register it in [`apps/api/src/tools/definitions/index.ts`](apps/api/src/tools/definitions/index.ts) and it shows up in the model's tool list and in `GET /api/tools`. See [docs/architecture.md](docs/architecture.md) for how the agent loop, confirmations and streaming fit together.

## Tech stack

| Layer     | Tools                                                      |
|-----------|------------------------------------------------------------|
| Backend   | NestJS, TypeScript, Prisma, PostgreSQL, Zod                |
| AI        | OpenAI API (function calling), Google Gemini API           |
| Frontend  | React, Vite, TypeScript, Tailwind CSS, TanStack Query      |
| Streaming | Server-Sent Events                                         |
| DevOps    | Docker Compose, GitHub Actions                             |

## Project structure

```
apps/
├── api/                    # NestJS backend
│   ├── prisma/             # schema, migrations, seed script
│   ├── src/
│   │   ├── agent/          # agent loop, SSE streaming
│   │   │   └── providers/  # OpenAI + Gemini adapters, scripted provider for tests
│   │   ├── tools/          # defineTool, registry, tool definitions
│   │   ├── conversations/  # history persistence
│   │   ├── runs/           # run logs, token usage & cost
│   │   ├── orders/ tickets/ customers/ stats/   # demo domain modules
│   │   └── auth/           # JWT, roles, guards
│   └── test/               # e2e tests
└── web/                    # React chat UI
    └── src/
        ├── components/     # Chat, MessageBubble, ToolStep, ConfirmDialog, Sidebar
        ├── chat/           # reducer turning streamed events into UI state
        ├── hooks/          # useAgentStream, useConversations
        └── lib/            # API client, SSE reader
```

## Getting started

```bash
git clone https://github.com/alamiouali/agentdesk.git
cd agentdesk
cp .env.example .env        # add your API key(s)
docker compose up --build
```

- Web UI: `http://localhost:5173`
- API + Swagger: `http://localhost:3000/docs`
- Demo login: `demo@agentdesk.dev` / `demo1234`
- Admin login: `admin@agentdesk.dev` / `admin1234` (can refund orders and see `/api/runs`)

### Local development

Requires Node 20+ and a running PostgreSQL.

```bash
npm install
cp .env.example .env                  # set DATABASE_URL and an API key
npm run prisma:migrate -w @agentdesk/api
npm run db:seed -w @agentdesk/api     # add -- --reset to regenerate shop data
npm run dev                           # API on :3000, web on :5173
```

### Environment variables

| Variable              | Description                          |
|-----------------------|--------------------------------------|
| `LLM_PROVIDER`        | `openai` or `gemini`                 |
| `OPENAI_API_KEY`      | Required if provider is `openai`     |
| `OPENAI_MODEL`        | Model name to use                    |
| `GEMINI_API_KEY`      | Required if provider is `gemini`     |
| `GEMINI_MODEL`        | Model name to use                    |
| `AGENT_MAX_STEPS`     | Max tool calls per request (default `6`) |
| `RATE_LIMIT_PER_MINUTE` | Agent requests per user per minute (default `20`) |
| `DATABASE_URL`        | PostgreSQL connection string         |
| `JWT_SECRET`          | Secret used to sign access tokens    |
| `CORS_ORIGIN`         | Allowed origin(s) for the web UI, comma-separated |

## Design decisions

- **Why not a framework like LangChain?** The agent loop is ~250 lines of plain TypeScript. Writing it directly keeps it debuggable, testable and easy to explain.
- **Why confirmation for write actions?** An LLM can misread intent. Anything that changes data asks the user first.
- **Why Zod for tools?** One schema gives runtime validation of LLM output *and* the JSON schema the model sees — no drift between the two.

## Testing

```bash
npm run test              # unit tests (tools, agent loop with mocked LLM, UI reducer)
npm run test:e2e          # API e2e tests (needs a migrated + seeded database)
npm run lint && npm run typecheck
```

The agent loop is tested with a fake LLM provider that returns scripted tool calls, so tests are deterministic and free.

## Roadmap

- [ ] RAG: let the agent search uploaded PDFs and docs
- [ ] MCP server support for external tools
- [ ] Multi-agent handoff (triage → specialist)
- [ ] Evaluation suite with test conversations

## License

MIT

---

Built by [Alami](https://ouali-alami.tech) · [LinkedIn](https://www.linkedin.com/in/abdessamad-ouali-alami-5b30a9382)

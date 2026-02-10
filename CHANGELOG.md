# Changelog

All notable changes to this project are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.1.0] - 2026-01-20

### Added

- Agent loop with LLM tool calling, streamed to the browser over Server-Sent Events
- OpenAI and Google Gemini providers, selected with `LLM_PROVIDER`
- Typed tool registry: Zod schemas generate the JSON schema sent to the model
- Demo shop tools: `search_orders`, `get_order`, `get_customer`, `create_ticket`,
  `update_ticket`, `get_stats`, `refund_order`
- Human-in-the-loop confirmation for tools that change data
- Conversation history per user in PostgreSQL
- Guardrails: tool call budget, per-user rate limiting, role-based tool permissions
- Run logs with token usage, estimated cost and tool latency
- React chat UI with live tool steps, confirmation dialog and conversation sidebar
- JWT auth with user / admin roles, Swagger docs
- Docker Compose setup and GitHub Actions CI

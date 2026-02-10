# Contributing

Thanks for taking the time to contribute!

## Setup

```bash
npm install
cp .env.example .env
docker compose up db -d
npm run prisma:migrate -w @agentdesk/api
npm run db:seed -w @agentdesk/api
npm run dev
```

## Before opening a pull request

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run test:e2e
```

## Conventions

- Branch names: `feat/…`, `fix/…`, `docs/…`, `chore/…`
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/)
  (`feat(agent): …`, `fix(web): …`).
- A tool that writes data must set `requiresConfirmation: true`.
- Tool descriptions are read by the model: describe _when_ to use the tool.
- Agent behaviour is tested with `ScriptedLlmProvider`, never against a real API.

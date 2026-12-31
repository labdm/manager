# Manager

**An ADHD-first, gamified life manager.** Live at [manager.labdm.dev](https://manager.labdm.dev).

Manager is Dmytro Afonin's personal system for getting life under control, built with the intention of shipping it as a product later. It is not just another task app: it is meant to be the task layer for your agents, with game mechanics that make showing up feel rewarding.

Architecture: [docs/architecture.md](docs/architecture.md). Layout, commands and agent rules: [AGENTS.md](./AGENTS.md).

Current work is the web client and PWA: `apps/web`, `packages/ui`, and `packages/backend`, plus `apps/mcp` only when a web feature needs it. Desktop, Apple, and Android stay unless a change there is requested.

## Why another task app?

- Every serious task app has a paywall, and most have no useful free tier.
- Native Apple Reminders is painful for actual task management: dailies stack into an endless backlog, there is no real deadline mechanic, and grouping or sharing is awkward.
- Agent harnesses have almost no integration with real task apps. Manager fixes that by being agent-first.

## The idea

```
agent → Manager → native APIs (push · calendar · reminders · alarms)
```

An agent reads your email and context, talks with you, and writes tasks into Manager. Manager is the system of record: anything created or completed there shows up everywhere, and can fan out to native notifications, calendars, reminders and alarms. Manual entry in the UI stays available as a fallback.

What makes it different is gamification, borrowed from gacha games. A repeating series chooses its behavior: dishes replace themselves so a missed day does not pile up, and a journal stacks so each missed day can still be written. Deadlines are separate from the day you plan to act. Events, seasons, progressions, quests, and shared spaces are the rest of the design, written up in [docs/introduction.md](docs/introduction.md) and [docs/plan.md](docs/plan.md). Today's foundation includes tasks, auth, clients, MCP, and email reminders. The game layer is not shipped yet.

## Use it with an agent (MCP)

Register this URL as a Streamable HTTP MCP server named `manager` in your agent harness:

```
https://manager.labdm.dev/mcp
```

```json
{
  "mcpServers": {
    "manager": {
      "url": "https://manager.labdm.dev/mcp"
    }
  }
}
```

The first connection opens Clerk OAuth in your browser. Sign in, then ask your agent to manage your tasks. Available tools (34):

- Identity: `whoami`
- Tasks: `list_tasks`, `get_task`, `create_task`, `update_task`, `complete_task`, `reopen_task`, `set_task_waiting`, `unblock_task`, `delete_task`
- Recurrences: `create_recurrence`, `list_recurrences`
- Board and views: `get_slice`, `create_view`, `attach`, `detach`, `pin`, `unpin`, `include`, `exclude`
- Progressions and quests: `create_progression`, `log_progress`, `create_quest`, `add_quest_step`
- Questions and alerts: `create_question`, `answer_question`, `create_alert`
- Resources: `create_resource`, `list_resources`, `set_task_resource_effect`
- Groups and automations: `create_group`, `invite`, `create_routing`, `list_routings`

OAuth metadata is published at `/.well-known/oauth-authorization-server` and `/.well-known/oauth-protected-resource/mcp`. Sign in on the web app at [manager.labdm.dev](https://manager.labdm.dev); native clients and download links are listed on the [download page](https://manager.labdm.dev/download).

## Repository layout

Current focus: `apps/web`, `packages/ui`, and `packages/backend` (`apps/mcp` only when a web feature needs it).

- `packages/backend` — Convex schema and functions; domain logic lives here
- `packages/ui` — shared React task UI
- `apps/web` — Vite + React + TanStack Router (static SPA)
- `apps/desktop` — Tauri v2 client for Windows and macOS
- `apps/mcp` — MCP server behind `/mcp`
- `apps/apple` — SwiftUI client for iPhone, iPad and Mac
- `apps/android` — Kotlin + Compose client

Development commands are in [AGENTS.md](./AGENTS.md).

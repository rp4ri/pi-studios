# pi-studios

Design, dev, marketing, and sales **studios for the [pi coding agent](https://github.com/earendil-works/pi)** — ported from the [claude-local-marketplace](https://github.com/rp4ri/claude-local-marketplace) Claude Code plugins.

One git repo, one `pi` package. The root `package.json` aggregates all four studios, so a single install gives you everything.

| Studio | Prompts (`/name`) | Skills (`/skill:name`) | Extension |
|---|---|---|---|
| design-studio | 60 | 8 | SessionStart context |
| dev-studio | 9 | 6 | SessionStart context + bash guardian + read-before-edit |
| marketing-studio | 11 | 3 | — |
| sales-studio | 12 | 3 | — |

## Install

```bash
pi install git:github.com/rp4ri/pi-studios
```

Or, for local development, reference the path in `~/.pi/agent/settings.json` (global) or `.pi/settings.json` (project):

```jsonc
{
  "packages": ["/home/ubuntu/others/pi-studios"]
}
```

Test a single piece without installing:

```bash
pi --skill ./dev-studio/skills/audit \
   --prompt-template ./dev-studio/prompts/dev.md \
   -e ./dev-studio/extensions/index.ts
```

## Usage

- **Prompts** — type `/design`, `/dev`, `/bug-hunt`, `/audit`, etc. (same names as the Claude commands). Anything after the name fills `$ARGUMENTS`.
- **Skills** — type `/skill:design`, `/skill:audit`, `/skill:design-critic`, etc. Loaded on demand (progressive disclosure).

## How the Claude Code plugins map to pi

| Claude Code | pi | Notes |
|---|---|---|
| `commands/*.md` (`/design`) | **prompt** `prompts/*.md` (`/design`) | Same frontmatter (`description`, `argument-hint`). `$ARGUMENTS`, `$1`, `$@` work verbatim. `allowed-tools` dropped. |
| `skills/<n>/SKILL.md` | **skill** `skills/<n>/SKILL.md` | Identical Agent Skills standard — copied verbatim. |
| `agents/*.md` | **skill** | pi has no native subagent type; agent identities become invokable skills. Frontmatter normalized to `name` + short `description`. |
| `hooks/hooks.json` | **extension** `extensions/index.ts` | TypeScript on pi's event API (`session_start`, `before_agent_start`, `tool_call`). Only design + dev had hooks. |
| MCP servers | settings.json / `pi-mcp-adapter` | Not auto-wired — see below. |
| `scripts/`, `schemas/`, `data/` | copied verbatim | Read by the bash tool / referenced by skills. |

## MCP

The Claude commands reference MCP tools that pi does not auto-provide:

- **design-studio**: `figma`, `playwright`, `stitch`
- **dev / marketing / sales**: `perplexity`, `codegraph`

Wire these via the [`pi-mcp-adapter`](https://github.com/earendil-works/pi) extension or pi's MCP settings. Until wired, prompts that depend on them still run — the model just won't have those tools. The skills/prompts carry all the domain knowledge regardless.

## Caveats

1. **Extensions are best-effort.** They target pi's documented event API. Verify against your installed pi version — the API surface evolves.
2. **read-before-edit guardian** is reimplemented natively in `dev-studio/extensions/index.ts` (tracking the `read` tool in a Set), because the original `.sh` scripts depend on Claude's `transcript_path`, which pi doesn't expose. The `.sh` files remain in `scripts/` for reference; only `guardian-pre-bash.sh` is still invoked.

## Regenerating

This repo is **generated** from the Claude plugins. The source of truth lives in `claude-local-marketplace/plugins/`. To regenerate after upstream changes:

```bash
cd ../claude-local-marketplace && node scripts/convert-to-pi.cjs
```

The generator rewrites `prompts/`, `skills/`, `scripts/`, `schemas/`, `data/`, and the root `package.json`. It does **not** touch the hand-written `extensions/index.ts` files or this README.

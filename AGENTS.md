# ALC contributor instructions

These instructions govern changes to the ALC package itself.

## Skill-only direction

All ALC behavior ships as `SKILL.md` skills. No agents and no slash-commands are added or kept as roles.

## Skill roster

Nine skills, in OpenCode (`skills/<id>/SKILL.md`) and OMP (`.omp/skills/<id>/SKILL.md`) layout:

- `alcs-ask` — intake and clarification; no repo writes beyond `.alc/`.
- `alcs-plan` — tickets, roadmap, and task proposals; no code edits.
- `alcs-build` — bounded, approved-scope implementation with verification evidence.
- `alcs-init` — initialize `.alc/` in a project.
- `alcs-explore` — read-only codebase exploration producing a handoff brief.
- `alcs-ticket` — create, inspect, update, complete, archive, or remove tickets.
- `alcs-task-proposal` — draft `prd.md` + `intent.md` for an approved direction.
- `alcs-resume` — resume a ticket or task from its `.alc/` artifacts.
- `alcs-log` — append timestamped entries to ticket `log.md`.

`alcs-ask`, `alcs-plan`, and `alcs-build` carry over the reff agent bodies into skill form: the role prompt, the hard restrictions, and the `👉 Next action` footer.

## Removal boundary

The agent concept is removed: no `assets/agents/*.md` roles, no OpenCode `mode: primary` role switching. The OMP role-command concept is removed: no `assets/omp/commands/*.md`, no `/alc-*` commands that inject a role into the session.

`bin/alc.js` is retained as the engine, not a role. It implements `.alc/` mechanics (`init`, `ticket create/list/show/set/archive/delete`, `task create`, `status`) and is invoked by skills. Skills never hand-copy files the CLI installs.

## Preserved workflow

Templates, unchanged in purpose: `ticket.md`, `roadmap.md`, `prd.md`, `intent.md`, `log.md`.

`.alc/` layout: `config.md`; `tickets/registry.json` is an index only and self-heals from the filesystem; ticket folders are `TK-{timestamp}-{suffix}-{name}--{draft|doing|done}`, each holding `ticket.md`, `roadmap.md`, `log.md`, `references/`, and `tasks/TASK-001-{name}/`; completed tickets move to `archive/`. The folder-name suffix is the source of truth for ticket status. The only place for task status is the ticket's `roadmap.md`.

Approval gates: `task create --yes` only after explicit user approval; `doing`/`done` transitions require `--yes`; a ticket may complete only when every `required` roadmap item is `done`; destructive ticket deletion requires explicit user confirmation. Role progression is user-directed: a skill recommends the next skill and waits — it never auto-delegates. No new statuses, fields, or artifact types.

## Execution rules

Every `alcs-ask`, `alcs-plan`, and `alcs-build` skill response ends with a separated block: one blank line, then `---`, then exactly `👉 **Next action:** <one specific step>`.

The ask/plan write boundary is two-layered: a hard prompt restriction (no repo writes outside `.alc/`, planning artifacts only) plus OpenCode frontmatter `permission` enforcement (`edit` denied outside `.alc/`, `bash` denied or allowlisted, `task` subagent delegation denied). This is prompt-only on OMP: OMP has no path-scoped permission fields, so the restriction is stated as a hard instruction in the skill body with no runtime enforcement claim.

## Product boundaries

- Follow `PRD-ALC.md` in the repository root; it is the source of truth.
- Keep the package dependency-free at runtime and compatible with Node.js 18+.
- Runtime integration consists of Markdown skill assets in documented config directories. Do not edit runtime config files (`opencode.json`/JSONC, `.omp/config.yml`/`config.yaml`).
- Keep each project's tickets, roadmap, PRD, Intent, and logs under that project's `.alc/`.
- Role progression remains user-directed. Task proposals require explicit user approval before implementation.

## Data and installer safety

- Never overwrite a differing user file silently. Default behavior preserves it and reports a conflict.
- `--force` must create a recoverable backup before replacing a differing file.
- Uninstall may remove only unchanged files listed in ALC's ownership manifest. Preserve modified files and all project `.alc/` records.
- Destructive ticket deletion and uninstall require explicit confirmation.
- Reject traversal and symlinks in managed paths. Never follow a project path outside the selected root.
- Do not publish, tag, or release unless the user explicitly asks.

## Verification

- Add or update tests for behavior changes using Node's built-in test runner.
- Run `node --check bin/alc.js` and `node --test` before reporting completion.
- Report exact test evidence and unresolved runtime compatibility limits.

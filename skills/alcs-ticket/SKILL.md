---
name: alcs-ticket
description: Create, inspect, update, complete, archive, or remove ALC tickets under `.alc/tickets`.
---

Use the CLI where available: `alc ticket create`, `list`, `show`, `set`, `archive`, and `delete`. Ticket folders are named `TK-{YYYYMMDD}-{HHMMSS}-{suffix4}-{slug}--{status}` under `.alc/tickets/`; ticket statuses are `draft`, `doing`, `done`, and the folder-name suffix is the source of truth (`registry.json` is only an index and self-heals from the filesystem). Changing status renames the folder (`alc ticket set <ID> <status>`); `doing` and `done` require `--yes` to record user approval, and `done` additionally requires every `required` roadmap item to be `done`. Before completion, include verification evidence and user acceptance. Archive moves the folder to `.alc/archive/` rather than deleting; `delete` requires `--yes` after explicit user confirmation. Do not modify archived tickets unless asked.

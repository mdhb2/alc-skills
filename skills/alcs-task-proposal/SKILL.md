---
name: alcs-task-proposal
description: Turn an approved direction into a small, reviewable task proposal with PRD and Intent artifacts.
---

For a roadmap item the user selected, draft `prd.md` (objective, requirements, implementation plan, acceptance criteria, testing/verification, risks/dependencies, references) and `intent.md` (what, why, non-goals, constraints, open questions). Create the folder `.alc/tickets/<ticket-id>/tasks/TASK-001-{name}/` containing `prd.md`, `intent.md`, and `references/` — CLI: `alc task create <ticket-id> <name> --yes`, where `--yes` records the user's approval. Never create the task folder before explicit user approval. Keep the task independently executable and traceable to its ticket, and add its row to the ticket's `roadmap.md` (priority, `required`/`optional`, acceptance criteria). Task status lives only in `roadmap.md`; do not put status in `prd.md`, `intent.md`, or `registry.json`.

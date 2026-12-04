---
name: alcs-log
description: Record important ALC decisions, progress, verification results, and blockers with evidence.
---

Append a dated Markdown entry to the ticket-level `log.md` at `.alc/tickets/<ticket-id>/log.md` (tickets have one log; there are no per-task logs and no `.alc/logs/` tree). Include the action or event, decision, evidence (file/command/result), blocker, and next action. Keep entries factual and concise. Never turn `log.md` into a second status registry: ticket status lives in the folder name, task status in `roadmap.md`. Do not store secrets or duplicate full source documents. Never report a verification as passed without its actual result.

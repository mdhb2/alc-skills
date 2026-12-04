# OpenCode adapter notes

Non-normative. Describes OpenCode-specific behavior for this project. The skills in `skills/` do not depend on it.

- Copy the `skills/alcs-*` folders into `.opencode/skills/` (project) or `~/.config/opencode/skills/` (global). Restart or reload OpenCode after copying so the skills appear.
- Legacy ALC installs used OpenCode primary agents with frontmatter permissions (`edit` denied outside `.alc/`, `bash` denied or allowlisted, `task` denied). Those permissions are not part of the skills. If you need a technical write boundary for ask/plan, keep the legacy agent files yourself; the skills enforce the same rules only as instructions.
- Project skills take precedence over global skills with the same ID.

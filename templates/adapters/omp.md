# OMP adapter notes

Non-normative. Describes OMP-specific behavior for this project. The skills in `skills/` do not depend on it.

- Copy the `skills/alcs-*` folders into `<ancestor>/.omp/skills/` (project) or `<agentDir>/skills/` (global). `<agentDir>` is `~/.omp/agent` unless a named profile or `PI_CODING_AGENT_DIR` changes it; `omp config path` is authoritative when unsure.
- Skill roots are scanned one level deep only: `.omp/skills/alcs-ask/SKILL.md` is valid; nested group folders are not.
- OMP has no path-scoped write permissions for skills. The `.alc/`-only rule for ask/plan is prompt-level on OMP and is not enforced by the runtime.
- Skill bodies arrive as user messages, not as a system-prompt swap, so role adherence depends on the model and the conversation.
- Restart OMP (or reload plugins) after copying so the skills appear.
- Project skills override user skills with the same ID.

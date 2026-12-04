---
name: alcs-init
description: Initialize or validate ALC's project workflow, `.alc` folders, installed runtime assets, and skills.
---

Read `.alc/config.md` if present and inspect existing files first. Preserve project data and user-edited configuration; re-init must not duplicate `registry.json` entries or reset ticket state. ALC skills are installed by copying the `skills/alc-*` folders (or by the `alc` CLI's `install-skills` command); do not copy over a differing file by hand. Report scope, detected conflicts, and anything uncertain. Never edit runtime configuration files (`opencode.json`/JSONC, `.omp/config.yml`/`config.yaml`). Expected `.alc/` layout: `config.md`, `tickets/` (with `registry.json` and `TK-*` folders), `archive/`, and `adapters/` (adapter notes written by `alc init`).

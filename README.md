# Agentic Lean Coding (ALC) Skills

ALC is a set of nine portable agent skills for a lean, artifact-driven workflow: clarify → plan → build → verify → accept. Each skill is a single `SKILL.md` folder that any agent can read. A zero-dependency `alc` CLI manages project records under `.alc/` and copies the skills to a destination you choose.

## Install with skills CLI

One command installs all nine skills globally (no path, no extra step):

```sh
npx skills add https://github.com/mdhb2/alc-skills -g -y
```

Uninstall them with:

```sh
npx skills remove alcs-ask alcs-build alcs-plan alcs-init alcs-explore alcs-ticket alcs-task-proposal alcs-resume alcs-log -g -y
```

## Install with npx

Source: <https://github.com/mdhb2/alc-skills>

Run the installer in your project root:

```sh
npx github:mdhb2/alc-skills init
```

This creates `.alc/` (`config.md`, `tickets/`, `archive/`) and writes two adapter notes to `.alc/adapters/` (`opencode.md`, `omp.md`).

To copy the nine skills into your agent's skills directory:

```sh
npx github:mdhb2/alc-skills install-skills --to <your-skills-dir>
```

Pin a branch, tag, or commit by appending it: `npx github:mdhb2/alc-skills#<ref> init`.

Requires Node.js 18 or newer. No runtime dependencies. The `alc` command is also available after `npx` as `npx github:mdhb2/alc-skills <command>`.

### Install skills globally

A global install needs no path. Run:

```sh
npx github:mdhb2/alc-skills install-skills --global
npx github:mdhb2/alc-skills status --global
npx github:mdhb2/alc-skills uninstall --global --yes
```

Without `--to`, the skills are copied to the two global skill directories ALC has verified against each runtime's documentation:

- **OpenCode:** `~/.config/opencode/skills/`
- **OMP:** `<agentDir>/skills/` (`~/.omp/agent/skills/` by default; honors `OMP_PROFILE`/`PI_PROFILE` and `PI_CODING_AGENT_DIR`)

Other agents are not covered by a global default. For them, pass the directory that agent reads: `install-skills --global --to <dir>`. That installs to `<dir>` only.

Ownership manifests are written to `~/.alc/` (`managed-skills-global-<target>.json`), never to a project. `--home DIR` overrides the home directory. `uninstall --global` removes only files that still match their manifest.

### Where to copy the skills

Copying is manual or via `install-skills --to`. ALC never guesses your agent's location.

- **OpenCode:** project `.opencode/skills/` or global `~/.config/opencode/skills/`.
- **OMP:** project `<ancestor>/.omp/skills/` or global `<agentDir>/skills/` (`<agentDir>` is `~/.omp/agent` by default; `omp config path` is authoritative).
- **Other agents:** use `install-skills --to <dir>` with the directory your agent reads.

Restart or reload your agent after copying so the skills appear.

## How it works

1. **Skills** (`skills/alcs-*/SKILL.md`) hold the workflow. Frontmatter has only `name` and `description`, so the files stay portable.
2. **Primary skills** (`alcs-ask`, `alcs-plan`, `alcs-build`) run in sequence. Each one states what it must not do and ends its reply with a `👉 **Next action:**` line naming one specific next step.
3. **Meta skills** (`alcs-init`, `alcs-explore`, `alcs-ticket`, `alcs-task-proposal`, `alcs-resume`, `alcs-log`) are called by the primary skills when needed.
4. **Records** live in your project's `.alc/`: tickets as folders, tasks in `roadmap.md`, and a log per ticket.
5. **Approval gates** are explicit. A task folder is created only after you approve it (`alc task create … --yes`). A ticket moves to `doing` or `done` only with `--yes`. A ticket can be completed only when every `required` roadmap item is `done`.

The next step is always yours. Skills recommend and wait; they never switch to another skill on their own.

### Enforcement is textual

Skills cannot enforce permissions. The write limits (ask and plan may not write code, plan may write only under `.alc/`) are instructions in each skill's stop-condition section, not runtime rules. On OMP this is also true for the `.alc/` rule. If you need a technical boundary, use your agent's own permission system.

### Typical flow

```
alcs-ask  → clarifies the request, recommends alcs-plan if multi-step
alcs-plan → ticket + roadmap + task proposal (prd.md, intent.md)
           you approve → alc task create <ticket> <name> --yes
alcs-build → implements the approved task, reports evidence
           you accept → mark the task done in roadmap.md
```

Interrupted work resumes with `alcs-resume`; decisions and evidence are recorded with `alcs-log`.

## Skills

| Skill | Kind | What it does |
|---|---|---|
| `alcs-ask` | primary | Clarifies a request, lists risks and unknowns, and recommends the smallest next step. Does not write code. |
| `alcs-plan` | primary | Explores requirements, creates tickets and roadmaps, and drafts task proposals for your approval. Writes only under `.alc/`. |
| `alcs-build` | primary | Implements an approved task within scope and reports changed files, commands run, and results. Asks before expanding scope. |
| `alcs-init` | meta | Checks or sets up the `.alc/` layout and adapter notes without resetting existing data. |
| `alcs-explore` | meta | Investigates an unclear request, compares practical options, and records findings in the ticket. |
| `alcs-ticket` | meta | Creates, lists, shows, moves, archives, or deletes tickets. Status changes need `--yes`. |
| `alcs-task-proposal` | meta | Drafts `prd.md` and `intent.md` for a selected roadmap item. Creates the task folder only after approval. |
| `alcs-resume` | meta | Rebuilds context from `.alc/` and the repo, then summarizes done, remaining, and blockers. |
| `alcs-log` | meta | Appends dated, factual entries (decision, evidence, blocker, next) to the ticket's `log.md`. |

## CLI reference

```
alc init                         [--project DIR] [--force]
alc install-skills --to DIR                  [--project DIR] [--force]
alc install-skills --global [--to DIR]       [--home DIR] [--force]
alc status [--global [--home DIR] | --project DIR]
alc uninstall --yes [--global [--home DIR] | --project DIR]
alc ticket create <title> | list [--status S] | show <ID> | set <ID> <draft|doing|done> [--yes]
          | archive <ID> | delete <ID> --yes
alc task create <ticket-id> <name> --yes [--requirement required|optional] [--priority low|normal|high]
```

- `init` never overwrites a differing adapter note unless you pass `--force`, which backs it up first in `.alc/backups/`.
- `install-skills` keeps differing skill files as conflicts unless `--force` is passed (backup first). It records what it wrote in `.alc/managed-skills.json`.
- `uninstall` removes only skill files that still match the manifest. `.alc/` data is kept.
- Destination paths reject `..` traversal and symlinks inside the managed tree.

## Project layout

```
skills/            nine SKILL.md folders (the package's content)
templates/         ticket, roadmap, prd, intent, log templates; adapters/ notes
bin/alc.js         zero-dependency CLI
test/cli.test.js   node --test suite
```

## Develop

```sh
npm run check   # node --check bin/alc.js
npm test        # node --test
```

## Status and limits

- Tested with `node --test` (15 tests) and an `npx` install from a local tarball.
- Not yet verified: that OpenCode and OMP discover the copied skills in a live session. See `docs/OMP-COMPATIBILITY.md` in the reference package for the OMP checks to run.
- The design rationale is in `docs/agnostic-skills-design.md`; the requirements are in `docs/PRD-agnostic-skills.md`.

## License

MIT

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { main } from '../bin/alc.js';

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL_IDS = ['alcs-ask', 'alcs-plan', 'alcs-build', 'alcs-init', 'alcs-explore', 'alcs-ticket', 'alcs-task-proposal', 'alcs-resume', 'alcs-log'];

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'alc-test-'));
  const project = path.join(root, 'project');
  const dest = path.join(root, 'skills-dest');
  fs.mkdirSync(project);
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return { root, project, dest };
}
function capture(call) {
  let stdout = ''; let stderr = '';
  const oldLog = console.log; const oldError = console.error;
  const oldExitCode = process.exitCode;
  console.log = (...values) => { stdout += `${values.join(' ')}\n`; };
  console.error = (...values) => { stderr += `${values.join(' ')}\n`; };
  process.exitCode = 0;
  try {
    call();
    return { status: process.exitCode || 0, stdout, stderr };
  } finally {
    console.log = oldLog; console.error = oldError; process.exitCode = oldExitCode;
  }
}
function run(project, ...args) {
  return capture(() => main([...args, '--project', project]));
}
function alc(project) { return path.join(project, '.alc'); }
function registry(project) {
  return JSON.parse(fs.readFileSync(path.join(alc(project), 'tickets', 'registry.json'), 'utf8'));
}
function ticketFolders(project, where = 'tickets') {
  return fs.readdirSync(path.join(alc(project), where)).filter((x) => x.startsWith('TK-')).sort();
}
function firstTicketId(project) {
  const name = ticketFolders(project)[0];
  assert.ok(name, 'expected at least one ticket folder');
  return name.match(/^(TK-\d{8}-\d{6}-[a-z0-9]{4})/)[1];
}

test('package ships exactly 9 skills, each with only name and description in frontmatter', () => {
  const dirs = fs.readdirSync(path.join(PKG, 'skills')).sort();
  assert.deepEqual(dirs, [...SKILL_IDS].sort());
  for (const id of SKILL_IDS) {
    const text = fs.readFileSync(path.join(PKG, 'skills', id, 'SKILL.md'), 'utf8');
    const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(fm, `${id} has frontmatter`);
    const keys = fm[1].split('\n').map((line) => line.match(/^([A-Za-z_-]+):/)?.[1]).filter(Boolean);
    assert.deepEqual(keys.sort(), ['description', 'name'], `${id} frontmatter keys`);
    assert.match(fm[1], new RegExp(`^name: ${id}$`, 'm'));
  }
});

test('primary skills carry stop conditions and the exact next-action footer; meta skills do not require one', () => {
  for (const id of ['alcs-ask', 'alcs-plan', 'alcs-build']) {
    const text = fs.readFileSync(path.join(PKG, 'skills', id, 'SKILL.md'), 'utf8');
    assert.match(text, /^## Stop conditions$/m, `${id} stop conditions`);
    assert.match(text, /Treat this paragraph as a hard rule; no runtime enforces it for you\./, `${id} hard-rule sentence`);
    assert.match(text, /^👉 \*\*Next action:\*\* <one specific step/m, `${id} footer shape`);
  }
  const ask = fs.readFileSync(path.join(PKG, 'skills', 'alcs-ask', 'SKILL.md'), 'utf8');
  assert.match(ask, /Never write implementation code/);
  const plan = fs.readFileSync(path.join(PKG, 'skills', 'alcs-plan', 'SKILL.md'), 'utf8');
  assert.match(plan, /Never implement application code/);
  assert.match(plan, /alcs-build/);
  const build = fs.readFileSync(path.join(PKG, 'skills', 'alcs-build', 'SKILL.md'), 'utf8');
  assert.match(build, /Never silently expand scope/);
});

test('package ships 5 record templates and 2 adapter templates', () => {
  assert.deepEqual(fs.readdirSync(path.join(PKG, 'templates')).filter((x) => x.endsWith('.md')).sort(),
    ['intent.md', 'log.md', 'prd.md', 'roadmap.md', 'ticket.md']);
  assert.deepEqual(fs.readdirSync(path.join(PKG, 'templates', 'adapters')).sort(), ['omp.md', 'opencode.md']);
});

test('init creates .alc layout and both adapter notes without touching runtime config or skills', (t) => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.project, 'opencode.json'), '{"user":true}\n');
  const result = run(f.project, 'init');
  assert.equal(result.status, 0, result.stderr);
  assert.ok(fs.existsSync(path.join(alc(f.project), 'config.md')));
  assert.ok(fs.statSync(path.join(alc(f.project), 'tickets')).isDirectory());
  assert.ok(fs.statSync(path.join(alc(f.project), 'archive')).isDirectory());
  assert.ok(fs.existsSync(path.join(alc(f.project), 'adapters', 'opencode.md')));
  assert.ok(fs.existsSync(path.join(alc(f.project), 'adapters', 'omp.md')));
  assert.equal(fs.existsSync(path.join(f.project, '.opencode')), false, 'init must not write OpenCode assets');
  assert.equal(fs.existsSync(path.join(f.project, '.omp')), false, 'init must not write OMP assets');
  assert.equal(fs.readFileSync(path.join(f.project, 'opencode.json'), 'utf8'), '{"user":true}\n');
});

test('re-init preserves config.md and ticket state with no duplicate registry entries', (t) => {
  const f = fixture(t);
  assert.equal(run(f.project, 'init').status, 0);
  fs.appendFileSync(path.join(alc(f.project), 'config.md'), '- Note: user edit\n');
  assert.equal(run(f.project, 'ticket', 'create', 'Keep state').status, 0);
  const again = run(f.project, 'init');
  assert.equal(again.status, 0, again.stderr);
  assert.doesNotMatch(again.stdout, /data item/);
  assert.match(fs.readFileSync(path.join(alc(f.project), 'config.md'), 'utf8'), /user edit/);
  assert.equal(registry(f.project).tickets.length, 1);
  assert.equal(ticketFolders(f.project).length, 1);
});

test('init keeps a differing adapter as a conflict; --force backs it up first', (t) => {
  const f = fixture(t);
  assert.equal(run(f.project, 'init').status, 0);
  const adapter = path.join(alc(f.project), 'adapters', 'omp.md');
  fs.appendFileSync(adapter, '\nuser change\n');
  const kept = run(f.project, 'init');
  assert.match(kept.stdout, /Adapter conflicts: omp\.md/);
  assert.match(fs.readFileSync(adapter, 'utf8'), /user change/);
  const forced = run(f.project, 'init', '--force');
  assert.equal(forced.status, 0, forced.stderr);
  assert.doesNotMatch(fs.readFileSync(adapter, 'utf8'), /user change/);
  const backups = path.join(alc(f.project), 'backups');
  assert.ok(fs.readdirSync(backups).some((x) => x.endsWith('adapters_omp.md')));
});

test('install-skills copies the 9 skills to an explicit destination and writes the generic manifest', (t) => {
  const f = fixture(t);
  assert.equal(run(f.project, 'init').status, 0);
  const result = run(f.project, 'install-skills', '--to', f.dest);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(fs.readdirSync(f.dest).sort(), [...SKILL_IDS].sort());
  for (const id of SKILL_IDS) assert.ok(fs.existsSync(path.join(f.dest, id, 'SKILL.md')), id);
  const manifest = JSON.parse(fs.readFileSync(path.join(alc(f.project), 'managed-skills.json'), 'utf8'));
  assert.equal(manifest.destination, f.dest);
  assert.equal(Object.keys(manifest.files).length, 9);
  assert.equal(fs.existsSync(path.join(alc(f.project), 'managed-files.json')), false, 'legacy manifest must not be written');
  const again = run(f.project, 'install-skills', '--to', f.dest);
  assert.match(again.stdout, /0 written, 9 unchanged, 0 conflict/);
});

test('install-skills keeps a differing skill as a conflict; --force backs it up before replacing', (t) => {
  const f = fixture(t);
  assert.equal(run(f.project, 'init').status, 0);
  assert.equal(run(f.project, 'install-skills', '--to', f.dest).status, 0);
  const target = path.join(f.dest, 'alcs-ask', 'SKILL.md');
  fs.appendFileSync(target, '\nuser change\n');
  const kept = run(f.project, 'install-skills', '--to', f.dest);
  assert.match(kept.stdout, /Conflicts: alcs-ask\/SKILL\.md/);
  assert.match(fs.readFileSync(target, 'utf8'), /user change/);
  const forced = run(f.project, 'install-skills', '--to', f.dest, '--force');
  assert.equal(forced.status, 0, forced.stderr);
  assert.doesNotMatch(fs.readFileSync(target, 'utf8'), /user change/);
  assert.ok(fs.readdirSync(path.join(alc(f.project), 'backups')).some((x) => x.endsWith('alcs-ask_SKILL.md')));
});

test('install-skills refuses symlinks inside the destination tree', (t) => {
  const f = fixture(t);
  assert.equal(run(f.project, 'init').status, 0);
  const outside = path.join(f.root, 'outside');
  fs.mkdirSync(outside);
  fs.mkdirSync(f.dest);
  fs.symlinkSync(outside, path.join(f.dest, 'alcs-ask'), 'dir');
  const result = run(f.project, 'install-skills', '--to', f.dest);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Refusing symlink/);
  assert.equal(fs.readdirSync(outside).length, 0);
});

test('uninstall requires confirmation, removes only unchanged skill files, and preserves .alc data', (t) => {
  const f = fixture(t);
  assert.equal(run(f.project, 'init').status, 0);
  assert.equal(run(f.project, 'install-skills', '--to', f.dest).status, 0);
  assert.equal(run(f.project, 'ticket', 'create', 'Keep my data').status, 0);
  const edited = path.join(f.dest, 'alcs-ask', 'SKILL.md');
  fs.appendFileSync(edited, '\nkeep me\n');
  assert.notEqual(run(f.project, 'uninstall', '--to', f.dest).status, 0);
  const result = run(f.project, 'uninstall', '--yes');
  assert.equal(result.status, 0, result.stderr);
  assert.ok(fs.existsSync(edited), 'modified skill must survive');
  assert.equal(fs.existsSync(path.join(f.dest, 'alcs-plan', 'SKILL.md')), false);
  assert.ok(fs.existsSync(path.join(alc(f.project), 'config.md')));
  assert.equal(ticketFolders(f.project).length, 1, '.alc ticket data must survive uninstall');
});

test('ticket create builds a TK folder from templates and a valid registry index', (t) => {
  const f = fixture(t);
  assert.equal(run(f.project, 'init').status, 0);
  const result = run(f.project, 'ticket', 'create', 'Improve login security');
  assert.equal(result.status, 0, result.stderr);
  const names = ticketFolders(f.project);
  assert.equal(names.length, 1);
  assert.match(names[0], /^TK-\d{8}-\d{6}-[a-z0-9]{4}-improve-login-security--draft$/);
  const dir = path.join(alc(f.project), 'tickets', names[0]);
  for (const item of ['ticket.md', 'roadmap.md', 'log.md']) assert.ok(fs.existsSync(path.join(dir, item)), item);
  assert.ok(fs.statSync(path.join(dir, 'references')).isDirectory());
  assert.ok(fs.statSync(path.join(dir, 'tasks')).isDirectory());
  const reg = registry(f.project);
  assert.equal(reg.tickets.length, 1);
  assert.equal(Object.hasOwn(reg.tickets[0], 'tasks'), false, 'registry is a ticket index only');
});

test('ticket set gates doing/done behind --yes; required roadmap items block completion', (t) => {
  const f = fixture(t);
  assert.equal(run(f.project, 'init').status, 0);
  assert.equal(run(f.project, 'ticket', 'create', 'Ship feature').status, 0);
  const id = firstTicketId(f.project);
  assert.match(run(f.project, 'ticket', 'set', id, 'doing').stderr, /explicit approval/);
  assert.equal(run(f.project, 'ticket', 'set', id, 'doing', '--yes').status, 0);
  assert.match(ticketFolders(f.project)[0], /--doing$/);
  const gate = run(f.project, 'task', 'create', id, 'Required work');
  assert.match(gate.stderr, /explicit user approval/);
  assert.equal(run(f.project, 'task', 'create', id, 'Required work', '--yes').status, 0);
  const dir = path.join(alc(f.project), 'tickets', ticketFolders(f.project)[0]);
  const taskDir = path.join(dir, 'tasks', 'TASK-001-required-work');
  assert.doesNotMatch(fs.readFileSync(path.join(taskDir, 'prd.md'), 'utf8'), /Status:/);
  const roadmapFile = path.join(dir, 'roadmap.md');
  assert.match(fs.readFileSync(roadmapFile, 'utf8'), /\| TASK-001 \| Required work \| normal \| required \| draft \|/);
  const blocked = run(f.project, 'ticket', 'set', id, 'done', '--yes');
  assert.notEqual(blocked.status, 0);
  assert.match(blocked.stderr, /TASK-001 \(draft\)/);
  const roadmap = fs.readFileSync(roadmapFile, 'utf8');
  fs.writeFileSync(roadmapFile, roadmap.replace('| required | draft |', '| required | done |'));
  assert.equal(run(f.project, 'ticket', 'set', id, 'done', '--yes').status, 0);
  assert.match(ticketFolders(f.project)[0], /--done$/);
  assert.equal(registry(f.project).tickets[0].status, 'done');
});

test('registry self-heals from the filesystem and ambiguous duplicates are reported', (t) => {
  const f = fixture(t);
  assert.equal(run(f.project, 'init').status, 0);
  assert.equal(run(f.project, 'ticket', 'create', 'Heal me').status, 0);
  const id = firstTicketId(f.project);
  assert.equal(run(f.project, 'ticket', 'set', id, 'doing', '--yes').status, 0);
  const regFile = path.join(alc(f.project), 'tickets', 'registry.json');
  const reg = JSON.parse(fs.readFileSync(regFile, 'utf8'));
  reg.tickets[0].status = 'draft';
  fs.writeFileSync(regFile, JSON.stringify(reg, null, 2));
  const healed = run(f.project, 'ticket', 'list');
  assert.match(healed.stdout, /registry\.json re-synced from ticket folders/);
  assert.equal(registry(f.project).tickets[0].status, 'doing');
  const folder = ticketFolders(f.project)[0];
  fs.cpSync(path.join(alc(f.project), 'tickets', folder), path.join(alc(f.project), 'archive', folder), { recursive: true });
  const ambiguous = run(f.project, 'ticket', 'list');
  assert.notEqual(ambiguous.status, 0);
  assert.match(ambiguous.stderr, /Ambiguous ticket ID/);
});

test('archive moves the folder to .alc/archive and delete requires confirmation', (t) => {
  const f = fixture(t);
  assert.equal(run(f.project, 'init').status, 0);
  assert.equal(run(f.project, 'ticket', 'create', 'Archive me').status, 0);
  const id = firstTicketId(f.project);
  assert.equal(run(f.project, 'ticket', 'archive', id).status, 0);
  assert.deepEqual(ticketFolders(f.project), []);
  assert.match(run(f.project, 'ticket', 'list').stdout, /\[archived\]/);
  const refused = run(f.project, 'ticket', 'delete', id);
  assert.match(refused.stderr, /explicit confirmation/);
  assert.equal(run(f.project, 'ticket', 'delete', id, '--yes').status, 0);
  assert.deepEqual(ticketFolders(f.project, 'archive'), []);
});

test('help and unknown command handling', (t) => {
  const f = fixture(t);
  const help = run(f.project, 'help');
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /install-skills/);
  assert.match(help.stdout, /ticket: create <title>/);
  assert.match(help.stdout, /task: create <ticket-id>/);
  const bad = run(f.project, 'bogus');
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /Unknown command: bogus/);
});

test("install-skills --global without --to installs to the OpenCode and OMP global skill directories", (t) => {
  const f = fixture(t);
  const home = path.join(f.root, "home");
  fs.mkdirSync(home);
  const saved = { OMP_PROFILE: process.env.OMP_PROFILE, PI_PROFILE: process.env.PI_PROFILE, PI_CODING_AGENT_DIR: process.env.PI_CODING_AGENT_DIR };
  delete process.env.OMP_PROFILE; delete process.env.PI_PROFILE; delete process.env.PI_CODING_AGENT_DIR;
  try {
    const result = run(f.project, "install-skills", "--global", "--home", home);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /global opencode/);
    assert.match(result.stdout, /global omp/);
    assert.deepEqual(fs.readdirSync(path.join(home, ".config", "opencode", "skills")).sort(), [...SKILL_IDS].sort());
    assert.deepEqual(fs.readdirSync(path.join(home, ".omp", "agent", "skills")).sort(), [...SKILL_IDS].sort());
    assert.ok(fs.existsSync(path.join(home, ".alc", "managed-skills-global-opencode.json")));
    assert.ok(fs.existsSync(path.join(home, ".alc", "managed-skills-global-omp.json")));
    assert.equal(fs.existsSync(path.join(f.project, ".alc")), false, "global install must not create project .alc/");
  } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
});

test("install-skills --global --to installs to the given destination only", (t) => {
  const f = fixture(t);
  const home = path.join(f.root, "home");
  fs.mkdirSync(home);
  const result = run(f.project, "install-skills", "--global", "--to", f.dest, "--home", home);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(fs.readdirSync(f.dest).sort(), [...SKILL_IDS].sort());
  assert.equal(fs.existsSync(path.join(home, ".config", "opencode", "skills")), false, "--to must not also write default targets");
  assert.ok(fs.existsSync(path.join(home, ".alc", "managed-skills-global-custom.json")));
});

test("install-skills without --global or --to is rejected", (t) => {
  const f = fixture(t);
  const result = run(f.project, "install-skills");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Usage: alc install-skills/);
});

test("status and uninstall --global act on each global manifest and keep modified files", (t) => {
  const f = fixture(t);
  const home = path.join(f.root, "home");
  fs.mkdirSync(home);
  assert.equal(run(f.project, "install-skills", "--global", "--home", home).status, 0);
  const status = run(f.project, "status", "--global", "--home", home);
  assert.match(status.stdout, /global opencode .*: 9 unchanged managed, 0 modified, 0 missing/);
  const edited = path.join(home, ".config", "opencode", "skills", "alcs-ask", "SKILL.md");
  fs.appendFileSync(edited, "\nuser change\n");
  assert.notEqual(run(f.project, "uninstall", "--global", "--home", home).status, 0, "uninstall needs --yes");
  const result = run(f.project, "uninstall", "--global", "--home", home, "--yes");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /global opencode: removed 8 unchanged ALC skill file\(s\); kept 1 modified file\(s\)/);
  assert.ok(fs.existsSync(edited), "modified skill survives");
  assert.equal(fs.existsSync(path.join(home, ".alc", "managed-skills-global-omp.json")), false);
});

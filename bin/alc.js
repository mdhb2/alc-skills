#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const VERSION = '0.1.0';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS = path.join(ROOT, 'skills');
const TEMPLATES = path.join(ROOT, 'templates');
const ADAPTERS = path.join(TEMPLATES, 'adapters');
const TICKET_STATUS = ['draft', 'doing', 'done'];
const TASK_REQUIREMENTS = ['required', 'optional'];
const TASK_PRIORITIES = ['low', 'normal', 'high'];
// Folder name is the source of truth for ticket status (PRD §10.2).
const TICKET_DIR_RE = /^(TK-\d{8}-\d{6}-[a-z0-9]{4})-(.+)--(draft|doing|done)$/;
const MANIFEST_NAME = 'managed-skills.json';
const BOOLEAN_FLAGS = new Set(['--force', '--yes', '--global']);

// Skills are discovered from the folder tree; the folder is the index (PRD §5).
function skillFiles() {
  return fs.readdirSync(SKILLS).sort().flatMap((name) => {
    const file = path.join(SKILLS, name, 'SKILL.md');
    return fs.existsSync(file) ? [[name, file]] : [];
  });
}

export function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function parseArgs(args) {
  const positional = [];
  const options = {};
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (BOOLEAN_FLAGS.has(arg)) options[arg.slice(2)] = true;
    else if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const value = args[i + 1];
      if (!value || value.startsWith('--')) throw new Error(`Option ${arg} requires a value`);
      options[key] = value;
      i += 1;
    } else positional.push(arg);
  }
  return { positional, options };
}

function mkdir(file) { fs.mkdirSync(path.dirname(file), { recursive: true }); }
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return fallback; throw new Error(`Cannot read ${file}: ${e.message}`); }
}
function writeJson(file, value) {
  mkdir(file);
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temp, file);
}
function isWithin(base, candidate) {
  const rel = path.relative(base, candidate);
  return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
}
// Rejects traversal and any symlink component inside the managed tree (PRD §9.2).
function safeDestination(base, relative) {
  const resolved = path.resolve(base, relative);
  if (!isWithin(base, resolved)) throw new Error(`Unsafe managed path: ${relative}`);
  const rel = path.relative(base, resolved);
  let cursor = base;
  for (const part of rel ? rel.split(path.sep) : []) {
    cursor = path.join(cursor, part);
    try {
      if (fs.lstatSync(cursor).isSymbolicLink()) throw new Error(`Refusing symlink in managed path: ${cursor}`);
    } catch (e) {
      if (e.code === 'ENOENT') break;
      throw e;
    }
  }
  return resolved;
}
function ensureDir(file) { fs.mkdirSync(file, { recursive: true }); }

function projectPaths(project) {
  const alc = path.join(project, '.alc');
  return { alc, manifest: path.join(alc, MANIFEST_NAME), backups: path.join(alc, 'backups') };
}


// Writes skill files into destination; same-content is unchanged, differing
// content is kept unless --force, which backs it up first (PRD §9.2).
function installSkills({ destination, force, backupBase, manifestPath }) {
  const previous = readJson(manifestPath, { files: {} });
  const nextFiles = {};
  const result = { written: [], unchanged: [], conflicts: [] };
  for (const [id, source] of skillFiles()) {
    const relative = `${id}/SKILL.md`;
    const target = safeDestination(destination, relative);
    const wanted = fs.readFileSync(source);
    const desiredHash = sha256(wanted);
    if (fs.existsSync(target)) {
      const currentHash = sha256(fs.readFileSync(target));
      if (currentHash === desiredHash) {
        nextFiles[relative] = desiredHash;
        result.unchanged.push(relative);
        continue;
      }
      if (!force) {
        result.conflicts.push(relative);
        if (previous.files?.[relative]) nextFiles[relative] = previous.files[relative];
        continue;
      }
      const backup = path.join(backupBase, `${Date.now()}-${relative.replaceAll('/', '_')}`);
      mkdir(backup);
      fs.copyFileSync(target, backup, fs.constants.COPYFILE_EXCL);
    }
    mkdir(target);
    fs.writeFileSync(target, wanted, { mode: 0o644 });
    nextFiles[relative] = desiredHash;
    result.written.push(relative);
  }
  writeJson(manifestPath, { version: VERSION, destination, files: nextFiles, updatedAt: new Date().toISOString() });
  return result;
}

const ADAPTER_FILES = ['opencode.md', 'omp.md'];

// Adapter notes are per-project, non-normative, and written from built-in templates.
// Overwrite only identical files, or differing files under --force with a backup.
function writeAdapters(project, force) {
  const adapterDir = path.join(project, '.alc', 'adapters');
  ensureDir(adapterDir);
  const result = { written: [], unchanged: [], conflicts: [] };
  for (const name of ADAPTER_FILES) {
    const target = safeDestination(adapterDir, name);
    const wanted = fs.readFileSync(path.join(ADAPTERS, name));
    if (fs.existsSync(target)) {
      if (sha256(fs.readFileSync(target)) === sha256(wanted)) { result.unchanged.push(name); continue; }
      if (!force) { result.conflicts.push(name); continue; }
      const backup = path.join(project, '.alc', 'backups', `${Date.now()}-adapters_${name}`);
      mkdir(backup);
      fs.copyFileSync(target, backup, fs.constants.COPYFILE_EXCL);
    }
    fs.writeFileSync(target, wanted, { mode: 0o644 });
    result.written.push(name);
  }
  return result;
}

// Timestamps use local time so folder names match the user's clock.
// Date.now() is used so tests can pin time deterministically.
function timestampParts(date = new Date(Date.now())) {
  const pad = (n, width = 2) => String(n).padStart(width, '0');
  return {
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    stamp: `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`,
  };
}

function slugify(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'ticket';
}

function renderTemplate(name, vars) {
  const source = fs.readFileSync(path.join(TEMPLATES, name), 'utf8');
  return Object.entries(vars).reduce((text, [key, value]) => text.replaceAll(`{{${key}}}`, value), source);
}

// PRD §8.2: ensure .alc/ layout and adapter notes; config.md is user-owned and created once.
// Skills are not installed here: copying them is manual or via install-skills (PRD §9).
function initProject(project, force) {
  const p = projectPaths(project);
  for (const dir of ["tickets", "archive"]) ensureDir(path.join(p.alc, dir));
  const adapters = writeAdapters(project, force);
  const dataResults = [];
  const configFile = path.join(p.alc, "config.md");
  if (!fs.existsSync(configFile)) {
    fs.writeFileSync(configFile, [
      "# ALC project config",
      "",
      `- Project: ${path.basename(project)}`,
      `- Initialized: ${timestampParts().date}`,
      `- ALC version: ${VERSION}`,
      "",
    ].join("\n"), { mode: 0o644 });
    dataResults.push({ created: ".alc/config.md" });
  }
  return { adapters, dataResults };
}

function describe(label, r) {
  const conflicts = r.adapters.conflicts.length;
  console.log(`${label}: adapters ${r.adapters.written.length} written, ${r.adapters.unchanged.length} current, ${conflicts} conflict(s) kept${r.dataResults.length ? `, ${r.dataResults.length} data item(s) initialized` : ""}.`);
  if (conflicts) console.log(`  Adapter conflicts: ${r.adapters.conflicts.join(", ")}. Review them; rerun with --force to back up and replace.`);
}

function commandInit(opts) {
  const project = path.resolve(opts.project || process.cwd());
  if (!fs.existsSync(project) || !fs.statSync(project).isDirectory()) throw new Error(`Project directory does not exist: ${project}`);
  describe('init', initProject(project, Boolean(opts.force)));
  console.log(`ALC ${VERSION} init complete.`);
}

function requireInit(project) {
  if (!fs.existsSync(path.join(project, '.alc', 'config.md'))) throw new Error('ALC is not initialized in this project. Run alc init first.');
}
function ticketsRoot(project) { return path.join(project, '.alc', 'tickets'); }
function archiveRoot(project) { return path.join(project, '.alc', 'archive'); }
function registryFile(project) { return path.join(ticketsRoot(project), 'registry.json'); }

// Filesystem first (PRD §10.5): ticket folders in tickets/ and archive/ are the source of truth.
function scanTicketFolders(project) {
  const found = [];
  for (const [root, archived] of [[ticketsRoot(project), false], [archiveRoot(project), true]]) {
    if (!fs.existsSync(root)) continue;
    for (const name of fs.readdirSync(root)) {
      const dir = path.join(root, name);
      let stat; try { stat = fs.lstatSync(dir); } catch { continue; }
      if (!stat.isDirectory()) continue;
      const match = name.match(TICKET_DIR_RE);
      if (!match) continue;
      found.push({ id: match[1], slug: match[2], status: match[3], archived, dir, name });
    }
  }
  return found;
}

function ticketTitle(entry) {
  const file = path.join(entry.dir, 'ticket.md');
  if (fs.existsSync(file)) {
    const heading = fs.readFileSync(file, 'utf8').match(/^#\s+TK-\S+\s+—\s+(.+)$/m);
    if (heading) return heading[1].trim();
  }
  return entry.slug.replaceAll('-', ' ');
}

// Rebuild the registry index from folders. Repairs only when unambiguous and
// non-destructive (the index is never the source of ticket state).
function syncRegistry(project) {
  const folders = scanTicketFolders(project);
  const seen = new Map();
  for (const entry of folders) {
    if (seen.has(entry.id)) {
      throw new Error(`Ambiguous ticket ID ${entry.id}: folders "${seen.get(entry.id)}" and "${entry.dir}" both exist. Move one manually, then retry.`);
    }
    seen.set(entry.id, entry.name);
  }
  const tickets = folders.sort((a, b) => (a.id < b.id ? -1 : 1)).map((entry) => {
    const m = entry.id.match(/^TK-(\d{8})-(\d{6})-([a-z0-9]{4})$/);
    return {
      id: entry.id, timestamp: `${m[1]}-${m[2]}`, suffix: m[3], slug: entry.slug,
      title: ticketTitle(entry), status: entry.status, archived: entry.archived,
    };
  });
  const file = registryFile(project);
  const previous = readJson(file, null);
  const next = { version: VERSION, tickets };
  const changed = !previous || JSON.stringify(previous) !== JSON.stringify(next);
  if (changed) writeJson(file, next);
  return { tickets, action: !previous ? 'created' : changed ? 'repaired' : 'unchanged' };
}

function findTicket(project, id) {
  const found = scanTicketFolders(project).filter((entry) => entry.id === id);
  if (!found.length) throw new Error(`Ticket not found: ${id}`);
  if (found.length > 1) throw new Error(`Ambiguous ticket ID ${id}: it exists in both tickets/ and archive/. Move one folder manually, then retry.`);
  return found[0];
}

// Roadmap rows are the only place task status lives (PRD §10.3).
function roadmapTasks(file) {
  if (!fs.existsSync(file)) return [];
  const tasks = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\|\s*(TASK-\d{3})\s*\|([^|]*)\|([^|]*)\|\s*(required|optional)\s*\|\s*(draft|ready|doing|blocked|done|cancelled)\s*\|/i);
    if (m) tasks.push({ id: m[1], name: m[2].trim(), requirement: m[4].toLowerCase(), status: m[5].toLowerCase() });
  }
  return tasks;
}

function appendRoadmapRow(file, row) {
  if (!fs.existsSync(file)) return false;
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  let index = -1;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (/^\|\s*TASK-\d{3}\s*\|/.test(lines[i])) { index = i; break; }
  }
  if (index >= 0) lines.splice(index + 1, 0, row);
  else {
    const separator = lines.findIndex((line) => /^\|(\s*:?-{3,}:?\s*\|)+\s*$/.test(line.trim()));
    if (separator < 0) return false;
    lines.splice(separator + 1, 0, row);
  }
  fs.writeFileSync(file, lines.join('\n'));
  return true;
}

function usageTask() {
  return 'Usage: alc task create <ticket-id> <name> --yes [--requirement required|optional] [--priority low|normal|high]';
}

function ticketCommand(args, opts, project) {
  const [sub, ...rest] = args;
  requireInit(project);
  if (sub === 'create') {
    const title = rest.join(' ').trim();
    if (!title) throw new Error('Usage: alc ticket create <title> [--type feature|bug|chore|spike]');
    const type = opts.type || 'feature';
    if (!['feature', 'bug', 'chore', 'spike'].includes(type)) throw new Error(`Invalid ticket type: ${type}`);
    ensureDir(ticketsRoot(project));
    const { date, stamp } = timestampParts();
    const slug = slugify(title);
    let dir = null; let id = null;
    // Deterministic suffix per timestamp/title with a collision guard.
    for (let attempt = 0; attempt < 64 && !dir; attempt += 1) {
      const suffix = sha256(`${Date.now()}|${title}|${attempt}`).slice(0, 4);
      const candidateId = `TK-${stamp}-${suffix}`;
      const candidate = path.join(ticketsRoot(project), `${candidateId}-${slug}--draft`);
      if (!fs.existsSync(candidate)) { dir = candidate; id = candidateId; }
    }
    if (!dir) throw new Error('Could not generate a unique ticket ID; retry.');
    ensureDir(dir);
    fs.mkdirSync(path.join(dir, 'references'));
    fs.mkdirSync(path.join(dir, 'tasks'));
    fs.writeFileSync(path.join(dir, 'ticket.md'), renderTemplate('ticket.md', { id, title, type, date, status: 'draft' }));
    fs.writeFileSync(path.join(dir, 'roadmap.md'), renderTemplate('roadmap.md', { id, title, date }));
    fs.writeFileSync(path.join(dir, 'log.md'), renderTemplate('log.md', { date }));
    syncRegistry(project);
    console.log(`Created ${path.relative(project, dir)}`);
  } else if (sub === 'list') {
    const { tickets, action } = syncRegistry(project);
    if (action === 'repaired') console.log('registry.json re-synced from ticket folders.');
    for (const ticket of tickets) {
      if (opts.status && ticket.status !== opts.status) continue;
      console.log(`${ticket.id}  ${ticket.status.padEnd(6)} ${ticket.archived ? '[archived] ' : ''}${ticket.title}`);
    }
  } else if (sub === 'show') {
    const id = rest[0];
    if (!id) throw new Error('Usage: alc ticket show <ID>');
    syncRegistry(project);
    const entry = findTicket(project, id);
    const file = path.join(entry.dir, 'ticket.md');
    if (!fs.existsSync(file)) throw new Error(`ticket.md missing for ${id}: ${path.relative(project, file)}`);
    console.log(fs.readFileSync(file, 'utf8'));
  } else if (sub === 'set') {
    const [id, state] = rest;
    if (!id || !TICKET_STATUS.includes(state)) throw new Error(`Usage: alc ticket set <ID> <${TICKET_STATUS.join('|')}> [--yes]`);
    if (state !== 'draft' && !opts.yes) throw new Error(`Set to ${state} only after the user grants explicit approval; pass --yes to record that approval.`);
    const entry = findTicket(project, id);
    if (state === 'done') {
      const blocking = roadmapTasks(path.join(entry.dir, 'roadmap.md'))
        .filter((task) => task.requirement === 'required' && task.status !== 'done');
      if (blocking.length) {
        throw new Error(`Ticket completion requires every required roadmap item to be done. Outstanding: ${blocking.map((task) => `${task.id} (${task.status})`).join(', ')}.`);
      }
    }
    if (entry.status !== state) {
      const target = path.join(path.dirname(entry.dir), `${entry.id}-${entry.slug}--${state}`);
      fs.renameSync(entry.dir, target);
      const ticketFile = path.join(target, 'ticket.md');
      if (fs.existsSync(ticketFile)) {
        const body = fs.readFileSync(ticketFile, 'utf8');
        if (/^- Status: .+$/m.test(body)) fs.writeFileSync(ticketFile, body.replace(/^- Status: .+$/m, `- Status: ${state}`));
      }
      syncRegistry(project);
    }
    console.log(`${id}: ${state}`);
  } else if (sub === 'archive') {
    const id = rest[0];
    if (!id) throw new Error('Usage: alc ticket archive <ID>');
    const entry = findTicket(project, id);
    if (entry.archived) { console.log(`${id} is already archived.`); return; }
    ensureDir(archiveRoot(project));
    fs.renameSync(entry.dir, path.join(archiveRoot(project), entry.name));
    syncRegistry(project);
    console.log(`Archived ${id}`);
  } else if (sub === 'delete') {
    const id = rest[0];
    if (!id) throw new Error('Usage: alc ticket delete <ID> --yes');
    if (!opts.yes) throw new Error('Ticket deletion requires explicit confirmation: add --yes. Prefer archive to retain history.');
    const entry = findTicket(project, id);
    fs.rmSync(entry.dir, { recursive: true, force: false });
    syncRegistry(project);
    console.log(`Deleted ${id}`);
  } else throw new Error('Usage: alc ticket <create|list|show|set|archive|delete>');
}

function taskCommand(args, opts, project) {
  const [sub, ...rest] = args;
  requireInit(project);
  if (sub !== 'create') throw new Error(usageTask());
  const [ticketId, ...nameParts] = rest;
  const name = nameParts.join(' ').trim();
  if (!ticketId || !name) throw new Error(usageTask());
  if (!opts.yes) throw new Error('Task folder creation requires explicit user approval; pass --yes to record that approval.');
  const requirement = opts.requirement || 'required';
  const priority = opts.priority || 'normal';
  if (!TASK_REQUIREMENTS.includes(requirement)) throw new Error(`Invalid requirement: ${requirement}. Use required or optional.`);
  if (!TASK_PRIORITIES.includes(priority)) throw new Error(`Invalid priority: ${priority}. Use low, normal, or high.`);
  const entry = findTicket(project, ticketId);
  const tasksDir = path.join(entry.dir, 'tasks');
  ensureDir(tasksDir);
  let highest = 0;
  for (const existing of fs.readdirSync(tasksDir)) {
    const m = existing.match(/^TASK-(\d{3})-/);
    if (m) highest = Math.max(highest, Number(m[1]));
  }
  const task = `TASK-${String(highest + 1).padStart(3, '0')}`;
  const dir = path.join(tasksDir, `${task}-${slugify(name)}`);
  if (fs.existsSync(dir)) throw new Error(`Task folder already exists: ${path.relative(project, dir)}`);
  fs.mkdirSync(path.join(dir, 'references'), { recursive: true });
  const { date } = timestampParts();
  fs.writeFileSync(path.join(dir, 'prd.md'), renderTemplate('prd.md', { task, ticket: entry.id, title: name, date }));
  fs.writeFileSync(path.join(dir, 'intent.md'), renderTemplate('intent.md', { task, ticket: entry.id, title: name, date }));
  const appended = appendRoadmapRow(path.join(entry.dir, 'roadmap.md'), `| ${task} | ${name} | ${priority} | ${requirement} | draft | |`);
  syncRegistry(project);
  console.log(`Created ${path.relative(project, dir)}`);
  if (!appended) console.log('  roadmap.md has no task table; add a roadmap row for this task manually.');
}


// OMP resolves its user agent directory from a named profile, then PI_CODING_AGENT_DIR;
// an explicit --home stays literal (docs/OMP-COMPATIBILITY.md).
function ompAgentDir(home, homeExplicit) {
  if (homeExplicit) return path.join(home, '.omp', 'agent');
  const profile = (process.env.OMP_PROFILE || process.env.PI_PROFILE || '').trim();
  if (profile && profile !== 'default') return path.join(home, '.omp', 'profiles', profile, 'agent');
  const configured = (process.env.PI_CODING_AGENT_DIR || '').trim();
  if (configured) return path.resolve(configured);
  return path.join(home, '.omp', 'agent');
}

// Global targets: --to gives one explicit destination for any other agent; without it,
// the two runtimes whose global skill directories are verified. Manifests and backups
// live under the user's home, never in a project.
function globalTargets(opts) {
  const home = path.resolve(opts.home || os.homedir());
  const alcHome = path.join(home, '.alc');
  const backups = path.join(alcHome, 'backups');
  const manifest = (name) => path.join(alcHome, `managed-skills-global-${name}.json`);
  if (opts.to) return [{ name: 'custom', destination: path.resolve(opts.to), manifest: manifest('custom'), backups }];
  return [
    { name: 'opencode', destination: path.join(home, '.config', 'opencode', 'skills'), manifest: manifest('opencode'), backups },
    { name: 'omp', destination: path.join(ompAgentDir(home, Boolean(opts.home)), 'skills'), manifest: manifest('omp'), backups },
  ];
}

function installSkillsCommand(opts) {
  if (opts.global) {
    for (const target of globalTargets(opts)) {
      ensureDir(path.dirname(target.manifest));
      const r = installSkills({ destination: target.destination, force: Boolean(opts.force), backupBase: target.backups, manifestPath: target.manifest });
      console.log(`install-skills (global ${target.name}) ${target.destination}: ${r.written.length} written, ${r.unchanged.length} unchanged, ${r.conflicts.length} conflict(s) kept.`);
      if (r.conflicts.length) console.log(`  Conflicts: ${r.conflicts.join(', ')}. Review them; rerun with --force to back up and replace.`);
    }
    return;
  }
  if (!opts.to) throw new Error('Usage: alc install-skills --to <DIR> [--force] [--project DIR], or alc install-skills --global [--to DIR] [--force]');
  const destination = path.resolve(opts.to);
  const project = path.resolve(opts.project || process.cwd());
  if (!fs.existsSync(project) || !fs.statSync(project).isDirectory()) throw new Error(`Project directory does not exist: ${project}`);
  const p = projectPaths(project);
  ensureDir(p.alc);
  ensureDir(destination);
  const r = installSkills({ destination, force: Boolean(opts.force), backupBase: p.backups, manifestPath: p.manifest });
  console.log(`install-skills ${destination}: ${r.written.length} written, ${r.unchanged.length} unchanged, ${r.conflicts.length} conflict(s) kept.`);
  if (r.conflicts.length) console.log(`  Conflicts: ${r.conflicts.join(', ')}. Review them; rerun with --force to back up and replace.`);
}

function manifestStatus(label, manifestPath) {
  const manifest = readJson(manifestPath, null);
  if (!manifest) { console.log(`${label}: no ALC manifest.`); return; }
  let managed = 0; let modified = 0; let missing = 0;
  for (const [rel, hash] of Object.entries(manifest.files || {})) {
    const f = safeDestination(manifest.destination, rel);
    if (!fs.existsSync(f)) missing += 1;
    else if (sha256(fs.readFileSync(f)) !== hash) modified += 1;
    else managed += 1;
  }
  console.log(`${label} (${manifest.destination}): ${managed} unchanged managed, ${modified} modified, ${missing} missing.`);
}

// PRD §9: status reports only the ALC manifests; no runtime is assumed beyond the global targets.
function status(project, opts = {}) {
  if (opts.global) {
    for (const target of globalTargets(opts)) manifestStatus(`global ${target.name}`, target.manifest);
    return;
  }
  manifestStatus('project skills', projectPaths(project).manifest);
  const p = projectPaths(project);
  console.log(`Project data: ${fs.existsSync(p.alc) ? p.alc : 'not initialized'}`);
}

// Removes only files whose current hash matches the manifest; .alc data survives (PRD §9.2).
function uninstallManifest(label, manifestPath) {
  const manifest = readJson(manifestPath, null);
  if (!manifest) { console.log(`${label}: no ALC ownership manifest; nothing removed.`); return; }
  let removed = 0; const kept = [];
  for (const [rel, expected] of Object.entries(manifest.files || {})) {
    const f = safeDestination(manifest.destination, rel);
    if (!fs.existsSync(f)) continue;
    if (sha256(fs.readFileSync(f)) !== expected) { kept.push(rel); continue; }
    fs.unlinkSync(f); removed += 1;
    let dir = path.dirname(f);
    while (isWithin(manifest.destination, dir) && dir !== manifest.destination) {
      try { fs.rmdirSync(dir); dir = path.dirname(dir); } catch { break; }
    }
  }
  fs.unlinkSync(manifestPath);
  console.log(`${label}: removed ${removed} unchanged ALC skill file(s); kept ${kept.length} modified file(s).`);
  if (kept.length) console.log(`  Kept: ${kept.join(', ')}`);
}

function uninstallCommand(opts) {
  if (!opts.yes) throw new Error('Uninstall requires explicit confirmation: add --yes. Only unchanged ALC-managed skill files are removed; .alc/ data is preserved.');
  if (opts.global) {
    for (const target of globalTargets(opts)) uninstallManifest(`global ${target.name}`, target.manifest);
    return;
  }
  const p = projectPaths(opts.project);
  uninstallManifest('project skills', p.manifest);
  console.log(`  Preserved project data in ${p.alc} (config, tickets, and archive).`);
}

function help() {
  console.log(`Agentic Lean Coding ${VERSION}\n\nUsage: alc <init|update|install-skills|status|uninstall|ticket|task|help> [options]\n\ninit/update options: --project DIR --force\ninstall-skills options: --to DIR | --global [--to DIR] [--home DIR]; --force\nstatus options: --global [--home DIR] | --project DIR\nuninstall options: --global [--home DIR] | --project DIR; --yes required\nticket: create <title> [--type TYPE] | list [--status STATUS] | show <ID> | set <ID> <draft|doing|done> [--yes] | archive <ID> | delete <ID> --yes\ntask: create <ticket-id> <name> --yes [--requirement required|optional] [--priority low|normal|high]\n\n--global without --to installs to the verified OpenCode and OMP global skill directories. Other agents need --to DIR.`);
}

export function main(argv = process.argv.slice(2)) {
  try {
    const command = argv[0] || 'help';
    const parsed = parseArgs(argv.slice(1));
    const project = path.resolve(parsed.options.project || process.cwd());
    if (command === 'help' || command === '--help' || command === '-h') help();
    else if (command === 'init') commandInit({ ...parsed.options, project });
    else if (command === 'update') commandInit({ ...parsed.options, project });
    else if (command === 'install-skills') installSkillsCommand({ ...parsed.options, project });
    else if (command === 'status') status(project, parsed.options);
    else if (command === 'uninstall') uninstallCommand({ ...parsed.options, project });
    else if (command === 'ticket') ticketCommand(parsed.positional, parsed.options, project);
    else if (command === 'task') taskCommand(parsed.positional, parsed.options, project);
    else throw new Error(`Unknown command: ${command}`);
  } catch (error) { console.error(`alc: ${error.message}`); process.exitCode = 1; }
}



// npm/npx exposes package bins through node_modules/.bin symlinks. Resolve both
// paths before comparing; otherwise the CLI exits successfully without running.
if (process.argv[1]) {
  const invokedPath = fs.realpathSync(path.resolve(process.argv[1]));
  const modulePath = fs.realpathSync(fileURLToPath(import.meta.url));
  if (invokedPath === modulePath) main();
}

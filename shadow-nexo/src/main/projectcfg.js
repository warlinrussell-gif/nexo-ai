// Configuración por proyecto compatible con Claude Code, para trabajar igual con cualquier modelo:
//   .claude/settings.json, .claude/settings.local.json y .nexo/settings.json  → permisos (allow/ask/deny), hooks, env
//   .claude/agents/*.md y .nexo/agents/*.md                                   → subagentes (frontmatter name/description/tools/model)
//   .claude/commands/**/*.md y .nexo/commands/**/*.md                          → comandos /propios
// Los hooks y los comandos con !`…` de un proyecto solo se ejecutan si la carpeta es de confianza (/trust).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

/** Herramientas de Claude Code → herramientas de Nexo (para reglas, matchers de hooks y agentes .md). */
export const CLAUDE_TO_NEXO = {
  Bash: ['run_command', 'process_output', 'kill_process'], BashOutput: ['process_output'], KillShell: ['kill_process'], KillBash: ['kill_process'],
  Read: ['read_file', 'list_directory', 'code_outline'], LS: ['list_directory'], Edit: ['edit_file', 'multi_edit'], MultiEdit: ['multi_edit'],
  Write: ['write_file'], Glob: ['glob', 'search_files'], Grep: ['grep'], WebFetch: ['fetch_url'], WebSearch: ['web_search'],
  NotebookEdit: ['notebook_edit'], NotebookRead: ['read_file'], TodoWrite: ['update_plan'], Task: ['delegate_task'], Agent: ['delegate_task'],
  AskUserQuestion: ['ask_user'], ExitPlanMode: ['exit_plan_mode'], Skill: ['use_skill']
};
const NEXO_TO_CLAUDE = {};
for (const [c, list] of Object.entries(CLAUDE_TO_NEXO)) for (const n of list) if (!NEXO_TO_CLAUDE[n]) NEXO_TO_CLAUDE[n] = c;
NEXO_TO_CLAUDE.read_file = 'Read'; NEXO_TO_CLAUDE.edit_file = 'Edit'; NEXO_TO_CLAUDE.run_command = 'Bash';
/** Nombre estilo Claude Code de una herramienta de Nexo (las MCP ya se llaman mcp__servidor__herramienta). */
export function claudeName(nexoName) { return NEXO_TO_CLAUDE[nexoName] || nexoName; }
/** ¿Este nombre (de Claude Code o de Nexo) se refiere a la herramienta de Nexo indicada? */
export function toolNameMatches(name, nexoName) {
  if (!name) return false;
  if (name === nexoName || name === '*') return true;
  return (CLAUDE_TO_NEXO[name] || []).includes(nexoName);
}

/** Separa el frontmatter YAML simple (clave: valor, listas con guiones o en línea) del cuerpo de un .md. */
export function parseFrontmatter(text) {
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(String(text || ''));
  if (!m) return { meta: {}, body: String(text || '') };
  const meta = {};
  let key = null;
  for (const raw of m[1].split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const li = /^\s*-\s+(.*)$/.exec(line);
    if (li && key) { if (!Array.isArray(meta[key])) meta[key] = meta[key] ? [meta[key]] : []; meta[key].push(unquote(li[1])); continue; }
    const kv = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
    if (!kv) continue;
    key = kv[1];
    let v = kv[2].trim();
    if (/^\[.*\]$/.test(v)) meta[key] = v.slice(1, -1).split(',').map((x) => unquote(x.trim())).filter(Boolean);
    else meta[key] = v === '' ? '' : unquote(v);
  }
  return { meta, body: m[2] };
}
function unquote(s) { s = String(s).trim(); return /^(['"]).*\1$/.test(s) ? s.slice(1, -1) : s; }

function readJSON(p) { try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^﻿/, '')); } catch { return null; } }

/** Carpeta raíz del proyecto: la del espacio de trabajo o la primera superior con .git/.claude/.nexo (máx. 4 niveles). */
export function projectRoot(ws) {
  let d = ws ? path.resolve(ws) : null;
  for (let i = 0; i < 5 && d; i++) {
    if (['.git', '.claude', '.nexo'].some((x) => fs.existsSync(path.join(d, x)))) return d;
    const up = path.dirname(d);
    if (up === d) break;
    d = up;
  }
  return ws ? path.resolve(ws) : null;
}

const settingsCache = new Map();
/** Ajustes del proyecto (fusionados): permisos, hooks y variables de entorno. Se releen si cambia algún archivo. */
export function projectSettings(ws) {
  const root = projectRoot(ws);
  if (!root) return { root: null, permissions: { allow: [], ask: [], deny: [] }, hooks: [], env: {}, files: [] };
  const files = [path.join(root, '.claude', 'settings.json'), path.join(root, '.claude', 'settings.local.json'), path.join(root, '.nexo', 'settings.json')];
  const stamp = files.map((f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } }).join('|');
  const hit = settingsCache.get(root);
  if (hit && hit.stamp === stamp) return hit.value;
  const out = { root, permissions: { allow: [], ask: [], deny: [], defaultMode: null }, hooks: [], env: {}, files: [] };
  for (const f of files) {
    const j = readJSON(f);
    if (!j) continue;
    out.files.push(f);
    const p = j.permissions || {};
    for (const k of ['allow', 'ask', 'deny']) if (Array.isArray(p[k])) out.permissions[k].push(...p[k].map(String));
    if (p.defaultMode) out.permissions.defaultMode = p.defaultMode;
    if (j.env && typeof j.env === 'object') Object.assign(out.env, j.env);
    out.hooks.push(...normalizeHooks(j.hooks, f));
  }
  settingsCache.set(root, { stamp, value: out });
  return out;
}

/** Eventos de hooks: nombre de Claude Code → nombre interno de Nexo. */
export const HOOK_EVENTS = {
  PreToolUse: 'before_tool', PostToolUse: 'after_tool', Stop: 'stop', SubagentStop: 'subagent_stop', UserPromptSubmit: 'user_prompt_submit',
  SessionStart: 'session_start', SessionEnd: 'session_end', PreCompact: 'pre_compact', Notification: 'notification',
  pre_tool: 'before_tool', post_tool: 'after_tool'
};
export const HOOK_EVENT_CLAUDE = Object.fromEntries(Object.entries(HOOK_EVENTS).filter(([k]) => /^[A-Z]/.test(k)).map(([k, v]) => [v, k]));
export function normEvent(e) { return HOOK_EVENTS[e] || e; }

/** Hooks en formato Claude Code ({Evento: [{matcher, hooks:[{type:'command', command, timeout}]}]}) o lista de Nexo → lista de Nexo. */
export function normalizeHooks(hooks, source = '') {
  const out = [];
  if (!hooks) return out;
  if (Array.isArray(hooks)) {
    for (const h of hooks) if (h?.command) out.push({ ...h, event: normEvent(h.event), source });
    return out;
  }
  for (const [ev, groups] of Object.entries(hooks)) {
    for (const g of Array.isArray(groups) ? groups : []) {
      for (const h of g?.hooks || []) {
        if (h?.type && h.type !== 'command') continue;
        if (!h?.command) continue;
        out.push({ event: normEvent(ev), match: g.matcher && g.matcher !== '*' ? g.matcher : '', command: h.command, timeout: h.timeout, claude: true, source });
      }
    }
  }
  return out;
}

/** ¿La carpeta (o una superior) está en la lista de confianza? */
export function isTrusted(ws, settings) {
  const list = settings?.trustedFolders || [];
  if (!ws || !list.length) return false;
  const n = (p) => path.resolve(p).toLowerCase().replace(/[\\/]+$/, '');
  const w = n(ws);
  return list.some((t) => { const x = n(t); return w === x || w.startsWith(x + path.sep.toLowerCase()) || w.startsWith(x + '/'); });
}

function walkMd(dir, base = dir, depth = 0) {
  const out = [];
  if (depth > 3) return out;
  let ents = [];
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkMd(p, base, depth + 1));
    else if (/\.md$/i.test(e.name)) out.push({ file: p, rel: path.relative(base, p).replace(/\.md$/i, '') });
  }
  return out;
}

/** Carpetas donde se buscan agentes o comandos: proyecto (.claude/.nexo), carpeta de datos de Nexo y ~/.nexo. */
function scopeDirs(ws, kind, dataDir) {
  const root = projectRoot(ws);
  const list = [];
  if (root) { list.push({ dir: path.join(root, '.claude', kind), scope: 'proyecto' }); list.push({ dir: path.join(root, '.nexo', kind), scope: 'proyecto' }); }
  if (dataDir) list.push({ dir: path.join(dataDir, kind), scope: 'usuario' });
  list.push({ dir: path.join(os.homedir(), '.nexo', kind), scope: 'usuario' });
  return list;
}

/** Herramientas de un agente .md («Read, Grep, Bash» o lista) → grupos de Nexo y lista exacta de herramientas permitidas. */
function agentTools(spec) {
  if (!spec || (Array.isArray(spec) && !spec.length)) return { groups: null, allow: null };
  const names = (Array.isArray(spec) ? spec : String(spec).split(',')).map((s) => s.trim()).filter(Boolean);
  const allow = new Set(['update_plan']);
  const groups = new Set(['files']);
  for (const n of names) {
    const base = n.replace(/\(.*\)$/, '');
    if (base.startsWith('mcp__')) { allow.add(base); groups.add('mcp'); continue; }
    for (const t of CLAUDE_TO_NEXO[base] || [base]) allow.add(t);
    if (/^(Bash|BashOutput|KillShell|KillBash)$/.test(base)) groups.add('system');
    if (/^(WebFetch|WebSearch)$/.test(base)) groups.add('web');
    if (/^(Task|Agent)$/.test(base)) groups.add('agents');
    if (base === 'Skill') groups.add('skills');
  }
  return { groups: [...groups], allow: [...allow] };
}

/** Subagentes definidos en archivos .md (formato de Claude Code). */
export function listFileAgents(ws, dataDir) {
  const out = [];
  const seen = new Set();
  for (const { dir, scope } of scopeDirs(ws, 'agents', dataDir)) {
    for (const { file } of walkMd(dir)) {
      let text = '';
      try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
      const { meta, body } = parseFrontmatter(text);
      const name = String(meta.name || path.basename(file, '.md')).trim();
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      const { groups, allow } = agentTools(meta.tools);
      out.push({
        id: `md:${name}`, name, description: String(meta.description || '').trim() || `Agente definido en ${path.basename(file)}`,
        systemPrompt: body.trim(), tools: groups || ['files', 'system', 'web', 'memory', 'skills', 'mcp'], toolAllow: allow,
        modelSpec: String(meta.model || 'inherit').trim(), color: meta.color || '#64748b', icon: 'bot', maxSteps: 40, temperature: undefined,
        skills: 'all', mcpServers: 'all', fromFile: file, scope, readOnly: !!allow && ![...allow].some((t) => /^(write_file|edit_file|multi_edit|run_command|notebook_edit|delete_path|move_path)$/.test(t))
      });
    }
  }
  return out;
}

export function findFileAgent(idOrName, ws, dataDir) {
  if (!idOrName) return null;
  const k = String(idOrName).replace(/^md:/, '').toLowerCase();
  return listFileAgents(ws, dataDir).find((a) => a.name.toLowerCase() === k) || null;
}

/** Comandos /propios definidos en .md (los de subcarpetas se llaman carpeta:nombre). */
export function listFileCommands(ws, dataDir) {
  const out = [];
  const seen = new Set();
  for (const { dir, scope } of scopeDirs(ws, 'commands', dataDir)) {
    for (const { file, rel } of walkMd(dir)) {
      const name = rel.split(/[\\/]/).join(':').toLowerCase();
      if (seen.has(name)) continue;
      seen.add(name);
      let meta = {}, body = '';
      try { ({ meta, body } = parseFrontmatter(fs.readFileSync(file, 'utf8'))); } catch { continue; }
      const first = body.split('\n').find((l) => l.trim()) || '';
      out.push({ name, description: String(meta.description || first.replace(/^#+\s*/, '')).slice(0, 140), argumentHint: meta['argument-hint'] || '', allowedTools: meta['allowed-tools'] || '', model: meta.model || '', file, scope, body, project: scope === 'proyecto' });
    }
  }
  return out;
}

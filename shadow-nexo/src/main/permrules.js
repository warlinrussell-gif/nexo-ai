// Reglas de permisos finas, con la misma sintaxis que Claude Code:
//   "Bash(npm run test:*)"  "Bash(git status)"  "Read(./src/**)"  "Edit(//C:/proyecto/**)"  "WebFetch(domain:github.com)"
//   "mcp__github"  "mcp__github__create_issue"  "read_file"  "run_command(git *)"
// Orden: deny > ask > allow. Una regla deny bloquea incluso en el modo «sin preguntar».
import path from 'node:path';
import os from 'node:os';
import { toolNameMatches } from './projectcfg.js';

export function parseRule(str) {
  const m = /^\s*([A-Za-z0-9_.*-]+)\s*(?:\((.*)\))?\s*$/s.exec(String(str || ''));
  return m ? { tool: m[1], spec: m[2] === undefined ? null : m[2].trim(), raw: String(str).trim() } : null;
}

function globToRegex(glob) {
  let re = '';
  const g = glob.replace(/\\/g, '/');
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') {
      if (g[i + 1] === '*') { re += '.*'; i++; if (g[i + 1] === '/') i++; }
      else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`, 'i');
}

const norm = (p) => path.resolve(p).replace(/\\/g, '/');

/** Ruta de una regla de archivo → patrón absoluto. «//x» absoluta, «~/x» carpeta personal, «/x» raíz del proyecto, «./x» o «x» carpeta de trabajo. */
function pathPattern(spec, { root, ws }) {
  let s = spec.replace(/\\/g, '/');
  if (s.startsWith('//')) s = s.slice(2);
  else if (s.startsWith('~/')) s = path.join(os.homedir(), s.slice(2));
  else if (/^[A-Za-z]:\//.test(s)) { /* absoluta de Windows */ }
  else if (s.startsWith('/')) s = path.join(root || ws || os.homedir(), s.slice(1));
  else s = path.join(ws || root || os.homedir(), s.replace(/^\.\//, ''));
  s = s.replace(/\\/g, '/');
  // «carpeta/» o «carpeta» sin comodines cubre todo su contenido
  if (!/[*?]/.test(s)) return [globToRegex(s), globToRegex(s.replace(/\/$/, '') + '/**')];
  return [globToRegex(s)];
}

/** Separa un comando compuesto (&&, ||, ;, |) en subcomandos, respetando comillas. */
export function splitCommand(cmd) {
  const parts = [];
  let cur = '', q = null;
  const s = String(cmd || '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if ((c === '&' && s[i + 1] === '&') || (c === '|' && s[i + 1] === '|')) { parts.push(cur); cur = ''; i++; continue; }
    if (c === ';' || c === '|' || c === '\n') { parts.push(cur); cur = ''; continue; }
    cur += c;
  }
  parts.push(cur);
  return parts.map((p) => p.trim()).filter(Boolean);
}

function commandMatches(spec, command) {
  const c = String(command || '').trim();
  if (spec.endsWith(':*')) { const pre = spec.slice(0, -2).trim(); return c === pre || c.startsWith(pre + ' ') || c.startsWith(pre); }
  if (spec.includes('*')) return new RegExp('^' + spec.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i').test(c);
  return c === spec;
}

export function argPath(args) { return args?.path || args?.file_path || args?.notebook_path || args?.from || args?.target || null; }

/** ¿La regla se aplica a esta llamada? `whole` = para comandos compuestos, todos los subcomandos deben cumplirla (allow) o basta uno (deny). */
export function ruleMatches(rule, tool, args, ctx, { whole = false } = {}) {
  if (!rule) return false;
  const name = tool.name;
  // Servidores MCP: «mcp__servidor» cubre todas sus herramientas; «mcp__servidor__*» también
  if (rule.tool.startsWith('mcp__')) {
    const t = rule.tool.replace(/__\*$/, '');
    return name === t || name.startsWith(t + '__');
  }
  if (!toolNameMatches(rule.tool, name)) return false;
  if (rule.spec === null || rule.spec === '' || rule.spec === '*') return true;
  if (name === 'run_command') {
    const subs = splitCommand(args?.command);
    if (!subs.length) return false;
    return whole ? subs.every((s) => commandMatches(rule.spec, s)) : subs.some((s) => commandMatches(rule.spec, s));
  }
  if (name === 'fetch_url' || name === 'web_search') {
    const d = /^domain:(.+)$/i.exec(rule.spec);
    if (d && args?.url) { try { const h = new URL(args.url).hostname.toLowerCase(); const dom = d[1].toLowerCase(); return h === dom || h.endsWith('.' + dom); } catch { return false; } }
    return false;
  }
  const p = argPath(args);
  if (!p) return false;
  const abs = norm(path.isAbsolute(p) ? p : path.join(ctx.ws || os.homedir(), p));
  return pathPattern(rule.spec, ctx).some((re) => re.test(abs));
}

/**
 * Decide con las reglas (Nexo + proyecto). Devuelve { action: 'deny'|'ask'|'allow'|null, rule }.
 * null = ninguna regla aplica: decide el modo de permisos.
 */
export function evaluateRules(rules, tool, args, ctx) {
  const parse = (list) => (list || []).map(parseRule).filter(Boolean);
  const deny = parse(rules.deny).find((r) => ruleMatches(r, tool, args, ctx));
  if (deny) return { action: 'deny', rule: deny.raw };
  const ask = parse(rules.ask).find((r) => ruleMatches(r, tool, args, ctx));
  if (ask) return { action: 'ask', rule: ask.raw };
  const allow = parse(rules.allow).find((r) => ruleMatches(r, tool, args, ctx, { whole: true }));
  if (allow) return { action: 'allow', rule: allow.raw };
  return { action: null };
}

/** Modos de permisos (como Claude Code) y su nombre en la interfaz. */
export const PERMISSION_MODES = {
  ask: 'Preguntar siempre', smart: 'Preguntar al ejecutar', acceptEdits: 'Aceptar ediciones', plan: 'Modo plan', full: 'Sin preguntar'
};
const MODE_ALIASES = { default: 'smart', bypassPermissions: 'full', bypass: 'full', edits: 'acceptEdits', accept: 'acceptEdits', acceptedits: 'acceptEdits', preguntar: 'ask', plan: 'plan', auto: 'full', dontAsk: 'full' };
export function normMode(m) { if (!m) return null; return PERMISSION_MODES[m] ? m : (MODE_ALIASES[m] || MODE_ALIASES[String(m).toLowerCase()] || null); }

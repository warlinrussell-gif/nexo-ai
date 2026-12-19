// Panel de código (como Claude Code / Claude Desktop): cambios hechos en el chat con su diff, git y una terminal.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { dir } from './paths.js';
import { getChat } from './chats.js';

const isWin = process.platform === 'win32';

// ───────── Diff de líneas (Myers) ─────────
function myers(a, b) {
  const N = a.length, M = b.length, max = N + M;
  const v = new Int32Array(2 * max + 2);
  const trace = [];
  for (let d = 0; d <= max; d++) {
    if (d > 4000) return null; // demasiado distinto: se trata como reemplazo completo
    trace.push(v.slice(max - d, max + d + 1));
    for (let k = -d; k <= d; k += 2) {
      let x = (k === -d || (k !== d && v[max + k - 1] < v[max + k + 1])) ? v[max + k + 1] : v[max + k - 1] + 1;
      let y = x - k;
      while (x < N && y < M && a[x] === b[y]) { x++; y++; }
      v[max + k] = x;
      if (x >= N && y >= M) return backtrack(trace, a, b, d);
    }
  }
  return null;
}
function backtrack(trace, a, b, D) {
  let x = a.length, y = b.length;
  const ops = [];
  for (let d = D; d > 0; d--) {
    const vd = trace[d];
    const get = (k) => vd[k + d];
    const k = x - y;
    const prevK = (k === -d || (k !== d && get(k - 1) < get(k + 1))) ? k + 1 : k - 1;
    const prevX = get(prevK), prevY = prevX - prevK;
    while (x > prevX && y > prevY) { ops.push([' ', a[x - 1]]); x--; y--; }
    if (x === prevX) { ops.push(['+', b[y - 1]]); y--; } else { ops.push(['-', a[x - 1]]); x--; }
  }
  while (x > 0 && y > 0) { ops.push([' ', a[x - 1]]); x--; y--; }
  return ops.reverse();
}

export function diffLines(oldText, newText) {
  const a = oldText === '' ? [] : oldText.replace(/\r\n/g, '\n').split('\n');
  const b = newText === '' ? [] : newText.replace(/\r\n/g, '\n').split('\n');
  // recortar principio y final iguales (rápido en archivos grandes con cambios pequeños)
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let e = 0;
  while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  const mid = myers(a.slice(s, a.length - e), b.slice(s, b.length - e)) || [...a.slice(s, a.length - e).map((l) => ['-', l]), ...b.slice(s, b.length - e).map((l) => ['+', l])];
  return [...a.slice(0, s).map((l) => [' ', l]), ...mid, ...a.slice(a.length - e).map((l) => [' ', l])];
}

/** Diff unificado (formato git) con 3 líneas de contexto. */
export function unifiedDiff(oldText, newText, name = 'archivo', context = 3) {
  const ops = diffLines(oldText, newText);
  const oNum = new Int32Array(ops.length + 1), nNum = new Int32Array(ops.length + 1);
  let added = 0, removed = 0;
  for (let i = 0; i < ops.length; i++) {
    const t = ops[i][0];
    oNum[i + 1] = oNum[i] + (t !== '+' ? 1 : 0);
    nNum[i + 1] = nNum[i] + (t !== '-' ? 1 : 0);
    if (t === '+') added++; else if (t === '-') removed++;
  }
  const ranges = [];
  for (let i = 0; i < ops.length; i++) {
    if (ops[i][0] === ' ') continue;
    const s = Math.max(0, i - context), e = Math.min(ops.length, i + context + 1);
    const last = ranges[ranges.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e); else ranges.push([s, e]);
  }
  const hunks = ranges.map(([s, e]) => {
    const oc = oNum[e] - oNum[s], nc = nNum[e] - nNum[s];
    return `@@ -${oc ? oNum[s] + 1 : oNum[s]},${oc} +${nc ? nNum[s] + 1 : nNum[s]},${nc} @@\n${ops.slice(s, e).map(([t, l]) => t + l).join('\n')}`;
  });
  return { diff: hunks.length ? `--- a/${name}\n+++ b/${name}\n${hunks.join('\n')}` : '', added, removed };
}

const readText = (p) => {
  try {
    const buf = fs.readFileSync(p);
    if (buf.subarray(0, 8000).includes(0)) return { binary: true, text: '' };
    return { text: buf.toString('utf8') };
  } catch { return { missing: true, text: '' }; }
};

// ───────── Cambios hechos por el chat (desde los puntos de control) ─────────
function originals(chatId) {
  const chat = getChat(chatId);
  if (!chat) throw new Error('Chat no encontrado');
  const map = new Map();
  for (const m of chat.messages) {
    if (m.role !== 'assistant') continue;
    let man;
    try { man = JSON.parse(fs.readFileSync(path.join(dir('checkpoints'), chatId, `${m.id}.json`), 'utf8')); } catch { continue; }
    for (const f of man.files || []) if (!map.has(f.path)) map.set(f.path, { ...f, messageId: m.id });
  }
  return map;
}

export function chatChanges(chatId) {
  const out = [];
  for (const [p, f] of originals(chatId)) {
    const before = f.existed ? (f.backup ? readText(f.backup) : { text: '', unknown: true }) : { text: '' };
    const after = readText(p);
    if (before.unknown) { out.push({ path: p, status: after.missing ? 'deleted' : 'modified', added: 0, removed: 0, binary: true }); continue; }
    if (!f.existed && after.missing) continue;
    if (before.binary || after.binary) {
      const same = !after.missing && f.backup && fs.existsSync(f.backup) && Buffer.compare(fs.readFileSync(f.backup), fs.readFileSync(p)) === 0;
      if (!same) out.push({ path: p, status: after.missing ? 'deleted' : f.existed ? 'modified' : 'added', added: 0, removed: 0, binary: true });
      continue;
    }
    if (!after.missing && before.text === after.text) continue;
    const { added, removed } = unifiedDiff(before.text, after.missing ? '' : after.text, path.basename(p));
    out.push({ path: p, status: after.missing ? 'deleted' : f.existed ? 'modified' : 'added', added, removed });
  }
  return out;
}

export function chatFileDiff(chatId, p) {
  const f = originals(chatId).get(p);
  if (!f) throw new Error('Este chat no cambió ese archivo');
  const before = f.existed && f.backup ? readText(f.backup) : { text: '' };
  const after = readText(p);
  if (before.binary || after.binary) return { path: p, binary: true, diff: '' };
  return { path: p, ...unifiedDiff(before.text, after.missing ? '' : after.text, path.basename(p)) };
}

/** Devuelve un archivo a como estaba antes de que el chat lo tocara. */
export function chatRevertFile(chatId, p) {
  const f = originals(chatId).get(p);
  if (!f) throw new Error('Este chat no cambió ese archivo');
  if (f.backup && fs.existsSync(f.backup)) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.copyFileSync(f.backup, p); return 'restaurado'; }
  if (!f.existed) { fs.rmSync(p, { force: true }); return 'borrado'; }
  throw new Error('No hay copia de este archivo (era demasiado grande)');
}

// ───────── Git ─────────
function git(args, cwd, { timeout = 60000, input } = {}) {
  return new Promise((resolve) => {
    let out = '', err = '';
    let child;
    try { child = spawn('git', args, { cwd, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C.UTF-8' } }); } catch (e) { return resolve({ code: -1, out: '', err: e.message }); }
    const t = setTimeout(() => { try { child.kill(); } catch { } }, timeout);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => { clearTimeout(t); resolve({ code: -1, out, err: e.message }); });
    child.on('close', (code) => { clearTimeout(t); resolve({ code, out, err }); });
    if (input) child.stdin.end(input); else child.stdin.end();
  });
}
async function gitOk(args, cwd, o) {
  const r = await git(args, cwd, o);
  if (r.code !== 0) throw new Error((r.err || r.out || `git ${args[0]} falló`).trim());
  return r.out;
}
async function repoRoot(ws) {
  const r = await git(['rev-parse', '--show-toplevel'], ws);
  return r.code === 0 ? r.out.trim() : null;
}

export async function gitStatus(ws) {
  const root = await repoRoot(ws);
  if (!root) return { repo: false, cwd: ws };
  const st = await git(['status', '--porcelain=v1', '-b', '-uall'], root);
  const lines = st.out.split('\n').filter(Boolean);
  const head = lines[0]?.startsWith('## ') ? lines.shift().slice(3) : '';
  const m = /^(?:No commits yet on )?([^.\s]+)(?:\.\.\.(\S+))?(?: \[(.*)\])?/.exec(head) || [];
  const ahead = /ahead (\d+)/.exec(m[3] || '')?.[1] || 0, behind = /behind (\d+)/.exec(m[3] || '')?.[1] || 0;
  const files = lines.map((l) => {
    const x = l[0], y = l[1];
    let f = l.slice(3);
    if (f.includes(' -> ')) f = f.split(' -> ')[1];
    f = f.replace(/^"(.*)"$/, '$1');
    return { path: f, abs: path.join(root, f), staged: x !== ' ' && x !== '?', status: x === '?' ? 'untracked' : (x !== ' ' ? x : y) };
  });
  const log = await git(['log', '-n', '20', '--pretty=format:%h%x09%s%x09%an%x09%ar'], root);
  const branches = await git(['branch', '--format=%(refname:short)'], root);
  const remote = await git(['remote', 'get-url', 'origin'], root);
  return {
    repo: true, root, branch: m[1] || 'HEAD', upstream: m[2] || null, ahead: Number(ahead), behind: Number(behind), files,
    log: log.code === 0 ? log.out.split('\n').filter(Boolean).map((l) => { const [hash, subject, author, when] = l.split('\t'); return { hash, subject, author, when }; }) : [],
    branches: branches.out.split('\n').map((x) => x.trim()).filter(Boolean),
    remote: remote.code === 0 ? remote.out.trim() : null
  };
}

export async function gitDiff(ws, file, { staged = false } = {}) {
  const root = await repoRoot(ws);
  if (!root) throw new Error('No es un repositorio de git');
  if (file) {
    const st = await git(['status', '--porcelain=v1', '--', file], root);
    if (st.out.startsWith('??')) { const t = readText(path.join(root, file)); return t.binary ? { diff: '', binary: true } : unifiedDiff('', t.text, file); }
  }
  const out = await gitOk(['diff', ...(staged ? ['--cached'] : []), '--no-color', ...(file ? ['--', file] : [])], root);
  const added = (out.match(/^\+(?!\+\+)/gm) || []).length, removed = (out.match(/^-(?!--)/gm) || []).length;
  return { diff: out, added, removed };
}

export async function gitStage(ws, files = [], unstage = false) {
  const root = await repoRoot(ws);
  if (!root) throw new Error('No es un repositorio de git');
  if (unstage) await gitOk(['restore', '--staged', '--', ...(files.length ? files : ['.'])], root);
  else await gitOk(['add', '--', ...(files.length ? files : ['-A'])].filter((x, i, a) => !(x === '--' && a[i + 1] === '-A')), root);
  return gitStatus(root);
}

export async function gitDiscard(ws, file) {
  const root = await repoRoot(ws);
  if (!root) throw new Error('No es un repositorio de git');
  await gitOk(['restore', '--', file], root);
  return gitStatus(root);
}

export async function gitCommit(ws, message, { all = false } = {}) {
  const root = await repoRoot(ws);
  if (!root) throw new Error('No es un repositorio de git');
  if (!String(message || '').trim()) throw new Error('Escribe un mensaje para el commit');
  if (all) await gitOk(['add', '-A'], root);
  const out = await gitOk(['commit', '-F', '-'], root, { input: message });
  return { out: out.trim(), status: await gitStatus(root) };
}

export async function gitPush(ws) {
  const root = await repoRoot(ws);
  if (!root) throw new Error('No es un repositorio de git');
  const up = await git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], root);
  const r = up.code === 0 ? await git(['push'], root, { timeout: 180000 }) : await git(['push', '-u', 'origin', 'HEAD'], root, { timeout: 180000 });
  if (r.code !== 0) throw new Error((r.err || r.out).trim());
  return { out: (r.err + r.out).trim(), status: await gitStatus(root) };
}

export async function gitPull(ws) {
  const root = await repoRoot(ws);
  if (!root) throw new Error('No es un repositorio de git');
  const r = await git(['pull', '--ff-only'], root, { timeout: 180000 });
  if (r.code !== 0) throw new Error((r.err || r.out).trim());
  return { out: (r.out + r.err).trim(), status: await gitStatus(root) };
}

export async function gitCheckout(ws, branch, { create = false } = {}) {
  const root = await repoRoot(ws);
  if (!root) throw new Error('No es un repositorio de git');
  await gitOk(create ? ['checkout', '-b', branch] : ['checkout', branch], root);
  return gitStatus(root);
}

/** Abre un pull request con la CLI de GitHub (gh). */
export async function gitPr(ws, { title, body = '', draft = false } = {}) {
  const root = await repoRoot(ws);
  if (!root) throw new Error('No es un repositorio de git');
  const args = ['pr', 'create', ...(title ? ['--title', title, '--body', body || ' '] : ['--fill']), ...(draft ? ['--draft'] : [])];
  return new Promise((resolve, reject) => {
    let out = '', err = '';
    const c = spawn('gh', args, { cwd: root, windowsHide: true });
    c.stdout.on('data', (d) => { out += d; });
    c.stderr.on('data', (d) => { err += d; });
    c.on('error', () => reject(new Error('No encontré la CLI de GitHub (gh). Instálala desde https://cli.github.com y ejecuta «gh auth login».')));
    c.on('close', (code) => (code === 0 ? resolve({ url: out.trim().split('\n').pop(), out: out.trim() }) : reject(new Error((err || out).trim()))));
  });
}

// ───────── Terminal (PowerShell/bash persistente, sin PTY) ─────────
const terms = new Map();
const MARK = '__NEXO_DONE__';

export function termCreate({ cwd, onData, onExit, onDone }) {
  const id = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const start = cwd && fs.existsSync(cwd) ? cwd : os.homedir();
  const child = isWin
    ? spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', '-'], { cwd: start, windowsHide: true, env: { ...process.env, TERM: 'dumb' } })
    : spawn(process.env.SHELL || '/bin/bash', ['--norc', '--noprofile'], { cwd: start, env: { ...process.env, TERM: 'dumb' } });
  const t = { id, child, cwd: start, busy: false, buf: '' };
  terms.set(id, t);
  const handle = (d, isErr) => {
    let s = d.toString('utf8');
    if (!isErr) {
      t.buf += s;
      const re = new RegExp(`${MARK}\\|([^|]*)\\|([^\\r\\n]*)\\r?\\n?`);
      const mm = re.exec(t.buf);
      if (mm) {
        const before = t.buf.slice(0, mm.index);
        t.buf = t.buf.slice(mm.index + mm[0].length);
        if (before) onData?.(id, before);
        t.cwd = mm[2] || t.cwd; t.busy = false;
        onDone?.(id, { code: mm[1] === '' ? null : Number(mm[1]), cwd: t.cwd });
        if (t.buf) { onData?.(id, t.buf); t.buf = ''; }
        return;
      }
      // conservar un posible marcador a medias
      const keep = t.buf.lastIndexOf('__NEXO');
      if (keep >= 0) { if (keep) onData?.(id, t.buf.slice(0, keep)); t.buf = t.buf.slice(keep); }
      else { onData?.(id, t.buf); t.buf = ''; }
      return;
    }
    onData?.(id, s, true);
  };
  child.stdout.on('data', (d) => handle(d, false));
  child.stderr.on('data', (d) => handle(d, true));
  child.on('exit', (code) => { terms.delete(id); onExit?.(id, code); });
  child.on('error', (e) => { onData?.(id, `\n${e.message}\n`, true); });
  if (isWin) child.stdin.write('[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ProgressPreference="SilentlyContinue"\n');
  return { id, cwd: start, shell: isWin ? 'PowerShell' : path.basename(process.env.SHELL || 'bash') };
}

export function termRun(id, command) {
  const t = terms.get(id);
  if (!t) throw new Error('La terminal ya no existe');
  t.busy = true;
  if (isWin) t.child.stdin.write(`iex ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(String(command), 'utf8').toString('base64')}'))); Write-Output "${MARK}|$LASTEXITCODE|$((Get-Location).Path)"\n`);
  else t.child.stdin.write(`${command}\nprintf '%s|%s|%s\\n' '${MARK}' "$?" "$PWD"\n`);
  return true;
}

/** Interrumpe el comando en curso: en Windows sin PTY no hay Ctrl+C, así que se reinicia la terminal en la misma carpeta. */
export function termKill(id) {
  const t = terms.get(id);
  if (!t) return false;
  try { if (isWin) spawn('taskkill', ['/PID', String(t.child.pid), '/T', '/F'], { windowsHide: true }); else t.child.kill('SIGKILL'); } catch { }
  terms.delete(id);
  return { cwd: t.cwd };
}

export function termList() { return [...terms.values()].map((t) => ({ id: t.id, cwd: t.cwd, busy: t.busy })); }
export function termKillAll() { for (const id of [...terms.keys()]) termKill(id); }

// Rutinas de los Bots (como las de Grok Bot): un bot ejecuta una instrucción cuando llega su momento (horario) o
// cuando ocurre algo (webhook, mensaje de Telegram/Discord, archivo nuevo en una carpeta). Cada rutina guarda sus
// 20 últimas ejecuciones (En curso / Correcta / Fallida). Límites de Grok Bot: 50 rutinas por bot, horarios con al
// menos 5 minutos de separación, 300 ejecuciones por hora en total y 200 por rutina.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { load, save } from './store.js';
import { uid } from './util.js';

export const LIMITS = { perBot: 50, runs: 20, minGapMinutes: 5, perHourTotal: 300, perHourRoutine: 200 };
const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MISSED_MS = 15 * 60000;

let runner = null;      // async ({ routine, run, payload, trigger }) => ({ status, reason, messageId, summary })
let notify = () => { };
const recent = [];      // [{ t, id }] ejecuciones de la última hora
const watchers = new Map();
let timer = null, server = null, serverPort = 0;

export function setRunner(fn) { runner = fn; }
export function onChange(fn) { notify = typeof fn === 'function' ? fn : () => { }; }

function st() {
  const s = load('routines', { items: [], runs: {} });
  if (!Array.isArray(s.items)) s.items = [];
  if (!s.runs || typeof s.runs !== 'object') s.runs = {};
  if (!s._v2) { // rutinas antiguas (pasos grabados): pasan a instrucción en lenguaje natural
    for (const r of s.items) {
      if (!r.instruction) r.instruction = r.description || (r.steps?.length ? `Ejecuta estos pasos con tus herramientas: ${r.steps.map((x) => x.tool).join(', ')}.` : r.name);
      try { r.trigger = normTrigger(r.trigger); } catch { r.trigger = { type: 'manual' }; }
      r.enabled = r.enabled !== false; r.updatedAt = r.updatedAt || r.createdAt;
    }
    s._v2 = true;
    save('routines', s, true);
  }
  return s;
}

const newKey = () => crypto.randomBytes(24).toString('base64url');
const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const hhmm = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim()); if (!m || +m[1] > 23 || +m[2] > 59) throw new Error('La hora debe tener formato HH:MM (24 h), p. ej. 08:30.'); return `${m[1].padStart(2, '0')}:${m[2]}`; };

function normSchedule(s = {}) {
  const kind = s.kind || (['once', 'interval', 'daily', 'weekly', 'monthly'].includes(s.type) ? s.type : null) || (s.at ? 'once' : s.minutes ? 'interval' : 'daily');
  if (kind === 'once') {
    const at = typeof s.at === 'number' ? s.at : Date.parse(s.at);
    if (!at || isNaN(at)) throw new Error('Fecha y hora no válidas (usa p. ej. 2026-11-25T09:30).');
    return { kind, at };
  }
  if (kind === 'interval') {
    const minutes = Math.round(Number(s.minutes));
    if (!(minutes >= LIMITS.minGapMinutes)) throw new Error(`El intervalo mínimo entre ejecuciones es de ${LIMITS.minGapMinutes} minutos.`);
    return { kind, minutes };
  }
  if (kind === 'daily' || kind === 'weekly') {
    const days = Array.isArray(s.days) ? [...new Set(s.days.map(Number).filter((d) => d >= 0 && d <= 6))].sort() : [];
    return { kind: 'daily', time: hhmm(s.time || '09:00'), days: days.length === 7 ? [] : days };
  }
  if (kind === 'monthly') {
    const day = Math.round(Number(s.day));
    if (!(day >= 1 && day <= 31)) throw new Error('El día del mes debe estar entre 1 y 31.');
    return { kind, day, time: hhmm(s.time || '09:00') };
  }
  throw new Error('Horario no válido: usa once (una vez), interval (cada N minutos), daily (cada día o ciertos días) o monthly.');
}

function normTrigger(t) {
  t = t && typeof t === 'object' ? t : { type: 'manual' };
  switch (t.type) {
    case 'schedule': return { type: 'schedule', schedule: normSchedule(t.schedule || t) };
    case 'once': case 'interval': case 'daily': case 'weekly': case 'monthly': return { type: 'schedule', schedule: normSchedule({ ...t, kind: t.type }) };
    case 'webhook': return { type: 'webhook', key: t.key || newKey() };
    case 'message': return { type: 'message', channelId: t.channelId || null, channelName: t.channelName || '', phrase: String(t.phrase || '').trim() };
    case 'file': {
      const folder = String(t.folder || '').trim();
      if (!folder) throw new Error('Indica la carpeta que hay que vigilar.');
      return { type: 'file', folder, pattern: String(t.pattern || '*').trim() || '*' };
    }
    default: return { type: 'manual' };
  }
}

function nextRun(sc, from = Date.now()) {
  if (!sc) return null;
  if (sc.kind === 'once') return sc.at > from ? sc.at : null;
  if (sc.kind === 'interval') return from + sc.minutes * 60000;
  const [h, m] = sc.time.split(':').map(Number);
  if (sc.kind === 'daily') {
    for (let d = 0; d < 8; d++) {
      const t = new Date(from); t.setDate(t.getDate() + d); t.setHours(h, m, 0, 0);
      if (t.getTime() > from && (!sc.days?.length || sc.days.includes(t.getDay()))) return t.getTime();
    }
    return null;
  }
  if (sc.kind === 'monthly') {
    for (let k = 0; k < 13; k++) {
      const base = new Date(from); base.setDate(1); base.setMonth(base.getMonth() + k);
      const last = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
      const t = new Date(base.getFullYear(), base.getMonth(), Math.min(sc.day, last), h, m, 0, 0);
      if (t.getTime() > from) return t.getTime();
    }
  }
  return null;
}

/** "Cuándo se ejecuta", en palabras (como "When to run" en Grok Bot). */
export function describeWhen(r) {
  const t = r.trigger || {};
  if (t.type === 'schedule') {
    const s = t.schedule;
    if (s.kind === 'once') return `Una vez, el ${new Date(s.at).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })} a las ${new Date(s.at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
    if (s.kind === 'interval') return s.minutes % 60 === 0 ? `Cada ${s.minutes / 60 === 1 ? 'hora' : `${s.minutes / 60} horas`}` : `Cada ${s.minutes} minutos`;
    if (s.kind === 'monthly') return `El día ${s.day} de cada mes a las ${s.time}`;
    const d = s.days || [];
    if (!d.length) return `Cada día a las ${s.time}`;
    if (d.join() === '1,2,3,4,5') return `Cada día laborable (lunes a viernes) a las ${s.time}`;
    if (d.join() === '0,6') return `Los fines de semana a las ${s.time}`;
    const names = d.map((x) => DAYS[x]);
    return `Los ${names.length > 1 ? names.slice(0, -1).join(', ') + ' y ' + names.slice(-1) : names[0]} a las ${s.time}`;
  }
  if (t.type === 'webhook') return 'Cuando llega una petición POST a su webhook';
  if (t.type === 'message') return `Cuando llega un mensaje${t.phrase ? ` que contiene «${t.phrase}»` : ''} por ${t.channelName ? `«${t.channelName}»` : 'cualquier canal de mensajería'}`;
  if (t.type === 'file') return `Cuando aparece un archivo nuevo${t.pattern && t.pattern !== '*' ? ` (${t.pattern})` : ''} en ${t.folder}`;
  return 'Solo cuando la pruebas (sin disparador)';
}

function view(r) {
  if (!r) return null;
  const out = { ...r, when: describeWhen(r), paused: !r.enabled };
  if (r.trigger?.type === 'webhook') out.webhook = webhookInfo(r);
  return out;
}

export function listRoutines({ botId } = {}) { return st().items.filter((r) => !botId || r.botId === botId).map(view); }
export function getRoutine(id) { return view(st().items.find((r) => r.id === id)); }
export function listRuns(id) { return (st().runs[id] || []).map((x) => ({ ...x })); }

/** Nombre corto: si no se da, la primera frase de la instrucción cortada en una palabra entera (≤ 48 caracteres). */
function shortName(s) {
  const t = String(s || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?:;])\s|\s\(/)[0].replace(/[.:;]$/, '');
  if (t.length <= 48) return t;
  return t.slice(0, 48).replace(/\s+\S*$/, '') + '…';
}

export function createRoutine({ botId, name, instruction, trigger, enabled = true } = {}) {
  if (!botId) throw new Error('Indica qué bot es el dueño de la rutina.');
  const ins = String(instruction || '').trim();
  if (!ins) throw new Error('La rutina necesita una instrucción (qué debe hacer el bot).');
  const s = st();
  if (s.items.filter((r) => r.botId === botId).length >= LIMITS.perBot) throw new Error(`Un bot puede tener como máximo ${LIMITS.perBot} rutinas.`);
  const r = {
    id: uid('rtn_'), botId, name: shortName(name || ins), instruction: ins,
    trigger: normTrigger(trigger), enabled: enabled !== false, createdAt: Date.now(), updatedAt: Date.now(), lastRunAt: null, lastStatus: null, runCount: 0
  };
  r.next = r.enabled && r.trigger.type === 'schedule' ? nextRun(r.trigger.schedule) : null;
  if (r.trigger.type === 'schedule' && r.trigger.schedule.kind === 'once' && !nextRun(r.trigger.schedule)) throw new Error('Esa fecha ya pasó.');
  s.items.push(r);
  save('routines', s, true);
  arm(); notify({ type: 'routines' });
  return view(r);
}

export function updateRoutine(id, patch = {}) {
  const s = st();
  const r = s.items.find((x) => x.id === id);
  if (!r) throw new Error('Rutina no encontrada: ' + id);
  if (patch.name !== undefined) r.name = String(patch.name).trim().slice(0, 70) || r.name;
  if (patch.instruction !== undefined) { const t = String(patch.instruction).trim(); if (!t) throw new Error('La instrucción no puede quedar vacía.'); r.instruction = t; }
  if (patch.trigger !== undefined) { const key = r.trigger?.key; r.trigger = normTrigger(patch.trigger); if (r.trigger.type === 'webhook' && key && !patch.trigger.key) r.trigger.key = key; }
  if (patch.enabled !== undefined) r.enabled = !!patch.enabled;
  if (patch.botId) r.botId = patch.botId;
  r.updatedAt = Date.now();
  r.next = r.enabled && r.trigger.type === 'schedule' ? nextRun(r.trigger.schedule) : null;
  save('routines', s, true);
  arm(); notify({ type: 'routines' });
  return view(r);
}

export function setEnabled(id, on) { return updateRoutine(id, { enabled: !!on }); }

export function deleteRoutine(id) {
  const s = st();
  const n = s.items.length;
  s.items = s.items.filter((r) => r.id !== id);
  delete s.runs[id];
  save('routines', s, true);
  arm(); notify({ type: 'routines' });
  return s.items.length < n;
}

export function deleteForBot(botId) { for (const r of st().items.filter((x) => x.botId === botId)) deleteRoutine(r.id); }

export function webhookInfo(r) {
  const key = r.trigger?.key || '';
  const url = `http://127.0.0.1:${serverPort || 3821}/rutinas/${r.id}`;
  return { url, key, header: `Authorization: Bearer ${key}`, example: `curl -X POST ${url} -H "Authorization: Bearer ${key}" -d "texto del evento"` };
}

/** Nueva clave para el webhook (la anterior deja de valer). */
export function rotateKey(id) { const r = st().items.find((x) => x.id === id); if (!r || r.trigger.type !== 'webhook') throw new Error('Esa rutina no tiene webhook.'); return updateRoutine(id, { trigger: { type: 'webhook', key: newKey() } }); }

function pushRun(s, id, run) {
  const list = (s.runs[id] ||= []);
  list.unshift(run);
  if (list.length > LIMITS.runs) list.length = LIMITS.runs;
}

/**
 * Lanza una ejecución. Devuelve el registro al momento (estado "running"); `run.done` es una promesa con el resultado.
 * trigger: schedule | webhook | message | file | test
 */
export function runRoutine(id, { trigger = 'test', payload = null } = {}) {
  const s = st();
  const r = s.items.find((x) => x.id === id);
  if (!r) throw new Error('Rutina no encontrada: ' + id);
  if (!runner) throw new Error('El motor de rutinas aún no está listo.');
  const now = Date.now();
  // Una rutina no se solapa consigo misma (p. ej. el bot llamando a routine_test mientras la ejecuta).
  if ((s.runs[id] || []).some((x) => x.status === 'running' && now - x.at < 3 * 3600e3)) throw new Error('Esta rutina ya se está ejecutando; espera a que termine.');
  while (recent.length && now - recent[0].t > 3600e3) recent.shift();
  if (recent.length >= LIMITS.perHourTotal || recent.filter((x) => x.id === id).length >= LIMITS.perHourRoutine) throw new Error('Se superó el límite de ejecuciones por hora (300 en total, 200 por rutina). Inténtalo más tarde.');
  recent.push({ t: now, id });
  const run = { id: uid('run_'), at: now, trigger, status: 'running' };
  pushRun(s, id, run);
  r.lastRunAt = now; r.lastStatus = 'running'; r.runCount = (r.runCount || 0) + 1;
  save('routines', s, true);
  notify({ type: 'run', routineId: id, run });
  const done = (async () => {
    let res;
    try { res = await runner({ routine: view(r), run, payload, trigger }); }
    catch (e) { res = { status: 'failed', reason: e?.message || String(e) }; }
    Object.assign(run, { status: res?.status === 'succeeded' ? 'succeeded' : 'failed', reason: res?.reason || '', messageId: res?.messageId || null, chatId: res?.chatId || null, summary: String(res?.summary || '').slice(0, 600), endedAt: Date.now() });
    const live = st().items.find((x) => x.id === id);
    if (live) live.lastStatus = run.status;
    save('routines', st(), true);
    notify({ type: 'run', routineId: id, run });
    return run;
  })();
  Object.defineProperty(run, 'done', { value: done, enumerable: false });
  return run;
}

export function testRoutine(id) { return runRoutine(id, { trigger: 'test' }); }

/** Mensaje entrante por Telegram/Discord: lanza las rutinas con disparador de mensaje que coinciden. */
export function onChannelMessage({ channelId, text, from }) {
  const hits = st().items.filter((r) => r.enabled && r.trigger.type === 'message' && (!r.trigger.channelId || r.trigger.channelId === channelId) && (!r.trigger.phrase || norm(text).includes(norm(r.trigger.phrase))));
  const runs = [];
  for (const r of hits) { try { runs.push(runRoutine(r.id, { trigger: 'message', payload: `Mensaje de ${from || 'alguien'}: ${text}` })); } catch (e) { console.error('rutina por mensaje', e.message); } }
  return runs;
}

// ───────── Disparadores: horario, webhook y carpetas vigiladas ─────────
async function tick() {
  const s = st();
  const now = Date.now();
  let dirty = false;
  for (const r of s.items) {
    if (!r.enabled || r.trigger.type !== 'schedule' || !r.next || r.next > now) continue;
    if (now - r.next > MISSED_MS) pushRun(s, r.id, { id: uid('run_'), at: now, trigger: 'schedule', status: 'failed', reason: 'Omitida: Shadow Nexo estaba cerrado a esa hora.', endedAt: now });
    else { try { runRoutine(r.id, { trigger: 'schedule' }); } catch (e) { pushRun(s, r.id, { id: uid('run_'), at: now, trigger: 'schedule', status: 'failed', reason: e.message, endedAt: now }); } }
    if (r.trigger.schedule.kind === 'once') { r.enabled = false; r.next = null; } else r.next = nextRun(r.trigger.schedule, now);
    dirty = true;
  }
  if (dirty) { save('routines', s, true); notify({ type: 'routines' }); }
}

function globRe(p) { return new RegExp('^' + String(p || '*').split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i'); }

function arm() {
  const want = new Map(st().items.filter((r) => r.enabled && r.trigger.type === 'file').map((r) => [r.id, r]));
  for (const [id, w] of watchers) if (!want.has(id) || w._folder !== want.get(id).trigger.folder || w._pattern !== want.get(id).trigger.pattern) { try { w.close(); } catch { } watchers.delete(id); }
  for (const [id, r] of want) {
    if (watchers.has(id)) continue;
    try {
      const re = globRe(r.trigger.pattern);
      const pending = new Map();
      const w = fs.watch(r.trigger.folder, { persistent: false }, (ev, name) => {
        if (ev !== 'rename' || !name || !re.test(name) || /\.(crdownload|part|tmp|download)$/i.test(name)) return;
        clearTimeout(pending.get(name));
        pending.set(name, setTimeout(() => {
          pending.delete(name);
          const full = path.join(r.trigger.folder, name);
          let stt; try { stt = fs.statSync(full); } catch { return; }
          if (!stt.isFile() || Date.now() - Math.max(stt.birthtimeMs, stt.mtimeMs) > 120000) return;
          try { runRoutine(id, { trigger: 'file', payload: `Archivo nuevo: ${full} (${Math.round(stt.size / 1024)} KB)` }); } catch (e) { console.error('rutina por archivo', e.message); }
        }, 2500));
      });
      w.on('error', () => { try { w.close(); } catch { } watchers.delete(id); });
      w._folder = r.trigger.folder; w._pattern = r.trigger.pattern;
      watchers.set(id, w);
    } catch (e) { console.error('No se puede vigilar la carpeta', r.trigger.folder, e.message); }
  }
}

function startServer(port) {
  if (server) return;
  server = http.createServer((req, res) => {
    const reply = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
    const m = /^\/rutinas\/([\w-]+)\/?$/.exec(String(req.url || '').split('?')[0]);
    if (req.method !== 'POST' || !m) return reply(404, { ok: false, error: 'No encontrado' });
    const r = st().items.find((x) => x.id === m[1]);
    if (!r || r.trigger.type !== 'webhook') return reply(404, { ok: false, error: 'Rutina no encontrada' });
    const got = Buffer.from(String(req.headers.authorization || ''));
    const want = Buffer.from(`Bearer ${r.trigger.key}`);
    if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return reply(401, { ok: false, error: 'Clave incorrecta' });
    if (!r.enabled) return reply(409, { ok: false, error: 'La rutina está en pausa' });
    let body = '';
    req.on('data', (d) => { body += d; if (body.length > 100e3) { body = body.slice(0, 100e3); req.destroy(); } });
    req.on('end', () => {
      try { const run = runRoutine(r.id, { trigger: 'webhook', payload: body ? `Datos recibidos en el webhook:\n${body}` : null }); reply(200, { ok: true, run: run.id, status: 'started' }); }
      catch (e) { reply(429, { ok: false, error: e.message }); }
    });
  });
  server.on('error', (e) => { console.error('webhook de rutinas:', e.message); server = null; });
  server.listen(port, '127.0.0.1', () => { serverPort = server.address().port; });
  serverPort = port;
}

export function start({ port = 3821 } = {}) {
  const s0 = st();
  // Ejecuciones que quedaron «En curso» porque se cerró la app a mitad: pasan a fallidas con su motivo.
  let fixed = false;
  for (const list of Object.values(s0.runs)) for (const x of list) if (x.status === 'running') { x.status = 'failed'; x.reason = 'Interrumpida: Shadow Nexo se cerró mientras se ejecutaba.'; x.endedAt = x.endedAt || Date.now(); fixed = true; }
  for (const r of s0.items) if (r.lastStatus === 'running') { r.lastStatus = 'failed'; fixed = true; }
  if (fixed) save('routines', s0, true);
  arm();
  startServer(port);
  if (!timer) { timer = setInterval(() => tick().catch(() => { }), 20000); setTimeout(() => tick().catch(() => { }), 5000); }
}
export function stop() { if (timer) clearInterval(timer); timer = null; for (const w of watchers.values()) { try { w.close(); } catch { } } watchers.clear(); try { server?.close(); } catch { } server = null; }

// ───────── Compatibilidad: grabación de pasos con herramientas (la usa el motor de chat) ─────────
const recordings = new Map();
export function startRecording() { const id = uid('rec_'); recordings.set(id, { id, steps: [], startedAt: Date.now() }); return { recordingId: id }; }
export function recordStep(recordingId, { tool, args }) { const r = recordings.get(recordingId); if (r && r.steps.length < 200) r.steps.push({ tool, args }); }
export function isRecording(recordingId) { return !!recordingId && recordings.has(recordingId); }
export function cancelRecording(recordingId) { recordings.delete(recordingId); }
export function stopRecording(recordingId, { name, botId } = {}) {
  const r = recordings.get(recordingId);
  recordings.delete(recordingId);
  if (!r) throw new Error('No hay ninguna grabación con ese id.');
  if (!botId) return { steps: r.steps };
  return createRoutine({ botId, name: name || 'Rutina grabada', instruction: `Repite este flujo con tus herramientas: ${r.steps.map((x) => `${x.tool}(${JSON.stringify(x.args).slice(0, 120)})`).join(' → ')}`, trigger: { type: 'manual' } });
}
export function describe(r) { return `[${r.id}] ${r.name} · ${describeWhen(r)} · ${r.enabled ? 'activa' : 'en pausa'}${r.lastStatus ? ` · última: ${r.lastStatus}` : ''}`; }

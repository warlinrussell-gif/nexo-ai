// «Enseñar una tarea» — réplica de "Teach a task" de Grok Bot (docs.x.ai/grok-bot/skills-routines-and-automations).
// El usuario describe el resultado que quiere, hace el flujo UNA vez mientras Nexo graba la pantalla (una captura cada
// ~2 s, máx. 10 minutos, sin audio) y el bot redacta una skill con 6 partes: cuándo usarla, entradas y accesos, pasos,
// cómo validar, qué entregar y qué requiere aprobación. El usuario revisa el borrador, lo guarda en la biblioteca de
// skills (compartida por todos los bots) y lo prueba con un ejemplo seguro.
import fs from 'node:fs';
import path from 'node:path';
import { BrowserWindow, desktopCapturer, screen, nativeImage } from 'electron';
import { dir } from './paths.js';
import { uid } from './util.js';
import { saveSkill, getSkill } from './skills.js';
import { getBot } from './bots.js';
import { complete } from './providers.js';
import { llama } from './llama.js';

const MAX_MS = 10 * 60e3;      // como en Grok Bot: grabaciones de hasta 10 minutos
const EVERY_MS = 2000;
const MAX_FRAMES = 300;

let ctx = null;                // { engine, send, getSettings, mainWindow }
let rec = null;                // grabación en curso
let bar = null;                // ventanita con el cronómetro y "Detener"
let state = { status: 'idle' }; // idle | recording | drafting | ready | error

export function setup(o) { ctx = o; }

const emit = () => { try { ctx?.send?.('teach', status()); } catch { } };

export function status() {
  return {
    status: state.status, botId: state.botId || null, goal: state.goal || '',
    startedAt: state.startedAt || null, elapsedMs: rec ? Date.now() - rec.startedAt : (state.elapsedMs || 0),
    frames: rec ? rec.frames.length : (state.frames || 0), maxMs: MAX_MS,
    error: state.error || null, draft: state.draft || null, savedSkill: state.savedSkill || null
  };
}

export function draft() { return state.draft || null; }

/** Empieza a grabar. goal = el resultado que el usuario quiere conseguir con la tarea. */
export async function start({ botId, goal } = {}) {
  if (rec) throw new Error('Ya hay una grabación en curso: pulsa «Detener» en la barra de grabación.');
  const bot = botId ? getBot(botId) : null;
  if (botId && !bot) throw new Error('Bot no encontrado');
  const g = String(goal || '').trim();
  if (!g) throw new Error('Describe primero qué resultado quieres conseguir con esta tarea.');
  cleanup();
  const folder = dir('tmp', 'teach-' + uid(''));
  fs.mkdirSync(folder, { recursive: true });
  rec = { folder, frames: [], startedAt: Date.now(), lastBits: null, busy: false, wasMaximized: false };
  state = { status: 'recording', botId: bot?.id || null, goal: g, startedAt: rec.startedAt, folder };
  openBar();
  const mw = ctx?.mainWindow?.();
  if (mw && !mw.isDestroyed()) { rec.wasMaximized = mw.isMaximized(); mw.minimize(); }
  rec.timer = setInterval(() => { capture(); }, EVERY_MS);
  setTimeout(() => { capture(); }, 700);
  rec.limit = setTimeout(() => { stop().catch(() => { }); }, MAX_MS);
  emit();
  return status();
}

/** Termina la grabación y pide al modelo del bot el borrador de la skill (se avisa con el evento 'teach'). */
export async function stop() {
  if (!rec) return status();
  const r = rec;
  rec = null;
  clearInterval(r.timer); clearTimeout(r.limit);
  closeBar();
  restoreMain(r);
  await waitIdle(r);
  state = { ...state, status: 'drafting', elapsedMs: Date.now() - r.startedAt, frames: r.frames.length, error: null };
  emit();
  makeDraft(r)
    .then((d) => { state = { ...state, status: 'ready', draft: d }; emit(); })
    .catch((e) => { state = { ...state, status: 'error', error: e?.message || String(e) }; emit(); });
  return status();
}

/** Descarta la grabación o el borrador. */
export function cancel() {
  if (rec) { clearInterval(rec.timer); clearTimeout(rec.limit); restoreMain(rec); rec = null; }
  closeBar();
  cleanup();
  state = { status: 'idle' };
  emit();
  return status();
}

/** Guarda el borrador (revisado por el usuario) en la biblioteca de skills. */
export function save({ name, description, body } = {}) {
  const nm = String(name ?? state.draft?.name ?? '').trim();
  if (!nm) throw new Error('La skill necesita un nombre.');
  const b = String(body ?? state.draft?.body ?? '').trim();
  if (!b) throw new Error('La skill está vacía.');
  const desc = String(description ?? state.draft?.description ?? '').trim() || `Tarea enseñada: ${state.goal || nm}`;
  const id = saveSkill({ name: nm, description: desc, body: b });
  const botId = state.botId;
  cleanup();
  state = { status: 'idle', botId, savedSkill: id };
  emit();
  return { id, name: nm };
}

/** «Probar»: el bot sigue la skill con un ejemplo seguro en su conversación. */
export function test({ botId, skillId } = {}) {
  const bot = getBot(botId || state.botId);
  if (!bot) throw new Error('Elige el bot que debe probar la skill.');
  const sk = getSkill(skillId || state.savedSkill);
  if (!sk) throw new Error('Skill no encontrada.');
  const chatId = ctx.engine.ensureBotChat(bot);
  ctx.engine.enqueue(chatId, () => ctx.engine.send(chatId, {
    text: `/${sk.id} Prueba esta skill con un ejemplo seguro: síguela paso a paso sin enviar, publicar, borrar ni comprar nada (si un paso lo exige, detente ahí y dímelo). Al final dime qué funcionó, qué paso no está claro y qué datos te faltan.`,
    origin: { kind: 'teach-test', skillId: sk.id }
  })).catch((e) => console.error('probar skill', e?.message || e));
  return { chatId };
}

// ───────── Captura de pantalla ─────────
async function grab(maxWidth = 1024) {
  const d = screen.getPrimaryDisplay();
  const physW = Math.round(d.size.width * d.scaleFactor), physH = Math.round(d.size.height * d.scaleFactor);
  const k = Math.min(1, maxWidth / physW);
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(physW * k), height: Math.round(physH * k) } });
  const src = sources.find((s) => String(s.display_id) === String(d.id)) || sources[0];
  if (!src || src.thumbnail.isEmpty()) throw new Error('No se pudo capturar la pantalla');
  return src.thumbnail;
}

/** Diferencia media (0–255) entre dos miniaturas: casi 0 = la pantalla no cambió. */
function diff(a, b) {
  if (!a || !b || a.length !== b.length) return 255;
  let s = 0;
  for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
  return s / (a.length / 4) / 3;
}

async function capture() {
  const r = rec;
  if (!r || r.busy || r.frames.length >= MAX_FRAMES) return;
  r.busy = true;
  try {
    const img = await grab(1024);
    if (rec !== r) return;
    const bits = img.resize({ width: 64, height: 36, quality: 'good' }).toBitmap();
    if (r.lastBits && diff(bits, r.lastBits) < 1.2) return; // pantalla sin cambios: no se guarda
    r.lastBits = bits;
    const file = path.join(r.folder, `${String(r.frames.length).padStart(3, '0')}.jpg`);
    fs.writeFileSync(file, img.toJPEG(72));
    r.frames.push({ t: Date.now() - r.startedAt, file });
  } catch (e) {
    r.lastError = e?.message || String(e);
  } finally {
    r.busy = false;
  }
}

async function waitIdle(r) { for (let i = 0; i < 40 && r.busy; i++) await new Promise((x) => setTimeout(x, 100)); }

/** Elige hasta n capturas repartidas por la grabación (siempre la primera y la última). */
function pickFrames(frames, n) {
  if (frames.length <= n) return frames.slice();
  const out = [];
  for (let i = 0; i < n; i++) out.push(frames[Math.round((i * (frames.length - 1)) / (n - 1))]);
  return [...new Set(out)];
}

// ───────── Borrador de la skill ─────────
async function makeDraft(r) {
  if (!r.frames.length) throw new Error(r.lastError ? `No se pudo capturar la pantalla: ${r.lastError}` : 'No se capturó ninguna imagen. Vuelve a intentarlo y haz la tarea con la grabación en marcha.');
  const bot = state.botId ? getBot(state.botId) : null;
  const engine = ctx.engine;
  const ref = bot?.model || await engine.defaultModelRef();
  const resolved = await engine.resolveTarget(ref);
  const vision = resolved.target.vision !== false;
  const local = !!resolved.localId;
  // Con contexto pequeño caben menos imágenes (cada captura son ~600–900 tokens en un modelo local con visión).
  const ctxSize = resolved.ctx || 8192;
  const maxImgs = !local ? 12 : ctxSize >= 32768 ? 12 : ctxSize >= 16000 ? 7 : 3;
  const pick = vision ? pickFrames(r.frames, maxImgs) : [];
  const secs = Math.round((Date.now() - r.startedAt) / 1000);
  const dur = secs >= 60 ? `${Math.floor(secs / 60)} min ${secs % 60} s` : `${secs} s`;
  const intro = [
    `Eres «${bot?.name || 'Nexo'}». El usuario te ha enseñado una tarea haciéndola UNA vez en su PC mientras se grababa su pantalla (${r.frames.length} capturas en ${dur}).`,
    `Resultado que quiere conseguir: ${state.goal}`,
    vision ? `Abajo van ${pick.length} capturas en orden, con el segundo en que se tomaron. Fíjate en qué programa o web usa, qué botones pulsa, qué campos rellena y qué resultado obtiene.` : 'Tu modelo no puede ver imágenes: redacta la skill a partir del resultado descrito y marca con [COMPROBAR] los pasos que debas confirmar con el usuario.',
    '',
    'Redacta una SKILL reutilizable en español, en Markdown, para repetir esta tarea tú solo en el futuro. Empieza con estas dos líneas:',
    'NOMBRE: <nombre corto, en minúsculas y con guiones>',
    'DESCRIPCIÓN: <una frase que diga cuándo usar la skill>',
    'y después EXACTAMENTE estas secciones:',
    '## Cuándo usarla', '## Entradas y accesos', '## Pasos', '## Cómo validar', '## Qué entregar', '## Qué requiere aprobación',
    '',
    'Reglas: pasos numerados, concretos y repetibles (qué app o web, qué botón o campo, qué datos). No copies contraseñas, códigos, números de cuenta ni datos personales que aparezcan en las capturas: usa marcadores como <cliente> o <fecha>. Lo que no se vea claro, escríbelo como pregunta en «Entradas y accesos». En «Qué requiere aprobación» pon todo lo que envíe, publique, borre, pague o cambie cuentas.'
  ].join('\n');
  const content = [{ type: 'text', text: intro }];
  for (const f of pick) {
    let img = nativeImage.createFromPath(f.file);
    if (local && img.getSize().width > 768) img = img.resize({ width: 768, quality: 'good' });
    content.push({ type: 'text', text: `Captura (segundo ${Math.round(f.t / 1000)}):` });
    content.push({ type: 'image', mime: 'image/jpeg', data: img.toJPEG(70).toString('base64') });
  }
  if (local) llama.acquire(resolved.localId);
  let out = '';
  try { out = await complete(resolved.target, [{ role: 'user', content }], { maxTokens: 2500, temperature: 0.2, reasoningEffort: 'none' }); }
  finally { if (local) llama.release(resolved.localId); }
  if (!out.trim()) throw new Error('El modelo no devolvió ningún borrador. Prueba con otro modelo (mejor uno con visión) o vuelve a grabar.');
  return { ...parseDraft(out), frames: r.frames.length, used: pick.length, vision, model: resolved.label, goal: state.goal };
}

function parseDraft(out) {
  let t = String(out).replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^```(?:markdown|md)?\s*/i, '').replace(/```\s*$/, '').trim();
  const nm = /^\s*\**NOMBRE\**\s*:\s*(.+)$/im.exec(t);
  const ds = /^\s*\**DESCRIPCI[OÓ]N\**\s*:\s*(.+)$/im.exec(t);
  t = t.replace(/^\s*\**NOMBRE\**\s*:.*$/im, '').replace(/^\s*\**DESCRIPCI[OÓ]N\**\s*:.*$/im, '').trim();
  const slug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
  const name = slug(nm?.[1]?.replace(/[`*<>]/g, '')) || slug(state.goal) || 'tarea-ensenada';
  const description = (ds?.[1] || `Repite la tarea enseñada: ${state.goal}`).replace(/[`*]/g, '').trim().slice(0, 300);
  return { name, description, body: t };
}

// ───────── Ventanita de grabación (siempre encima, excluida de las capturas) ─────────
function openBar() {
  closeBar();
  const d = screen.getPrimaryDisplay();
  const W = 380, H = 58;
  bar = new BrowserWindow({
    width: W, height: H, x: Math.round(d.workArea.x + d.workArea.width - W - 18), y: d.workArea.y + 14,
    frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: true, resizable: false, movable: true,
    focusable: true, hasShadow: false, show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false }
  });
  bar.setAlwaysOnTop(true, 'screen-saver');
  try { bar.setContentProtection(true); } catch { } // no sale en las capturas
  // Los botones "navegan" a una URL ficticia que se intercepta aquí: la página no tiene acceso a la API de Nexo.
  bar.webContents.on('will-navigate', (e, url) => {
    e.preventDefault();
    if (/\/stop$/.test(url)) stop().catch(() => { });
    else if (/\/cancel$/.test(url)) cancel();
  });
  bar.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  bar.on('closed', () => { bar = null; });
  bar.once('ready-to-show', () => bar?.showInactive());
  bar.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(barHtml(rec.startedAt)));
}

function closeBar() { try { if (bar && !bar.isDestroyed()) bar.close(); } catch { } bar = null; }

function restoreMain(r) {
  const mw = ctx?.mainWindow?.();
  if (!mw || mw.isDestroyed()) return;
  try { if (mw.isMinimized()) mw.restore(); if (r?.wasMaximized) mw.maximize(); mw.show(); mw.focus(); } catch { }
}

function cleanup() {
  const f = state.folder;
  if (f && fs.existsSync(f)) { try { fs.rmSync(f, { recursive: true, force: true }); } catch { } }
  if (state.folder) state.folder = null;
}

function barHtml(startedAt) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;height:100%;background:transparent;font:13px/1.2 "Segoe UI",system-ui,sans-serif;color:#f4f4f5;-webkit-user-select:none;user-select:none;overflow:hidden}
  .b{-webkit-app-region:drag;margin:4px;height:50px;box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:0 8px 0 14px;border-radius:14px;background:rgba(24,24,32,.86);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(14px);box-shadow:0 6px 24px rgba(0,0,0,.35)}
  .dot{width:10px;height:10px;border-radius:50%;background:#ef4444;box-shadow:0 0 0 0 rgba(239,68,68,.7);animation:p 1.6s infinite}
  @keyframes p{0%{box-shadow:0 0 0 0 rgba(239,68,68,.6)}70%{box-shadow:0 0 0 9px rgba(239,68,68,0)}100%{box-shadow:0 0 0 0 rgba(239,68,68,0)}}
  .t{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}.t b{font-weight:600;font-size:13px}.t span{font-size:11px;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  a{-webkit-app-region:no-drag;text-decoration:none;color:#fff;border-radius:10px;padding:8px 12px;font-weight:600;font-size:12px;cursor:pointer}
  .s{background:#ef4444}.s:hover{background:#dc2626}.c{color:#d4d4d8;padding:8px 9px}.c:hover{background:rgba(255,255,255,.1)}
  </style></head><body><div class="b"><div class="dot"></div><div class="t"><b>Grabando · <span id="tm" style="font-size:13px;opacity:1">00:00</span></b><span>Haz la tarea una vez. Pulsa Detener al terminar.</span></div>
  <a class="s" href="https://nexo.teach/stop" title="Detener y redactar la skill">■ Detener</a><a class="c" href="https://nexo.teach/cancel" title="Descartar la grabación">✕</a></div>
  <script>const t0=${Number(startedAt) || Date.now()},max=${MAX_MS};const el=document.getElementById('tm');function f(){const s=Math.floor((Date.now()-t0)/1000),r=Math.max(0,Math.floor((max-(Date.now()-t0))/1000));el.textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')+(r<60?' (quedan '+r+' s)':'');}f();setInterval(f,500);</script></body></html>`;
}

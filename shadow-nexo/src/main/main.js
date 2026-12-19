// Nexo AI — proceso principal de Electron
import { app, BrowserWindow, ipcMain, dialog, shell, Tray, Menu, globalShortcut, nativeImage, protocol, net, session, nativeTheme, screen, Notification } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inspect } from 'node:util';

import * as paths from './paths.js';
import { load, save, encrypt, decrypt, flushAll, resetCache } from './store.js';
import { scanHardware, liveStats } from './hardware.js';
import { downloads } from './downloads.js';
import * as runtimes from './runtimes.js';
import * as models from './models.js';
import { llama } from './llama.js';
import * as providers from './providers.js';
import { mcp, MCP_PRESETS } from './mcp.js';
import { CONNECTORS, connectorsState } from './conectores.js';
import * as skills from './skills.js';
import * as agents from './agents.js';
import * as chats from './chats.js';
import { Engine, chatUsageTotals } from './engine.js';
import * as codepanel from './codepanel.js';
import { listCommands, completePaths } from './commands.js';
import { PERMISSION_MODES, normMode } from './permrules.js';
import { backgroundList, backgroundKill } from './tools.js';
import { isTrusted, projectSettings } from './projectcfg.js';
import * as opencode from './opencode.js';
import { browser, setBrowserEngine, closeBrowserEngine } from './browser.js';
import { urlArg } from './browser-tool.js';
import { extBridge, BRIDGE_PORT } from './ext-bridge.js';
import crypto from 'node:crypto';
import * as plugins from './plugins.js';
import * as memfs from './memfs.js';
import * as voice from './voice.js';
import { shutdownInput } from './computer.js';
import { qualcomm } from './qualcomm.js';
import * as binarios from './binarios.js';
import { desbloqueo, RECETAS } from './desbloqueo.js';
import { agente } from './agente.js';
import * as scheduler from './scheduler.js';
import * as bots from './bots.js';
import * as routines from './routines.js';
import * as messaging from './messaging.js';
import * as teach from './teach.js';
import { AGENTE_UI } from './agente-ui.js';
import { planModel, planMulti, staticBudget, recommendContext } from '../shared/fit.js';
import { uid, isWin, isMac, dirSize } from './util.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.join(__dirname, '..', '..');
const RENDERER = path.join(APP_ROOT, 'dist', 'renderer', 'index.html');
const ICON = path.join(APP_ROOT, 'resources', isWin ? 'icon.ico' : 'icon.png');

// Copia de trabajo: nombre, appId y datos de usuario propios para no chocar con la instalación real.
const DEV_COPY = fs.existsSync(path.join(APP_ROOT, 'dev-copy.json'));
const DEV = DEV_COPY ? JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'dev-copy.json'), 'utf8')) : null;
if (DEV?.userData) app.setPath('userData', DEV.userData);
app.setName(DEV?.name || 'Shadow Nexo');
if (isWin) app.setAppUserModelId(DEV?.appId || 'ai.shadow.nexo');
fixPath();

/** Añade al PATH las ubicaciones habituales de Node, Python, uv, etc. (las apps de escritorio no siempre heredan el PATH del shell). */
function fixPath() {
  const home = os.homedir();
  const extra = isWin
    ? [path.join(process.env.APPDATA || '', 'npm'), path.join(home, '.local', 'bin'), path.join(home, '.cargo', 'bin'), path.join(home, '.bun', 'bin'), path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python313'), path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python312'), path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps'), 'C:\\Program Files\\nodejs', 'C:\\Program Files\\Git\\cmd']
    : ['/usr/local/bin', '/opt/homebrew/bin', '/opt/homebrew/sbin', '/usr/bin', '/bin', '/usr/sbin', '/sbin', path.join(home, '.local', 'bin'), path.join(home, '.cargo', 'bin'), path.join(home, '.bun', 'bin'), path.join(home, '.volta', 'bin'), path.join(home, '.deno', 'bin')];
  try {
    const nvm = path.join(home, '.nvm', 'versions', 'node');
    if (fs.existsSync(nvm)) for (const v of fs.readdirSync(nvm).sort().reverse().slice(0, 1)) extra.push(path.join(nvm, v, 'bin'));
  } catch { }
  const key = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') || 'PATH';
  const parts = (process.env[key] || '').split(path.delimiter).filter(Boolean);
  for (const d of extra) if (d && !parts.includes(d) && fs.existsSync(d)) parts.push(d);
  process.env[key] = parts.join(path.delimiter);
}
protocol.registerSchemesAsPrivileged([{ scheme: 'nexo', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true } }]);

// ───────────────── Extensión de Chrome de Nexo ("Mi Chrome") ─────────────────
function extCode() {
  const s = getSettings();
  if (!s.browser?.extCode) { s.browser = { ...s.browser, extCode: crypto.randomBytes(9).toString('base64url') }; save('settings', s, true); }
  return s.browser.extCode;
}
function extFolder() { return paths.dir('extension'); }
function startExtBridge() {
  try { fs.cpSync(path.join(paths.resourcesDir(), 'nexo-extension'), extFolder(), { recursive: true }); } catch (e) { console.error('extensión:', e.message); }
  extBridge.on('error', (e) => console.error('puente de la extensión:', e.message));
  extBridge.on('state', (c) => {
    send('ext-state', { connected: c });
    // En cuanto la extensión está conectada, "Mi Chrome" pasa a ser el navegador de los agentes (con grupo de pestañas, puntero y clics reales).
    const s = getSettings();
    if (c && s.browser?.engine !== 'extension' && !s.browser?.engineChosen) {
      s.browser = { ...s.browser, engine: 'extension' }; save('settings', s, true); setBrowserEngine('extension');
      send('toast', { type: 'success', text: 'Extensión de Chrome conectada: los agentes ahora usan tu Chrome.' });
    }
  });
  extBridge.on('stop', () => { for (const id of engine?.runs.keys() || []) engine.stop(id); }); // botón "Detener" de la página
  // Chrome mantiene en memoria la versión antigua de la extensión hasta que se recarga
  let extAsked = false;
  extBridge.on('state', async (c) => {
    if (!c || extAsked) return;
    try {
      const want = JSON.parse(fs.readFileSync(path.join(extFolder(), 'manifest.json'), 'utf8')).version;
      const have = (await extBridge.call('ping', {}, 8000))?.version;
      if (!want || !have || have === want) return;
      extAsked = true;
      try { await extBridge.call('reload', {}, 5000); }
      catch { send('toast', { type: 'info', text: `Hay una versión nueva de la extensión (${have} → ${want}). Ábrela en chrome://extensions y pulsa recargar, o reinicia Chrome.` }); }
    } catch { /* sin extensión o sin manifiesto: nada que hacer */ }
  });
  extBridge.start(extCode());
}

// Solo http(s) y mailto desde la interfaz: nunca file:, ms-*:, etc.
const openSafe = (u) => (/^(https?:|mailto:)/i.test(String(u)) ? shell.openExternal(String(u)) : undefined);

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

let win = null, overlay = null, tray = null, quitting = false, initialized = false, engine = null;
let lastUi = { view: 'chat' };   // última vista (para app_state)
const pendingApprovals = new Map();
const pendingQuestions = new Map();

const DEFAULT_SETTINGS = {
  theme: 'dark', accent: '#7a4be0', palette: 'nexo', background: 'none', processView: 'hidden', fontScale: 1, sendOnEnter: true, showReasoning: true, compact: false,
  defaultModel: null, defaultAgent: 'assistant', customInstructions: '', workspace: '',
  permissions: { mode: 'smart' }, toolsEnabled: true, reasoningEffort: 'auto',
  ctx: 8192, autoCtx: true, autoCompact: true, hooks: [], opencode: { path: '', model: '', autoApprove: false }, kvType: 'f16', threads: 0, parallel: 1, autoUnloadMinutes: 30, reserveVramMB: 700, autoSwap: true, backendOverride: '',
  voice: { stt: 'whisper-local', whisperModel: 'small-q5_1', language: 'es', tts: 'system', systemVoice: '', piperVoice: 'es_MX-claude-high', openaiVoice: 'alloy', elevenVoice: '', rate: 1, autoSpeak: false, wakeWord: 'jarvis', jarvisAgent: 'jarvis', jarvisModel: '', hotkey: 'CommandOrControl+Shift+Space', vadThreshold: 0.5, silenceMs: 700, inputDevice: '', outputDevice: '', pttKey: 'F8' },
  web: { searchEngine: 'auto', searxngUrl: '' },
  computer: { hideWindow: true, maxScreenshotWidth: 1366, screenshotAfterAction: true },
  browser: { autoOpen: true, engine: 'embedded' },
  closeToTray: true, launchAtLogin: false, setupDone: false,
  secrets: { hfToken: '', brave: '', tavily: '', elevenlabs: '' }
};

const getSettings = () => load('settings', DEFAULT_SETTINGS);
const secret = (k) => decrypt(getSettings().secrets?.[k] || '');

function send(channel, payload) {
  for (const w of [win, overlay]) if (w && !w.isDestroyed()) w.webContents.send('nexo:event', channel, payload);
}

// ───────────────── Registro de errores en NexoData/logs/main.log ─────────────────
let fileLogInstalled = false;
function installFileLog() {
  if (fileLogInstalled) return;
  let file;
  try { file = path.join(paths.dir('logs'), 'main.log'); } catch { return; }
  fileLogInstalled = true;
  try { if (fs.existsSync(file) && fs.statSync(file).size > 5e6) fs.renameSync(file, file + '.old'); } catch { }
  const fmt = (a) => (typeof a === 'string' ? a : inspect(a, { depth: 4, breakLength: 160 }));
  const write = (lvl, args) => { try { fs.appendFileSync(file, `[${new Date().toISOString()}] ${lvl} ${args.map(fmt).join(' ')}\n`); } catch { } };
  for (const lvl of ['error', 'warn']) {
    const orig = console[lvl].bind(console);
    console[lvl] = (...a) => { orig(...a); write(lvl.toUpperCase(), a); };
  }
  write('INFO', [`Shadow Nexo ${app.getVersion()} iniciado (Electron ${process.versions.electron}, ${process.platform})`]);
}

// ───────────────── Inicialización tras elegir carpeta de datos ─────────────────
async function initCore() {
  if (initialized) return;
  initialized = true;
  paths.ensureDirs();
  installFileLog();
  const s = getSettings();
  if (!s.workspace) { s.workspace = paths.dir('workspace'); save('settings', s); }
  // Interfaz 1.2: el morado anterior era el acento por defecto; si nunca se cambió, pasa al nuevo tono cálido
  if ((s.uiVersion || 1) < 2) { if (!s.accent || s.accent === '#8b5cf6') s.accent = '#d97757'; s.uiVersion = 2; save('settings', s, true); }
  if ((s.uiVersion || 1) < 3) { if (!s.accent || s.accent === '#d97757') s.accent = '#7a4be0'; s.palette = s.palette || 'nexo'; s.background = s.background || 'none'; s.uiVersion = 3; save('settings', s, true); }
  downloads.init();
  downloads.headersFor = (url) => (/huggingface\.co/.test(url) && secret('hfToken') ? { Authorization: `Bearer ${secret('hfToken')}` } : {});
  downloads.on('update', (j) => send('downloads', j));
  qualcomm.on('log', (e) => send('qc-log', e));
  qualcomm.on('done', (e) => send('qc-done', e));
  desbloqueo.on('log', (e) => send('ul-log', e));
  desbloqueo.on('done', (e) => send('ul-done', e));
  agente.on('log', (e) => send('agente-log', e));
  agente.on('done', (e) => send('agente-done', e));
  downloads.on('done', () => send('models-changed', {}));
  models.setHfTokenGetter(() => secret('hfToken'));
  voice.setElevenKey(secret('elevenlabs'));
  llama.getHardware = () => scanHardware();
  llama.getSettings = () => getSettings();
  llama.on('change', (list) => send('llama', list));
  llama.on('warn', (text) => send('toast', { type: 'info', text }));
  mcp.on('change', (list) => send('mcp', list));
  browser.on('state', (st) => send('browser-state', st));
  browser.on('request-open', () => { if (getSettings().browser?.autoOpen !== false) send('browser-open', {}); });
  try { skills.seedSkills(); } catch (e) { console.error('skills', e); }
  engine = new Engine({
    getSettings, getHardware: () => scanHardware(), requestApproval, askUser,
    webKeys: () => ({ brave: secret('brave'), tavily: secret('tavily') }),
    // El modelo puede controlar la propia interfaz desde el chat:
    appCall: (method, ...a) => {
      const fn = api[method];
      if (typeof fn !== 'function') throw new Error('Comando no encontrado: ' + method + '. Usa app_state para ver los comandos disponibles.');
      return fn(...a);
    },
    // Navegación: click en el elemento de la barra lateral que coincide con la sección (robusto para las secciones extra de Shadow).
    navigate: (view, params) => {
      lastUi = { ...lastUi, view, ...(params || {}) };
      try {
        if (win && !win.isDestroyed()) {
          const labels = { chat: 'chat', models: 'modelos', agents: 'agentes', skills: 'skills', mcp: 'mcp', hardware: 'equipo', settings: 'ajustes', qualcomm: 'qualcomm', binarios: 'binarios', desbloqueos: 'desbloqueos', notas: 'notas', agente: 'agente' };
          const lbl = labels[view] || String(view);
          const js = '(()=>{const t=' + JSON.stringify(lbl) + ';const els=[...document.querySelectorAll("button,a,[role=button],li,.nav-item")];const el=els.find(e=>{const x=(e.textContent||"").trim().toLowerCase();return x===t||x.startsWith(t);});if(el){el.click();return true;}return false;})()';
          win.webContents.executeJavaScript(js).catch(() => { });
        }
      } catch { }
      return { ok: true, view };
    },
    uiState: () => ({
      current: lastUi,
      sections: ['chat', 'models', 'agents', 'skills', 'mcp', 'hardware', 'settings', 'qualcomm', 'binarios', 'desbloqueos', 'notas', 'agente'],
      modelsTabs: ['discover', 'local', 'multi', 'engine'],
      settingsTabs: ['general', 'providers', 'models', 'agents', 'voice', 'web', 'memory', 'plugins', 'storage', 'about'],
      commands: Object.keys(api)
    })
  });
  engine.on('message', (p) => send('message', p));
  engine.on('chat-meta', (p) => send('chat-meta', p));
  engine.on('run-end', (p) => { send('run-end', p); endComputerUse(); });
  engine.on('computer-use', () => startComputerUse());
  // Avisos del motor (p. ej. terminó un proceso en segundo plano)
  engine.on('notify', (p) => { send('toast', { type: 'info', text: p.text }); send('code-notify', p); });
  // Bots (réplica de Grok Bot): cada bot tiene UNA conversación propia; al borrarlo se van su chat y sus rutinas.
  bots.setHooks({
    createChatFor: (b) => engine.ensureBotChat(b),
    deleteFor: (b) => {
      try { routines.deleteForBot(b.id); } catch (e) { console.error('rutinas del bot', e); }
      if (b.chatId) { engine.stop(b.chatId); chats.deleteChat(b.chatId); }
      send('bots-changed', { deleted: b.id });
    }
  });
  teach.setup({ engine, send, getSettings, preload: path.join(__dirname, 'preload.cjs'), renderer: RENDERER, mainWindow: () => win });
  // Rutinas: cada ejecución es un mensaje en la conversación propia del bot dueño (como en Grok Bot); el resultado
  // (Correcta / Fallida + motivo) queda en el historial de la rutina.
  routines.setRunner(async ({ routine, run, payload, trigger }) => {
    const bot = bots.getBot(routine.botId);
    if (!bot) throw new Error('El bot de esta rutina ya no existe.');
    const chatId = engine.ensureBotChat(bot);
    const label = { schedule: 'horario', webhook: 'webhook', message: 'mensaje', file: 'archivo nuevo', test: 'prueba', manual: 'manual' }[trigger] || trigger;
    const text = `⏰ Rutina «${routine.name}» (${label})\n\nEs una ejecución automática: haz AHORA la instrucción tú mismo con tus herramientas, sin preguntar ni crear, probar o cambiar rutinas. Al terminar, escribe el resultado final para el usuario.\n\nInstrucción:\n${routine.instruction}${payload ? `\n\n[Datos del evento]\n${String(payload).slice(0, 20000)}` : ''}`;
    const msg = await engine.enqueue(chatId, () => engine.send(chatId, { text, origin: { kind: 'routine', routineId: routine.id, runId: run.id, trigger } }));
    const ok = msg?.status === 'done';
    const summary = Engine.textOf(msg);
    notifyRoutine(bot, routine, ok, summary, chatId);
    return { status: ok ? 'succeeded' : 'failed', reason: ok ? '' : (msg?.error || (msg?.status === 'stopped' ? 'Detenida por el usuario.' : 'El bot no terminó la tarea.')), messageId: msg?.id, chatId, summary };
  });
  routines.onChange((ev) => send('routines-changed', ev));
  try { routines.start({ port: Number(s.routinesPort) || 3821 }); } catch (e) { console.error('rutinas', e); }
  scanHardware().catch(() => { });
  mcp.connectAll().catch(() => { });
  autoDetectLocalServers().catch(() => { });
  providers.onProvidersChange(() => send('providers-changed', {}));
  providers.refreshLimits().catch(() => { });
}

async function autoDetectLocalServers() {
  const list = providers.listProviders();
  for (const [type, url] of [['ollama', 'http://127.0.0.1:11434/v1/models'], ['lmstudio', 'http://127.0.0.1:1234/v1/models']]) {
    if (list.find((p) => p.type === type)) continue;
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (r.ok) { const p = providers.upsertProvider({ type }); await providers.fetchModels(p.id).catch(() => { }); send('providers-changed', {}); }
    } catch { }
  }
}

// ───────────────── Aprobaciones de herramientas ─────────────────
function requestApproval(req, signal) {
  return new Promise((resolve) => {
    const id = uid('ap_');
    const done = (decision) => { if (!pendingApprovals.has(id)) return; pendingApprovals.delete(id); send('approval-done', { id }); resolve(decision); };
    pendingApprovals.set(id, done);
    // Si el usuario pulsa "Detener" mientras esta herramienta espera aprobación, no debe quedarse colgada.
    signal?.addEventListener('abort', () => done('deny'), { once: true });
    send('approval', { id, ...req });
    if (win && !win.isVisible() && !overlay) { win.show(); }
    if (win && !win.isFocused() && !overlay) win.flashFrame(true);
  });
}

// ───────────────── Preguntas del agente al usuario (ask_user) ─────────────────
function askUser(req, signal) {
  return new Promise((resolve) => {
    const id = uid('q_');
    const done = (answer) => { if (!pendingQuestions.has(id)) return; pendingQuestions.delete(id); send('question-done', { id }); resolve(answer); };
    pendingQuestions.set(id, done);
    signal?.addEventListener('abort', () => done(null), { once: true });
    send('question', { id, ...req });
    if (win && !win.isVisible() && !overlay) win.show();
    if (win && !win.isFocused() && !overlay) win.flashFrame(true);
  });
}

// ───────────────── Control del PC: superposición de seguridad ─────────────────
let computerActive = false, wasMinimized = false;
function startComputerUse() {
  if (computerActive) return;
  computerActive = true;
  const s = getSettings();
  if (s.computer?.hideWindow !== false && win && !win.isMinimized()) { wasMinimized = true; win.minimize(); }
  const d = screen.getPrimaryDisplay();
  overlay = new BrowserWindow({
    width: 460, height: 64, x: Math.round(d.workArea.x + d.workArea.width / 2 - 230), y: d.workArea.y + 12,
    frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: true, resizable: false, focusable: true, hasShadow: false, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, backgroundThrottling: false }
  });
  overlay.setAlwaysOnTop(true, 'screen-saver');
  try { overlay.setContentProtection(true); } catch { }
  overlay.loadFile(RENDERER, { hash: 'overlay' });
  overlay.once('ready-to-show', () => overlay?.showInactive());
  overlay.on('closed', () => { overlay = null; });
  try { globalShortcut.register('CommandOrControl+Alt+Q', () => { for (const id of engine.runs.keys()) engine.stop(id); }); } catch { }
}
function endComputerUse() {
  if (!computerActive) return;
  if (engine && engine.runs.size) return;
  computerActive = false;
  try { globalShortcut.unregister('CommandOrControl+Alt+Q'); } catch { }
  if (overlay && !overlay.isDestroyed()) overlay.close();
  overlay = null;
  if (wasMinimized && win) { win.restore(); win.focus(); }
  wasMinimized = false;
}

// ───────────────── Utilidades de archivos adjuntos ─────────────────
const TEXT_EXT = /\.(txt|md|markdown|json|jsonl|csv|tsv|xml|html?|css|scss|js|jsx|ts|tsx|mjs|cjs|py|rb|go|rs|java|kt|c|h|cpp|hpp|cs|php|sh|bat|ps1|yml|yaml|toml|ini|cfg|conf|log|sql|swift|lua|r|m|vue|svelte|tex|srt|vtt|env|gitignore|dockerfile)$/i;
const IMG_MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.bmp': 'image/bmp' };
function fileToAttachment(p) {
  const st = fs.statSync(p);
  const ext = path.extname(p).toLowerCase();
  const name = path.basename(p);
  if (IMG_MIME[ext] && st.size < 20e6) return { kind: 'image', name, mime: IMG_MIME[ext], data: fs.readFileSync(p).toString('base64'), size: st.size };
  if ((TEXT_EXT.test(name) || st.size < 2e5) && st.size < 5e6) {
    const buf = fs.readFileSync(p);
    if (!buf.subarray(0, 4000).includes(0)) return { kind: 'text', name, text: buf.toString('utf8'), size: st.size, path: p };
  }
  return { kind: 'file', name, path: p, size: st.size };
}

// Bot tal como lo ve la interfaz: con su trabajo en una línea, cuántas rutinas tiene y si está respondiendo ahora.
function botView(b) {
  if (!b) return null;
  const rts = routines.listRoutines({ botId: b.id });
  return {
    ...b, job: bots.jobOf(b), memoryCount: b.memory?.length || 0,
    routinesCount: rts.length, routinesActive: rts.filter((r) => r.enabled).length,
    running: !!(b.chatId && engine?.runs.has(b.chatId))
  };
}

// Aviso de una rutina terminada: toast en la app y notificación del sistema si la ventana no está a la vista.
function notifyRoutine(bot, routine, ok, summary, chatId) {
  if (!bot || bot.notifications === false) return;
  const title = `${bot.picture?.emoji || '🤖'} ${bot.name} · ${ok ? 'rutina terminada' : 'rutina fallida'}`;
  const body = `«${routine.name}»${summary ? `: ${String(summary).replace(/\s+/g, ' ').slice(0, 160)}` : ''}`;
  send('toast', { type: ok ? 'success' : 'error', text: `${title}: ${body}` });
  try {
    if (Notification.isSupported() && (!win || !win.isVisible() || !win.isFocused())) {
      const n = new Notification({ title, body, silent: false });
      n.on('click', () => { if (win) { win.show(); win.focus(); } send('open-chat', { chatId }); });
      n.show();
    }
  } catch { }
}

// ───────────────── API expuesta a la interfaz ─────────────────
const api = {
  // App
  'app.info': () => ({ version: app.getVersion(), platform: process.platform, arch: process.arch, configured: paths.isConfigured(), dataDir: paths.getDataDir(), defaultDataDir: paths.defaultDataDir(), isPackaged: app.isPackaged, home: os.homedir(), electron: process.versions.electron }),
  'app.chooseFolder': async (title, defaultPath) => { const r = await dialog.showOpenDialog(win, { title: title || 'Elegir carpeta', defaultPath, properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? null : r.filePaths[0]; },
  'app.setDataDir': async (d, { move } = {}) => {
    const old = paths.getDataDir();
    if (move && old && old !== d) {
      await llama.stopAll(); await voice.stopWhisper();
      flushAll(); chats.flushChats();
      fs.cpSync(old, d, { recursive: true, force: false, errorOnExist: false });
    }
    paths.setDataDir(d);
    if (initialized && old !== d) { resetCache(); app.relaunch(); app.exit(0); return d; }
    await initCore();
    return d;
  },
  'app.disk': (p) => paths.diskFree(p || paths.getDataDir() || os.homedir()),
  'app.storage': () => ({ models: dirSize(paths.dir('models')), runtimes: dirSize(paths.dir('runtimes')), voice: dirSize(paths.dir('voice')), chats: dirSize(paths.dir('chats')) + dirSize(paths.dir('attachments')), disk: paths.diskFree(paths.getDataDir()) }),
  'app.openPath': (p) => shell.openPath(p),
  'app.openExternal': (u) => openSafe(u),
  'ext.info': () => ({ code: extCode(), folder: extFolder(), connected: extBridge.connected(), port: BRIDGE_PORT }),
  'ext.openFolder': () => { shell.openPath(extFolder()); return true; },
  'ext.openChromeExtensions': () => { const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find((p) => fs.existsSync(p)); if (exe) spawn(exe, ['chrome://extensions'], { detached: true, stdio: "ignore" }).unref(); return !!exe; },
  'ext.newCode': () => { const s = getSettings(); s.browser = { ...s.browser, extCode: crypto.randomBytes(9).toString('base64url') }; save('settings', s, true); extBridge.setCode(s.browser.extCode); return s.browser.extCode; },
  'app.showItem': (p) => shell.showItemInFolder(p),
  'app.pickFiles': async (opts = {}) => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile', ...(opts.multi === false ? [] : ['multiSelections'])], filters: opts.filters });
    if (r.canceled) return [];
    return opts.raw ? r.filePaths : r.filePaths.map(fileToAttachment);
  },
  'bg.import': async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Imágenes y vídeos', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'bmp', 'mp4', 'webm', 'mov', 'm4v'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    const src = r.filePaths[0], ext = path.extname(src).toLowerCase();
    const bgDir = path.join(paths.getDataDir() || app.getPath('userData'), 'backgrounds');
    fs.mkdirSync(bgDir, { recursive: true });
    for (const f of fs.readdirSync(bgDir)) { try { fs.unlinkSync(path.join(bgDir, f)); } catch { } }
    const dest = path.join(bgDir, 'fondo-' + Date.now() + ext);
    fs.copyFileSync(src, dest);
    return { url: encodeURI('file:///' + dest.replace(/\\/g, '/')), kind: ['.mp4', '.webm', '.mov', '.m4v'].includes(ext) ? 'video' : 'image', name: path.basename(src) };
  },
  'app.readDropped': (list) => list.map((p) => { try { return fileToAttachment(p); } catch (e) { return { kind: 'error', name: path.basename(p), error: e.message }; } }),
  'app.relaunch': () => { app.relaunch(); app.exit(0); },
  'app.setTheme': (theme) => { nativeTheme.themeSource = theme === 'light' ? 'light' : theme === 'system' ? 'system' : 'dark'; updateOverlayColors(); },
  'app.setLoginItem': (v) => { app.setLoginItemSettings({ openAtLogin: !!v, args: ['--hidden'], name: 'Shadow Nexo' }); },
  'ui.report': (s) => { if (s && typeof s === 'object') lastUi = s; return true; },

  // Ajustes
  'settings.get': () => { const s = getSettings(); return { ...s, secrets: Object.fromEntries(Object.entries(s.secrets || {}).map(([k, v]) => [k, v ? '••••••••' : ''])) }; },
  'settings.set': (patch) => {
    const s = getSettings();
    const { secrets: sec, ...rest } = patch;
    for (const [k, v] of Object.entries(rest)) s[k] = v && typeof v === 'object' && !Array.isArray(v) && s[k] && typeof s[k] === 'object' ? { ...s[k], ...v } : v;
    save('settings', s, true);
    if (patch.voice?.hotkey !== undefined) registerHotkey();
    if (patch.browser?.engine !== undefined) { s.browser.engineChosen = true; save('settings', s, true); setBrowserEngine(s.browser.engine); } // elección manual: no se vuelve a cambiar sola
    if (patch.launchAtLogin !== undefined) app.setLoginItemSettings({ openAtLogin: !!patch.launchAtLogin, args: ['--hidden'], name: 'Shadow Nexo' });
    return api['settings.get']();
  },
  'settings.setSecret': (name, value) => { const s = getSettings(); s.secrets = s.secrets || {}; s.secrets[name] = value ? encrypt(value) : ''; save('settings', s, true); if (name === 'elevenlabs') voice.setElevenKey(value); return true; },

  // Hardware
  'hw.scan': (force) => scanHardware(force),
  'hw.live': () => liveStats(),

  // Catálogo y modelos
  'catalog.get': () => models.getCatalog(),
  'catalog.refresh': () => models.refreshCatalogLive(),
  'catalog.discover': async () => { const r = await models.discoverNewModels(); send('catalog-changed', r); return r; },
  'catalog.lastDiscover': () => models.lastDiscover(),
  'catalog.repo': (repo, quant) => models.repoDetails(repo, { quant }),
  'catalog.search': (q, sort) => models.searchHF(q, { sort }),
  'models.local': async () => { const l = await models.listLocalModels(); if (engine) engine.localCache = { t: Date.now(), list: l }; return l; },
  'models.download': (opts) => models.downloadModel(opts),
  'models.location': () => models.getModelsLocation(),
  'models.drives': () => models.listDrives(),
  'models.setDownloadDir': (p) => { const r = models.setDownloadDir(p); send('models-changed', {}); return r; },
  'models.resetDownloadDir': () => { const r = models.setDownloadDir(paths.dir('models')); send('models-changed', {}); return r; },
  'models.delete': async (id) => { const l = await models.listLocalModels(); const m = l.find((x) => x.id === id); if (!m) return; await llama.stop(id); models.deleteLocalModel(m); send('models-changed', {}); },
  'models.settings': (id, s) => models.setModelSettings(id, s),
  'models.favorite': (id) => models.toggleFavorite(id),
  'models.addDir': async (d) => { const dirp = d || await api['app.chooseFolder']('Carpeta con modelos GGUF'); if (dirp) models.addExtraDir(dirp); send('models-changed', {}); return dirp; },
  'models.removeDir': (d) => { models.removeExtraDir(d); send('models-changed', {}); },
  'models.extraDirs': () => ({ dirs: models.getExtraDirs(), lmstudio: models.lmStudioDirs() }),
  'models.import': async () => { const files = await api['app.pickFiles']({ raw: true, filters: [{ name: 'Modelos GGUF', extensions: ['gguf'] }] }); for (const f of files) await models.importGGUF(f); send('models-changed', {}); return files.length; },
  'models.plan': async (id, opts = {}) => {
    const m = (await models.listLocalModels()).find((x) => x.id === id);
    if (!m) throw new Error('Modelo no encontrado');
    const live = await llama.planFor(m, opts);
    const hw = await scanHardware();
    const statik = planModel(m.meta, staticBudget(hw), { ctx: live.ctx, kvType: live.kvType, fileSize: m.size });
    const b = await llama.budget(m.id);
    const mm = m.mmproj && m.settings?.vision !== false ? fs.statSync(m.mmproj).size : 0;
    const rec = recommendContext(m.meta, b, { fileSize: m.size, mmprojSize: mm });
    return { live, static: statik, rec };
  },
  'models.planMulti': async (refs, ctx) => {
    const l = await models.listLocalModels();
    const items = refs.map((r) => l.find((x) => `local:${x.id}` === r || x.id === r)).filter(Boolean).map((m) => ({ id: m.id, meta: m.meta, fileSize: m.size, ctx: ctx || m.settings?.ctx || getSettings().ctx || 8192, mmprojSize: m.mmproj ? fs.statSync(m.mmproj).size : 0 }));
    const hw = await scanHardware();
    return { ...planMulti(items, staticBudget(hw)), names: Object.fromEntries(items.map((i) => [i.id, l.find((x) => x.id === i.id)?.name])) };
  },

  // Instancias locales
  'llama.list': () => llama.list(),
  'llama.load': async (id, opts) => { const m = (await models.listLocalModels()).find((x) => x.id === id); if (!m) throw new Error('Modelo no encontrado'); await llama.ensureLoaded(m, opts); return llama.list(); },
  'llama.unload': (id) => llama.stop(id),
  'llama.unloadAll': () => llama.stopAll(),
  'llama.logs': (id) => llama.logs(id),

  // Motores
  'rt.get': () => ({ ...runtimes.getRuntimes(), backends: runtimes.LLAMA_BACKENDS, whisperModels: runtimes.WHISPER_MODELS, piperVoices: runtimes.PIPER_VOICES, installedVoices: runtimes.installedVoices(), active: runtimes.activeLlama() }),
  'rt.installLlama': (backend) => runtimes.installLlama(backend),
  'rt.setActive': (id) => { runtimes.setActiveLlama(id); llama.helpCache.clear(); },
  'rt.remove': (id) => runtimes.removeLlama(id),
  'rt.setCustom': async (p) => { const f = p === undefined ? (await api['app.pickFiles']({ raw: true, multi: false }))[0] : p; runtimes.setCustomLlama(f || ''); return f; },
  'rt.checkUpdate': () => runtimes.checkLlamaUpdate(),
  'rt.installWhisper': (gpu) => runtimes.installWhisper(gpu),
  'rt.whisperModel': (id) => runtimes.downloadWhisperModel(id),
  'rt.installPiper': () => runtimes.installPiper(),
  'rt.piperVoice': (id) => runtimes.downloadPiperVoice(id),

  // Descargas
  'dl.list': () => downloads.list(),
  'dl.pause': (id) => downloads.pause(id),
  'dl.resume': (id) => downloads.resume(id),
  'dl.cancel': (id) => downloads.cancel(id),
  'dl.clear': () => downloads.clearFinished(),

  // Proveedores
  'prov.types': () => providers.PROVIDER_TYPES,
  'prov.list': () => providers.listProviders(),
  'prov.upsert': (p) => { const r = providers.upsertProvider(p); send('providers-changed', {}); return r; },
  'prov.remove': (id) => { providers.removeProvider(id); send('providers-changed', {}); },
  'prov.models': async (id) => { const r = await providers.fetchModels(id); send('providers-changed', {}); return r; },
  'prov.test': (id) => providers.testProvider(id),
  'prov.detect': () => autoDetectLocalServers(),

  // Chats
  'chats.list': () => chats.listChats(),
  // copia sin campos internos (_pending es un temporizador del motor y no se puede enviar por IPC si el chat está respondiendo)
  'chats.get': (id) => { const c = chats.getChat(id); return c ? JSON.parse(JSON.stringify(c, (k, v) => (k.startsWith('_') ? undefined : v))) : c; },
  // Si el modelo predeterminado ya no existe (p. ej. se borró el .gguf), el chat nuevo arranca con uno que sí exista.
  'chats.create': async (d) => chats.createChat({ agentId: getSettings().defaultAgent, model: await engine.defaultModelRef(), ...d }),
  'chats.update': (id, patch) => chats.updateChat(id, patch),
  'chats.delete': (id) => { engine?.stop(id); chats.deleteChat(id); },
  'chats.search': (q) => chats.searchChats(q),
  'chats.export': async (id) => {
    const md = chats.exportMarkdown(id);
    const c = chats.getChat(id);
    const r = await dialog.showSaveDialog(win, { defaultPath: `${(c?.title || 'chat').replace(/[\\/:*?"<>|]/g, '_')}.md`, filters: [{ name: 'Markdown', extensions: ['md'] }] });
    if (!r.canceled) fs.writeFileSync(r.filePath, md);
    return !r.canceled;
  },
  'chats.send': (id, payload) => { engine.send(id, payload).catch((e) => send('toast', { type: 'error', text: e.message })); return true; },
  'chats.steer': (id, payload) => { Promise.resolve(engine.steer(id, payload)).catch((e) => send('toast', { type: 'error', text: e.message })); return true; },
  'chats.stop': (id) => engine.stop(id),
  'chats.running': () => [...(engine?.runs.keys() || [])],
  'chats.regenerate': (id, index) => { engine.send(id, { regenerateFrom: index }).catch((e) => send('toast', { type: 'error', text: e.message })); return true; },
  'chats.editResend': (id, index, text) => {
    const c = chats.getChat(id);
    const m = c.messages[index];
    if (!m || m.role !== 'user') throw new Error('Mensaje no editable');
    m.content = text;
    c.messages = c.messages.slice(0, index + 1);
    chats.saveChat(c, true);
    engine.send(id, { regenerateFrom: index + 1 }).catch((e) => send('toast', { type: 'error', text: e.message }));
    return true;
  },
  'chats.deleteMessage': (id, index) => { const c = chats.getChat(id); c.messages.splice(index, 1); chats.saveChat(c, true); return c; },
  'chats.modelLabel': (ref) => engine.modelLabel(ref),

  // Agentes, skills, memoria
  'agents.list': () => agents.listAgents(),
  'agents.save': (a) => agents.saveAgent(a),
  'agents.delete': (id) => agents.deleteAgent(id),
  'agents.reset': (id) => agents.resetAgent(id),
  'agents.groups': () => agents.TOOL_GROUPS,
  'skills.list': () => skills.listSkills(),
  'skills.get': (id) => skills.getSkill(id),
  'skills.save': (s) => skills.saveSkill(s),
  'skills.saveRaw': (id, c) => skills.saveSkillRaw(id, c),
  'skills.delete': (id) => skills.deleteSkill(id),
  'skills.toggle': (id, v) => skills.toggleSkill(id, v),
  'skills.import': async () => { const d = await api['app.chooseFolder']('Carpeta de la skill (con SKILL.md)'); return d ? skills.importSkillFolder(d) : null; },
  'skills.openFolder': () => shell.openPath(paths.dir('skills')),
  'memfs.list': () => memfs.listMem(),
  'memfs.read': (n) => memfs.readMem(n),
  'memfs.write': (m) => memfs.writeMem(m),
  'memfs.delete': (n) => memfs.deleteMem(n),
  'plugins.list': () => plugins.listPlugins(),
  'plugins.install': async () => { const d = await api['app.chooseFolder']('Carpeta del plugin (con plugin.json)'); return d ? plugins.installPlugin(d) : null; },
  'plugins.remove': (id) => { plugins.removePlugin(id); return true; },
  'plugins.toggle': (id, on) => { plugins.togglePlugin(id, on); return true; },
  'plugins.openFolder': () => { shell.openPath(plugins.pluginsFolder()); return true; },
  'memory.list': () => agents.listMemory(),
  'memory.add': (t) => agents.addMemory(t),
  'memory.delete': (id) => agents.deleteMemory(id),
  'memory.update': (id, t) => agents.updateMemory(id, t),
  'memory.enabled': (v) => agents.setMemoryEnabled(v),

  // MCP
  'connectors.list': () => ({ items: CONNECTORS, ...connectorsState(getSettings()) }),
  'mcp.list': () => mcp.list(),
  'mcp.presets': () => MCP_PRESETS,
  'mcp.upsert': (s) => mcp.upsert(s),
  'mcp.remove': (id) => mcp.remove(id),
  'mcp.addPreset': (id) => mcp.addPreset(id),
  'mcp.import': (json) => mcp.importConfig(json),
  'mcp.importClaude': () => { const p = mcp.claudeDesktopConfigPath(); if (!p) throw new Error('No se encontró la configuración de Claude Desktop'); return mcp.importConfig(fs.readFileSync(p, 'utf8')); },
  'mcp.export': () => mcp.exportConfig(),
  'mcp.restart': (id) => mcp.restart(id),

  // Navegador
  'browser.show': (b) => browser.show(b),
  'browser.hide': () => browser.hide(),
  'browser.navigate': (u) => browser.navigate(urlArg(u)),
  'browser.back': () => browser.back(),
  'browser.forward': () => browser.forward(),
  'browser.reload': () => browser.reload(),
  'browser.state': () => browser.state(),

  // Voz
  'voice.transcribe': async (b64, opts) => {
    const s = getSettings().voice;
    const text = await voice.transcribe(Buffer.from(b64, 'base64'), { engine: s.stt, model: s.whisperModel, language: s.language, ...opts });
    // Whisper inventa frases típicas de subtítulos cuando solo oye ruido o silencio: se descartan.
    const t = String(text || '').trim(), k = t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (/^[\[(].*[\])]$/.test(t)) return '';
    if (/^(suscribete( al canal)?|gracias( por ver( el video)?)?|subtitulos (realizados |hechos )?por .*|amara org|musica|aplausos|silencio|risas|you|thank you|thanks for watching|bye|hasta la proxima|nos vemos en el proximo video)$/.test(k)) return '';
    return text;
  },
  'voice.synthesize': (text, opts) => { const s = getSettings().voice; return voice.synthesize(text, { engine: s.tts, voice: s.piperVoice, speed: s.rate, openaiVoice: s.openaiVoice, elevenVoice: s.elevenVoice, ...opts }); },
  'voice.stop': () => voice.stopWhisper(),
  // Deja cargados Whisper y la voz Piper (sin activar el modo voz) para que «Iniciar» responda al momento.
  'voice.preload': () => { const s = getSettings().voice || {}; voice.warm({ engine: s.stt, model: s.whisperModel, tts: s.tts, piperVoice: s.piperVoice, rate: s.rate }).catch(() => { }); return true; },
  // La interfaz avisa cuando empieza o termina el modo voz: se precarga Whisper y el motor responde sin "pensamiento".
  // La interfaz avisa cuando empieza o termina el modo voz: se precarga Whisper y el motor responde sin "pensamiento".
  'voice.warm': (on, opts = {}) => {
    globalThis.__nexoVoiceOn = !!on;
    if (on) {
      const all = getSettings(), s = all.voice || {};
      voice.warm({ engine: s.stt, model: s.whisperModel, tts: s.tts, piperVoice: s.piperVoice, rate: s.rate }).catch(() => { });
      // Precarga el modelo local que va a contestar (NAVY o el del chat) para que la primera respuesta no espere a cargarlo.
      const ref = opts.model || (opts.mode === 'jarvis' ? s.jarvisModel : '') || all.defaultModel || '';
      if (String(ref).startsWith('local:')) models.listLocalModels().then((list) => { const mm = list.find((x) => x.id === String(ref).slice(6)); if (mm) return llama.ensureLoaded(mm); }).catch(() => { });
    }
    return true;
  },

  // Aprobaciones
  'question.respond': (id, answer) => { pendingQuestions.get(id)?.(answer || null); },
  'chats.rewind': (id, messageId) => engine.rewind(id, messageId),
  'chats.clearSummary': (id) => { const c = chats.getChat(id); if (c) { delete c.summary; chats.saveChat(c, true); } return true; },
  'chats.fork': async (id, opts) => { const c = await engine.forkToNewSection(id, opts || {}); return c ? JSON.parse(JSON.stringify(c, (k, v) => (k.startsWith('_') ? undefined : v))) : c; },
  'opencode.status': () => opencode.status(getSettings().opencode?.path),
  'opencode.models': (force) => opencode.listModels({ custom: getSettings().opencode?.path, force }),
  'opencode.state': () => opencode.readState(),
  'opencode.newSession': (id) => { const c = chats.getChat(id); if (c) { delete c.opencodeSession; chats.saveChat(c, true); } return true; },
  'approval.respond': (id, decision) => { pendingApprovals.get(id)?.(decision); },
  'overlay.stop': () => { for (const id of engine.runs.keys()) engine.stop(id); },

  // Qualcomm / EDL
  'qc.status': () => qualcomm.status(),
  'qc.devices': () => qualcomm.devices(),
  'qc.gpt': (port) => qualcomm.gpt(port),
  'qc.backup': (part, port) => qualcomm.backup(part, port),
  'qc.backups': () => qualcomm.listBackups(),
  'qc.run': (args, opts) => qualcomm.runEdl(args, opts),
  'qc.stop': (id) => qualcomm.stop(id),
  'qc.doc': () => qualcomm.doc(),
  'qc.workDir': () => qualcomm.workDir(),
  'qc.openWorkDir': () => shell.openPath(qualcomm.workDir()),

  // Binarios
  'bin.analyze': async (f) => { const r = await binarios.analyze(f); send('bin-analyzed', r); return r; },
  'bin.keep': (f) => binarios.keep(f),
  'bin.kept': () => binarios.listKept(),

  // Agente autónomo (Obscura + Craft Anything + IA local)
  'ag.estado': () => agente.estado(),
  'ag.config': () => agente.config(),
  'ag.setConfig': (p) => agente.setConfig(p),
  'ag.craft': () => agente.listCraft(),
  'ag.readCraft': (n) => agente.readCraft(n),
  'ag.saveCode': (f, c) => agente.saveCode(f, c),
  'ag.openCraft': () => shell.openPath(agente.craftDir()),
  'ag.openWorkspace': () => shell.openPath(agente.workspaceDir()),
  'ag.openFile': (p) => shell.openPath(p),
  'ag.showFile': (p) => shell.showItemInFolder(p),
  'ag.run': (opts) => agente.ejecutar({ ...(opts || {}), resolveModel: async () => (await engine.resolveTarget(opts?.model || getSettings().defaultModel)).target }),
  'ag.stop': () => agente.stop(),

  // Funciones reales de Obscura
  'ag.fetch': (url, dump, opts) => agente.obscuraApi.fetch(url, dump, opts),
  'ag.scrape': (urls, opts) => agente.obscuraApi.scrape(urls, opts),
  'ag.vivo': () => agente.obscuraApi.vivo(),
  'ag.preview': (url) => agente.obscuraApi.navegar(url),
  'ag.previewShot': () => agente.obscuraApi.captura(),
  'ag.previewEval': (js) => agente.obscuraApi.evaluar(js),
  'ag.previewClick': (x, y) => agente.obscuraApi.clic(x, y),
  'ag.previewType': (t) => agente.obscuraApi.teclear(t),
  'ag.previewKey': (k) => agente.obscuraApi.tecla(k),
  'ag.previewClose': () => agente.obscuraApi.cerrarSesion(),
  'ag.leer': (o) => agente.obscuraApi.leer(o),
  'ag.clicEl': (i) => agente.obscuraApi.clicElemento(i),
  'ag.escribir': (i, t, s) => agente.obscuraApi.escribir(i, t, s),
  'ag.seleccionar': (i, v) => agente.obscuraApi.seleccionar(i, v),
  'ag.esperarTexto': (t, s) => agente.obscuraApi.esperarTexto(t, s),
  'ag.scroll': (d, v) => agente.obscuraApi.scroll(d, v),
  'ag.atras': () => agente.obscuraApi.atras(),
  'ag.cookies': () => agente.obscuraApi.cookies(),
  'ag.startObscura': () => agente.startObscura(),
  'ag.stopObscura': () => agente.stopObscura(),

  // Desbloqueos
  'ul.estado': () => desbloqueo.estado(),
  'ul.recetas': () => RECETAS,
  'ul.run': (cmd, opts) => desbloqueo.ejecutar(cmd, opts),


  // Bots: compañeros de trabajo persistentes (réplica de Grok Bot): conversación propia, memoria, rutinas, grupos
  'bots.list': () => bots.listBots().map(botView),
  'bots.get': (id) => botView(bots.getBot(id)),
  'bots.create': (d) => { const b = bots.createBot(d || {}); send('bots-changed', { id: b.id }); return botView(bots.getBot(b.id)); },
  'bots.update': (id, p) => { const b = bots.updateBot(id, p || {}); if (b?.chatId && p?.name) { const c = chats.getChat(b.chatId); if (c) { c.title = b.name; chats.saveChat(c, true); send('chat-meta', { chatId: c.id, title: c.title }); } } if (b?.chatId && p?.model !== undefined) chats.updateChat(b.chatId, { model: p.model || null }); send('bots-changed', { id }); return botView(b); },
  'bots.delete': (id) => bots.deleteBot(id),
  // Duplicar copia perfil, skills y rutinas (en pausa), pero no el historial ni la memoria (como en Grok Bot).
  'bots.duplicate': (id) => {
    const b = bots.duplicateBot(id);
    for (const r of routines.listRoutines({ botId: id })) { try { routines.createRoutine({ botId: b.id, name: r.name, instruction: r.instruction, trigger: r.trigger?.type === 'webhook' ? { type: 'webhook' } : r.trigger, enabled: false }); } catch (e) { console.warn('duplicar rutina:', e.message); } }
    send('bots-changed', { id: b.id });
    return botView(bots.getBot(b.id));
  },
  'bots.memory': (id) => bots.botMemory(id),
  'bots.addMemory': (id, t) => { const m = bots.addBotMemory(id, t); send('bots-changed', { id }); return m; },
  'bots.updateMemory': (id, mId, t) => { const m = bots.updateBotMemory(id, mId, t); send('bots-changed', { id }); return m; },
  'bots.deleteMemory': (id, mId) => { const r = bots.deleteBotMemory(id, mId); send('bots-changed', { id }); return r; },
  'bots.setStatus': (id, s) => bots.setBotStatus(id, s),
  'bots.pictures': () => ({ colors: bots.PICTURE_COLORS, emojis: bots.PICTURE_EMOJIS }),
  // Foto subida: se reduce a 256 px y se guarda como data URL dentro del bot.
  'bots.pickPicture': async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Foto del bot', properties: ['openFile'], filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    let img = nativeImage.createFromPath(r.filePaths[0]);
    if (img.isEmpty()) throw new Error('No se pudo leer la imagen.');
    const { width, height } = img.getSize();
    const side = Math.min(width, height);
    img = img.crop({ x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), width: side, height: side }).resize({ width: 256, height: 256, quality: 'best' });
    return 'data:image/jpeg;base64,' + img.toJPEG(86).toString('base64');
  },
  // Abre (o crea si se borró) la conversación propia del bot y devuelve su id.
  'bots.chat': (id) => { const b = bots.getBot(id); if (!b) throw new Error('Bot no encontrado'); return engine.ensureBotChat(b); },
  // "Reiniciar conversación": vacía los mensajes pero conserva la memoria, las rutinas y las skills.
  'bots.resetChat': (id) => {
    const b = bots.getBot(id);
    if (!b) throw new Error('Bot no encontrado');
    const chatId = engine.ensureBotChat(b);
    engine.stop(chatId);
    const c = chats.getChat(chatId);
    c.messages = []; delete c.summary;
    chats.saveChat(c, true);
    bots.setBotStatus(id, 'idle');
    send('chat-meta', { chatId, title: c.title, reset: true });
    return chatId;
  },
  'bots.export': async (id, opts = {}) => {
    const b = bots.getBot(id);
    if (!b) throw new Error('Bot no encontrado');
    const tpl = bots.exportTemplate(id, { includeMemory: !!opts.includeMemory, routines: routines.listRoutines({ botId: id }) });
    const r = await dialog.showSaveDialog(win, { title: 'Exportar plantilla del bot', defaultPath: path.join(app.getPath('documents'), `${b.name.replace(/[\\/:*?"<>|]/g, '_')}.nexobot.json`), filters: [{ name: 'Plantilla de bot de Shadow Nexo', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, JSON.stringify(tpl, null, 2));
    return r.filePath;
  },
  'bots.import': async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Importar plantilla de bot', properties: ['openFile'], filters: [{ name: 'Plantilla de bot de Shadow Nexo', extensions: ['json'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    let tpl;
    try { tpl = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')); } catch { throw new Error('El archivo no es un JSON válido.'); }
    const { bot, routines: list } = bots.importTemplate(tpl);
    let n = 0;
    for (const x of list) { try { routines.createRoutine({ botId: bot.id, name: x.name, instruction: x.instruction, trigger: x.trigger, enabled: false }); n++; } catch (e) { console.warn('rutina importada:', e.message); } }
    send('bots-changed', { id: bot.id });
    return { bot: botView(bots.getBot(bot.id)), routines: n };
  },
  // Chat de grupo: 2–6 bots y el usuario en una conversación compartida.
  'bots.group': async ({ botIds, title } = {}) => {
    const ids = [...new Set(botIds || [])].filter((x) => bots.getBot(x));
    if (ids.length < 2 || ids.length > 6) throw new Error('Un chat de grupo necesita entre 2 y 6 bots.');
    const names = ids.map((x) => bots.getBot(x).name);
    const c = chats.createChat({ title: String(title || '').trim() || `Grupo: ${names.join(', ')}`, agentId: 'assistant', model: await engine.defaultModelRef(), botIds: ids });
    send('chat-meta', { chatId: c.id, title: c.title });
    return { id: c.id, title: c.title, botIds: ids };
  },
  'bots.groups': () => chats.listChats().filter((c) => c.botIds?.length > 1),

  // Rutinas de los bots: horario, webhook, mensaje o archivo nuevo; historial de ejecuciones (como en Grok Bot)
  'routines.list': (q) => routines.listRoutines(q || {}),
  'routines.get': (id) => routines.getRoutine(id),
  'routines.create': (d) => routines.createRoutine(d || {}),
  'routines.update': (id, p) => routines.updateRoutine(id, p || {}),
  'routines.delete': (id) => routines.deleteRoutine(id),
  'routines.setEnabled': (id, on) => routines.setEnabled(id, on),
  'routines.test': (id) => ({ ...routines.testRoutine(id) }),
  'routines.run': (id, o) => ({ ...routines.runRoutine(id, o || {}) }),
  'routines.runs': (id) => routines.listRuns(id),
  'routines.rotateKey': (id) => routines.rotateKey(id),
  'routines.limits': () => routines.LIMITS,
  'routines.startRecording': () => routines.startRecording(),
  'routines.recordStep': (id, step) => routines.recordStep(id, step),
  'routines.stopRecording': (id, opts) => routines.stopRecording(id, opts),
  'routines.cancelRecording': (id) => routines.cancelRecording(id),

  // «Enseñar una tarea»: grabar la pantalla mientras el usuario hace el flujo una vez y que el bot redacte la skill
  'teach.start': (o) => teach.start(o || {}),
  'teach.stop': () => teach.stop(),
  'teach.cancel': () => teach.cancel(),
  'teach.status': () => teach.status(),
  'teach.draft': () => teach.draft(),
  'teach.save': (d) => teach.save(d || {}),
  'teach.test': (o) => teach.test(o || {}),

  // Mensajería (Telegram / Discord / Webhook)
  'messaging.list': () => messaging.listChannels(),
  'messaging.get': (id) => messaging.getChannel(id),
  'messaging.upsert': (d) => messaging.upsertChannel(d),
  'messaging.delete': (id) => messaging.deleteChannel(id),
  'messaging.status': () => messaging.channelStatus(),
  'messaging.start': (id) => messaging.startChannel(id),
  'messaging.stop': (id) => messaging.stopChannel(id),
  'messaging.startAll': () => messaging.startAll(),
  'messaging.stopAll': () => messaging.stopAll(),

  // ───── Modo código (paridad con Claude Code): comandos, @archivos, permisos, cambios, git, terminal, tareas ─────
  'code.info': async (chatId) => {
    const c = chatId ? chats.getChat(chatId) : null;
    const s = getSettings();
    const ws = engine.workspaceFor(c);
    const ps = projectSettings(ws);
    const mode = normMode(c?.permissionMode) || normMode(ps.permissions.defaultMode) || normMode(s.permissions?.mode) || 'smart';
    return { workspace: ws, mode, modes: PERMISSION_MODES, effort: c?.reasoningEffort || s.reasoningEffort || 'auto', model: c?.model || null, modelLabel: await engine.modelLabel(c?.model || await engine.defaultModelRef()), trusted: isTrusted(ws, s), projectHooks: ps.hooks.length, running: c ? engine.runs.has(c.id) : false };
  },
  'code.setMode': (chatId, mode) => {
    const m = normMode(mode);
    if (!m) throw new Error('Modo desconocido');
    const c = chats.getChat(chatId);
    if (!c) throw new Error('Chat no encontrado');
    c.permissionMode = m;
    chats.saveChat(c, true);
    send('chat-meta', { chatId, title: c.title, permissionMode: m });
    return m;
  },
  'code.setEffort': (chatId, effort) => { const c = chats.getChat(chatId); if (!c) throw new Error('Chat no encontrado'); c.reasoningEffort = effort; chats.saveChat(c, true); return effort; },
  'code.setWorkspace': async (chatId, folder) => {
    let p = folder;
    if (!p) { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] }); if (r.canceled) return null; p = r.filePaths[0]; }
    const c = chats.getChat(chatId);
    if (!c) throw new Error('Chat no encontrado');
    c.workspace = p;
    chats.saveChat(c, true);
    send('chat-meta', { chatId, title: c.title, workspace: p });
    return p;
  },
  'code.commands': (chatId) => listCommands(engine.workspaceFor(chatId ? chats.getChat(chatId) : null), paths.getDataDir(), skills.listSkills()),
  'code.complete': (chatId, partial) => completePaths(engine.workspaceFor(chatId ? chats.getChat(chatId) : null), partial || ''),
  'code.usage': (chatId) => { const c = chats.getChat(chatId); return c ? chatUsageTotals(c) : null; },
  'code.changes': (chatId) => codepanel.chatChanges(chatId),
  'code.fileDiff': (chatId, p) => codepanel.chatFileDiff(chatId, p),
  'code.revertFile': (chatId, p) => codepanel.chatRevertFile(chatId, p),
  'code.openPath': async (p) => { const e = await shell.openPath(p); if (e) throw new Error(e); return true; },
  'code.reveal': (p) => { shell.showItemInFolder(p); return true; },
  'git.status': (chatId) => codepanel.gitStatus(engine.workspaceFor(chatId ? chats.getChat(chatId) : null)),
  'git.diff': (chatId, file, staged) => codepanel.gitDiff(engine.workspaceFor(chatId ? chats.getChat(chatId) : null), file, { staged }),
  'git.stage': (chatId, files) => codepanel.gitStage(engine.workspaceFor(chats.getChat(chatId)), files || []),
  'git.unstage': (chatId, files) => codepanel.gitStage(engine.workspaceFor(chats.getChat(chatId)), files || [], true),
  'git.discard': (chatId, file) => codepanel.gitDiscard(engine.workspaceFor(chats.getChat(chatId)), file),
  'git.commit': (chatId, message, all) => codepanel.gitCommit(engine.workspaceFor(chats.getChat(chatId)), message, { all }),
  'git.push': (chatId) => codepanel.gitPush(engine.workspaceFor(chats.getChat(chatId))),
  'git.pull': (chatId) => codepanel.gitPull(engine.workspaceFor(chats.getChat(chatId))),
  'git.checkout': (chatId, branch, create) => codepanel.gitCheckout(engine.workspaceFor(chats.getChat(chatId)), branch, { create }),
  'git.pr': (chatId, opts) => codepanel.gitPr(engine.workspaceFor(chats.getChat(chatId)), opts || {}),
  'term.create': (chatId, cwd) => codepanel.termCreate({
    cwd: cwd || engine.workspaceFor(chatId ? chats.getChat(chatId) : null),
    onData: (id, data, err) => send('term-data', { id, data, err: !!err }),
    onDone: (id, info) => send('term-done', { id, ...info }),
    onExit: (id, code) => send('term-exit', { id, code })
  }),
  'term.run': (id, command) => codepanel.termRun(id, command),
  'term.kill': (id) => codepanel.termKill(id),
  'term.list': () => codepanel.termList(),
  'tasks.list': () => backgroundList(),
  'tasks.kill': (pid) => backgroundKill(pid),
  'tasks.log': (pid) => { const p = backgroundList().find((x) => x.pid === Number(pid)); if (!p) throw new Error('Proceso no encontrado'); try { return fs.readFileSync(p.log, 'utf8').slice(-20000); } catch { return ''; } },

  // Ventana
  'win.show': () => { win?.show(); win?.focus(); },
  'win.hide': () => win?.hide()
};

ipcMain.handle('nexo:call', async (_e, method, ...args) => {
  const fn = api[method];
  if (!fn) throw new Error('Método desconocido: ' + method);
  try { return await fn(...args); } catch (e) { throw new Error(e?.message || String(e)); }
});

// ───────────────── Ventana ─────────────────
function overlayColors() {
  const dark = getSafeTheme() !== 'light';
  return { color: '#00000000', symbolColor: dark ? '#d4d4d8' : '#3f3f46', height: 44 };
}
function getSafeTheme() { try { return paths.isConfigured() ? getSettings().theme : 'dark'; } catch { return 'dark'; } }
function updateOverlayColors() { try { if (win && !isMac) win.setTitleBarOverlay(overlayColors()); } catch { } }

function createWindow() {
  const theme = getSafeTheme();
  nativeTheme.themeSource = theme === 'light' ? 'light' : theme === 'system' ? 'system' : 'dark';
  win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 980, minHeight: 640, show: false,
    backgroundColor: theme === 'light' ? '#faf9f5' : '#14121c',
    title: 'Shadow Nexo', icon: fs.existsSync(ICON) ? ICON : undefined,
    titleBarStyle: 'hidden',
    ...(isMac ? { trafficLightPosition: { x: 16, y: 15 } } : { titleBarOverlay: overlayColors() }),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, spellcheck: true }
  });
  browser.attach(win);
  try { setBrowserEngine(getSettings().browser?.engine); } catch (e) { console.error("motor:", e.message); }
  startExtBridge();
  try { plugins.syncPlugins(); } catch (e) { console.error('plugins:', e.message); }
  win.loadFile(RENDERER);
  // Inyección: buscar modelos en Hugging Face automáticamente al escribir (sin pulsar Enter).
  // Shadow usa un bundle compilado; esto engancha el cuadro de búsqueda por su placeholder y envía el formulario.
  win.webContents.on('did-finish-load', () => {
    win.webContents.executeJavaScript(`(function(){
      if (window.__nexoAutoSearch) return; window.__nexoAutoSearch = true;
      var t;
      document.addEventListener('input', function(e){
        var el = e.target;
        if (!el || el.tagName !== 'INPUT') return;
        var ph = (el.placeholder || '').toLowerCase();
        if (ph.indexOf('hugging face') === -1 && ph.indexOf('buscar modelos') === -1 && ph.indexOf('filtrar o buscar') === -1) return;
        var form = el.closest('form'); if (!form) return;
        clearTimeout(t);
        if ((el.value || '').trim().length < 2) return;
        t = setTimeout(function(){ try { form.requestSubmit(); } catch(_) { form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); } }, 500);
      }, true);
    })();`).catch(() => { });
  });
  // Inyección: barra «Los modelos se guardan en … · quedan X GB» + botón «Cambiar disco» en la página Modelos.
  // (La interfaz de Shadow es un bundle compilado; esto se monta con DOM y usa las mismas clases CSS de la app.)
  win.webContents.on('did-finish-load', () => {
    const injected = function () {
      if (window.__nexoDiskBar) return; window.__nexoDiskBar = true;
      if (!window.nexo || !window.nexo.call) return;
      var call = window.nexo.call, GB = 1024 * 1024 * 1024, loc = null, lastSig = '', dlgOpen = false;
      function fmt(b) { return b == null ? '—' : (b >= GB ? (b / GB).toFixed(1) + ' GB' : Math.round(b / 1048576) + ' MB'); }
      function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
      function findHeader() {
        var hs = document.querySelectorAll('.page-header h1');
        for (var i = 0; i < hs.length; i++) if (/^[\/\s]*modelos\s*$/i.test(hs[i].textContent || '')) return hs[i].closest('.page-header');
        return null;
      }
      function refresh() { if (!findHeader() && !dlgOpen) return Promise.resolve(); return call('models.location').then(function (l) { loc = l; render(); }).catch(function () { }); }
      function render() {
        var hdr = findHeader(), bar = document.getElementById('nexo-diskbar');
        if (!hdr) { if (bar) bar.remove(); lastSig = ''; return; }
        if (!loc) return;
        var sig = [loc.path, loc.free, loc.total, loc.custom].join('|');
        if (bar && sig === lastSig) return;
        lastSig = sig;
        if (!bar) { bar = el('div', 'hw-banner'); bar.id = 'nexo-diskbar'; bar.style.marginBottom = '14px'; hdr.parentNode.insertBefore(bar, hdr.nextSibling); }
        var low = loc.free != null && loc.free < 10 * GB, crit = loc.free != null && loc.free < 3 * GB;
        bar.style.borderColor = crit ? 'var(--red)' : low ? 'var(--amber)' : '';
        bar.textContent = '';
        var ic = el('div', 'hw-icon', '💾');
        var mid = el('div', 'grow');
        var t1 = el('div'); t1.style.fontWeight = '620'; t1.appendChild(document.createTextNode('Los modelos se guardan en ')); var pth = el('span', 'mono small', loc.path); t1.appendChild(pth);
        var t2 = el('div', 'small muted');
        if (loc.free != null) {
          t2.appendChild(document.createTextNode('Quedan '));
          var b = el('b', null, fmt(loc.free)); if (crit) b.style.color = 'var(--red)'; else if (low) b.style.color = 'var(--amber)'; t2.appendChild(b);
          t2.appendChild(document.createTextNode(' libres de ' + fmt(loc.total) + ' en este disco' + (crit ? ' · casi lleno: cambia de disco antes de descargar' : low ? ' · queda poco espacio' : '')));
        } else t2.textContent = 'No se pudo leer el espacio de este disco';
        mid.appendChild(t1); mid.appendChild(t2);
        if (loc.total) { var pr = el('div', 'progress'); pr.style.maxWidth = '360px'; pr.style.marginTop = '6px'; var sp = document.createElement('span'); sp.style.width = (((loc.total - loc.free) / loc.total) * 100) + '%'; pr.appendChild(sp); mid.appendChild(pr); }
        var btn = el('button', 'btn sm', 'Cambiar disco'); btn.onclick = openDialog;
        bar.appendChild(ic); bar.appendChild(mid); bar.appendChild(btn);
      }
      function openDialog() {
        if (dlgOpen) return; dlgOpen = true;
        var back = el('div', 'backdrop'), modal = el('div', 'modal');
        var head = el('div', 'modal-head'); head.appendChild(el('h2', null, 'Cambiar disco de los modelos'));
        var body = el('div', 'modal-body'), foot = el('div', 'modal-foot');
        var close = function () { dlgOpen = false; back.remove(); };
        var xb = el('button', 'btn ghost', 'Cerrar'); xb.onclick = close; foot.appendChild(xb);
        back.onmousedown = function (e) { if (e.target === back) close(); };
        var intro = el('p', 'muted small'); intro.style.marginTop = '0'; intro.textContent = 'Elige dónde se guardarán las nuevas descargas. Los modelos que ya tienes siguen disponibles donde están.'; body.appendChild(intro);
        var msg = el('div', 'small'); msg.style.color = 'var(--red)'; msg.style.marginTop = '8px';
        var list = el('div'); list.style.display = 'flex'; list.style.flexDirection = 'column'; list.style.gap = '6px'; body.appendChild(list);
        var act = el('div'); act.style.display = 'flex'; act.style.gap = '8px'; act.style.marginTop = '12px'; act.style.flexWrap = 'wrap'; body.appendChild(act); body.appendChild(msg);
        function apply(p) { return call('models.setDownloadDir', p).then(function () { close(); return refresh(); }).catch(function (e) { msg.textContent = (e && e.message) || String(e); }); }
        var cur = (loc && loc.path || '').toLowerCase();
        call('models.drives').then(function (ds) {
          ds.forEach(function (d) {
            var here = cur.indexOf(d.path.toLowerCase()) === 0, target = d.path + 'NexoModelos';
            var b = el('button'); b.style.cssText = 'display:block;text-align:left;width:100%;padding:10px 12px;border:1px solid rgba(255,255,255,.12);border-radius:8px;background:' + (here ? 'var(--surface-3)' : 'transparent') + ';color:inherit;cursor:pointer';
            var r = el('div'); r.style.cssText = 'display:flex;justify-content:space-between;gap:8px';
            var l = el('span', null, 'Disco ' + d.letter + (here ? '  (actual)' : '')); l.style.fontWeight = '600';
            r.appendChild(l); r.appendChild(el('span', 'small muted', fmt(d.free) + ' libres de ' + fmt(d.total)));
            var pr = el('div', 'progress'); var sp = document.createElement('span'); sp.style.width = (d.total ? ((d.total - d.free) / d.total) * 100 : 0) + '%'; pr.appendChild(sp);
            var s = el('div', 'tiny muted', 'Se guardará en ' + target); s.style.marginTop = '4px';
            b.appendChild(r); b.appendChild(pr); b.appendChild(s); b.onclick = function () { apply(target); }; list.appendChild(b);
          });
        });
        var pick = el('button', 'btn sm', 'Elegir otra carpeta…'); pick.onclick = function () { call('app.chooseFolder', 'Carpeta para guardar los modelos', loc && loc.path).then(function (f) { if (f) apply(f); }); }; act.appendChild(pick);
        if (loc && loc.custom) { var rs = el('button', 'btn sm ghost', 'Volver a la carpeta por defecto'); rs.onclick = function () { call('models.resetDownloadDir').then(function () { close(); return refresh(); }).catch(function (e) { msg.textContent = (e && e.message) || String(e); }); }; act.appendChild(rs); }
        modal.appendChild(head); modal.appendChild(body); modal.appendChild(foot); back.appendChild(modal); document.body.appendChild(back);
      }
      var pending = false;
      new MutationObserver(function (muts) {
        // si una descarga falla por falta de espacio (aviso emergente), abrir el selector de disco
        for (var i = 0; i < muts.length; i++) for (var j = 0; j < muts[i].addedNodes.length; j++) { var n = muts[i].addedNodes[j]; if (n.nodeType === 1 && /no hay espacio suficiente/i.test(n.textContent || '') && !dlgOpen) { refresh().then(openDialog); return; } }
        if (pending) return; pending = true;
        requestAnimationFrame(function () { pending = false; var has = !!findHeader(); var bar = document.getElementById('nexo-diskbar'); if (has && !bar) { lastSig = ''; refresh(); } else if (!has && bar) { bar.remove(); lastSig = ''; } });
      }).observe(document.body, { childList: true, subtree: true });
      setInterval(refresh, 5000);
      if (window.nexo.on) window.nexo.on('models-changed', refresh);
      refresh();
    };
    win.webContents.executeJavaScript('(' + injected.toString() + ')()').catch(() => { });
  });
  // Inyección: panel del agente autónomo (barra lateral + vista propia).
  win.webContents.on('did-finish-load', () => {
    win.webContents.executeJavaScript(AGENTE_UI).catch(() => { });
  });
  win.once('ready-to-show', () => { if (!process.argv.includes('--hidden')) win.show(); });
  win.on('close', (e) => {
    if (!quitting && getSafeCloseToTray()) { e.preventDefault(); win.hide(); }
  });
  win.webContents.on('console-message', (e) => { if (e.level === 'error') console.error('[interfaz]', e.message, e.sourceId ? `(${e.sourceId}:${e.lineNumber})` : ''); });
  win.webContents.on('render-process-gone', (_e, d) => console.error('[interfaz] proceso de renderizado terminado:', d));
  win.webContents.setWindowOpenHandler(({ url }) => { openSafe(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); openSafe(url); } });
}
function getSafeCloseToTray() { try { return paths.isConfigured() && getSettings().closeToTray && !!tray; } catch { return false; } }

function createTray() {
  const iconPath = path.join(APP_ROOT, 'resources', 'tray.png');
  const img = fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : nativeImage.createEmpty();
  tray = new Tray(img.isEmpty() ? nativeImage.createFromPath(path.join(APP_ROOT, 'resources', 'icon.png')).resize({ width: 16 }) : img);
  tray.setToolTip('Shadow Nexo');
  const menu = Menu.buildFromTemplate([
    { label: 'Abrir Shadow Nexo', click: () => { win.show(); win.focus(); } },
    { label: 'Nuevo chat', click: () => { win.show(); send('command', 'new-chat'); } },
    { label: 'Hablar (modo voz)', click: () => { win.show(); send('command', 'voice'); } },
    { label: 'Modo NAVY (manos libres)', click: () => send('command', 'jarvis-toggle') },
    { type: 'separator' },
    { label: 'Salir', click: () => { quitting = true; app.quit(); } }
  ]);
  tray.setContextMenu(menu);
  tray.on('click', () => { if (win.isVisible() && win.isFocused()) win.hide(); else { win.show(); win.focus(); } });
}

function registerHotkey() {
  try { globalShortcut.unregisterAll(); } catch { }
  if (!paths.isConfigured()) return;
  const hk = getSettings().voice?.hotkey;
  if (hk) {
    try { globalShortcut.register(hk, () => { send('command', 'voice-hotkey'); }); } catch (e) { console.error('hotkey', e); }
  }
}

app.on('second-instance', () => { if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

/** Acceso directo del menú Inicio con AppUserModelID (necesario para las notificaciones de Windows). */
function ensureWindowsShortcut() {
  try {
    const lnk = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Shadow Nexo.lnk');
    const opts = { target: process.execPath, cwd: path.dirname(process.execPath), appUserModelId: 'ai.shadow.nexo', description: 'Shadow Nexo', icon: process.execPath, iconIndex: 0 };
    let needs = true;
    if (fs.existsSync(lnk)) { try { const cur = shell.readShortcutLink(lnk); needs = cur.target !== process.execPath || cur.appUserModelId !== 'ai.shadow.nexo'; } catch { } }
    if (needs) shell.writeShortcutLink(lnk, fs.existsSync(lnk) ? 'replace' : 'create', opts);
  } catch (e) { console.error('shortcut', e); }
}

app.whenReady().then(async () => {
  if (isWin && app.isPackaged) ensureWindowsShortcut();
  protocol.handle('nexo', (req) => {
    const u = new URL(req.url);
    const p = decodeURIComponent(u.pathname.replace(/^\//, ''));
    const full = path.resolve(isWin ? p : '/' + p.replace(/^\/+/, ''));
    const root = paths.getDataDir();
    if (!root || !full.startsWith(path.resolve(root))) return new Response('Prohibido', { status: 403 });
    return net.fetch(pathToFileURL(full).toString());
  });
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(['media', 'clipboard-read', 'clipboard-sanitized-write', 'notifications', 'fullscreen'].includes(permission)));
  session.defaultSession.setPermissionCheckHandler((wc, permission) => ['media', 'clipboard-read', 'clipboard-sanitized-write', 'notifications'].includes(permission));
  if (!paths.loadLocation()) { try { paths.setDataDir(paths.defaultDataDir()); } catch (e) { console.error("datos:", e.message); } }
  if (paths.isConfigured()) await initCore();
  try {
    scheduler.setRunner(async (job) => {
      const ag = agents.getAgent(job.agentId);
      const chat = chats.createChat({ title: 'Tarea programada: ' + job.name, agentId: ag?.id || job.agentId, model: ag?.model || getSettings().defaultModel });
      send('toast', { type: 'info', text: 'Tarea programada iniciada: ' + job.name });
      engine.send(chat.id, { text: job.prompt }).catch((e) => send('toast', { type: 'error', text: e.message }));
    });
    scheduler.startScheduler();
  } catch (e) { console.error('scheduler', e); }

  try {
    // Runner de Mensajería (Telegram, Discord, Webhook). Solo llegan aquí los usuarios autorizados del canal.
    messaging.setRunner(async (req) => {
      if (!engine) throw new Error('Shadow Nexo aún no está listo.');
      const via = { telegram: 'Telegram', discord: 'Discord', webhook: 'Webhook' }[req.channelType] || req.channelType || 'mensajería';
      const bot = req.botId ? bots.getBot(req.botId) : null;
      let chatId;
      if (bot) {
        // Un bot conectado a un canal trabaja en SU conversación (la misma que en la app), como un compañero en Slack.
        chatId = engine.ensureBotChat(bot);
      } else {
        const ag = agents.getAgent(req.agentId || getSettings().defaultAgent || 'assistant');
        const existing = chats.listChats().find((c) => c.channelId === req.channelId && c.channelUser === req.from);
        chatId = existing && chats.getChat(existing.id) ? existing.id
          : chats.createChat({ title: `[${via}] ${req.from || 'Usuario'}`, agentId: ag?.id || 'assistant', model: req.model || ag?.model || await engine.defaultModelRef(), channelId: req.channelId, channelUser: req.from }).id;
      }
      send('toast', { type: 'info', text: `Mensaje de ${req.from} vía ${via}${bot ? ` para ${bot.name}` : ''}` });
      const text = bot ? `💬 ${via} · ${req.from}:\n${req.text}` : req.text;
      const reply = await engine.enqueue(chatId, () => engine.send(chatId, { text, origin: { kind: 'channel', channelId: req.channelId, channelType: req.channelType, from: req.from } }));
      if (reply?.status === 'error') throw new Error(reply.error || 'Error del modelo');
      return Engine.textOf(reply) || (reply?.status === 'stopped' ? 'Detenido.' : 'Recibido.');
    });

    messaging.startAll().catch((e) => console.error('messaging startAll:', e.message));
  } catch (e) {
    console.error('runners init error:', e);
  }

  createWindow();
  try { createTray(); } catch (e) { console.error('tray', e); }
  registerHotkey();
  if (isMac) app.dock?.setIcon?.(path.join(APP_ROOT, 'resources', 'icon.png'));
  scheduleCatalogDiscovery();
});

// Busca modelos recién lanzados al arrancar (si hace más de 24 h) y cada 6 h mientras Nexo esté abierto
function scheduleCatalogDiscovery() {
  const check = async () => {
    if (!paths.getDataDir() || getSettings().autoDiscoverModels === false) return;
    const last = models.lastDiscover();
    if (last && Date.now() - new Date(last).getTime() < 24 * 3600e3) return;
    try {
      const r = await models.discoverNewModels();
      send('catalog-changed', r);
      if (r.added.length) send('toast', { text: `Nuevos modelos en el catálogo: ${r.added.slice(0, 4).join(', ')}${r.added.length > 4 ? ` y ${r.added.length - 4} más` : ''}`, type: 'info' });
    } catch (e) { console.error('catalog discover', e); }
  };
  setTimeout(check, 30e3);
  setInterval(check, 6 * 3600e3);
}

app.on('before-quit', () => { quitting = true; try { codepanel.termKillAll(); } catch { } });
app.on('will-quit', async (e) => {
  globalShortcut.unregisterAll();
  if (app._nexoCleaned) return;
  e.preventDefault();
  app._nexoCleaned = true;
  try { flushAll(); chats.flushChats(); } catch { }
  shutdownInput();
  messaging.stopAll();
  try { routines.stop(); teach.cancel(); } catch { }
  await Promise.race([Promise.allSettled([llama.stopAll(), voice.stopWhisper(), mcp.disconnectAll(), closeBrowserEngine()]), new Promise((r) => setTimeout(r, 4000))]);
  app.quit();
});
app.on('window-all-closed', () => { if (!isMac && !tray) app.quit(); });
app.on('activate', () => { if (win) win.show(); });
process.on('uncaughtException', (e) => console.error('uncaught', e));
process.on('unhandledRejection', (e) => console.error('unhandled', e));

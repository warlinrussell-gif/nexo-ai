// Integración de mensajería (Telegram, Discord, Webhook) para Shadow Nexo (estilo Grok Bot)
// Permite que Shadow Nexo atienda canales externos y responda con agentes o bots persistentes.
import { EventEmitter } from 'node:events';
import http from 'node:http';
import crypto from 'node:crypto';
import { WebSocket } from 'ws';
import { load, save, encrypt, decrypt } from './store.js';
import { uid, truncate } from './util.js';
import { onChannelMessage } from './routines.js';

// Seguridad: un canal sin usuarios autorizados NO ejecuta nada (antes cualquiera que encontrara el bot podía
// controlar el PC). El webhook exige "Authorization: Bearer <clave>" (antes cualquier web abierta en el
// navegador podía enviarle órdenes a 127.0.0.1).
const newKey = () => crypto.randomBytes(24).toString('base64url');
function normUsers(v) {
  const list = Array.isArray(v) ? v : String(v || '').split(/[\s,;]+/);
  return [...new Set(list.map((u) => String(u).trim().replace(/^@/, '')).filter(Boolean))].slice(0, 50);
}
function isAllowed(c, username, id) {
  const list = (c.allowedUsers || []).map((u) => String(u).trim().replace(/^@/, '').toLowerCase()).filter(Boolean);
  if (!list.length) return false;
  return list.includes(String(username || '').toLowerCase()) || list.includes(String(id || '').toLowerCase());
}

/** Rutinas con disparador "mensaje": si alguna coincide, se ejecutan y su resultado es la respuesta. */
async function routineReply(c, text, from) {
  let runs = [];
  try { runs = onChannelMessage({ channelId: c.id, text, from }); } catch (e) { console.error('rutinas por mensaje', e.message); }
  if (!runs.length) return null;
  const r = await runs[0].done;
  return r.status === 'succeeded' ? (r.summary || '✅ Hecho.') : `⚠️ La rutina falló: ${r.reason || 'sin motivo'}`;
}

let runner = null; // fn({ channelId, agentId, botId, model, text, from, reply })
const activeChannels = new Map(); // id -> { type, abortController, ws, server, status, lastError, lastMessageAt }

class MessagingManager extends EventEmitter {
  constructor() {
    super();
  }
}

export const messagingEvents = new MessagingManager();

function st() {
  return load('messaging', { channels: [] });
}

export function setRunner(fn) {
  runner = fn;
}

export function listChannels() {
  const s = st();
  return (s.channels || []).map((c) => ({
    ...c,
    token: c.token ? '••••••••' : '',
    hasToken: !!c.token
  }));
}

export function getChannel(id) {
  const s = st();
  const c = (s.channels || []).find((x) => x.id === id);
  if (!c) return null;
  return {
    ...c,
    token: c.token ? '••••••••' : '',
    hasToken: !!c.token
  };
}

export function getRawChannel(id) {
  const s = st();
  return (s.channels || []).find((x) => x.id === id) || null;
}

export function upsertChannel(data) {
  if (!data.name || !String(data.name).trim()) throw new Error('El canal necesita un nombre.');
  const s = st();
  let c = (s.channels || []).find((x) => x.id === data.id);
  const isNew = !c;
  if (isNew) {
    c = {
      id: uid('ch_'),
      type: data.type || 'telegram',
      name: String(data.name).trim(),
      token: '',
      agentId: data.agentId || 'assistant',
      botId: data.botId || null,
      model: data.model || null,
      enabled: data.enabled !== false,
      allowedUsers: normUsers(data.allowedUsers),
      port: data.port || 3820,
      key: newKey(),
      createdAt: Date.now(),
      stats: { received: 0, sent: 0 }
    };
    s.channels.push(c);
  } else {
    if (data.name) c.name = String(data.name).trim();
    if (data.type) c.type = data.type;
    if (data.agentId !== undefined) c.agentId = data.agentId;
    if (data.botId !== undefined) c.botId = data.botId;
    if (data.model !== undefined) c.model = data.model;
    if (data.enabled !== undefined) c.enabled = !!data.enabled;
    if (data.allowedUsers !== undefined) c.allowedUsers = normUsers(data.allowedUsers);
    if (data.port !== undefined) c.port = Number(data.port) || 3820;
    if (data.rotateKey || !c.key) c.key = newKey();
  }

  // Guardar token cifrado si se proporciona uno nuevo
  if (data.token && data.token !== '••••••••') {
    c.token = encrypt(String(data.token).trim());
  }

  save('messaging', s, true);

  // Reiniciar canal si estaba activo
  if (activeChannels.has(c.id)) {
    stopChannel(c.id);
    if (c.enabled) startChannel(c.id);
  }

  return {
    ...c,
    token: c.token ? '••••••••' : '',
    hasToken: !!c.token
  };
}

export function deleteChannel(id) {
  stopChannel(id);
  const s = st();
  const n = (s.channels || []).length;
  s.channels = (s.channels || []).filter((c) => c.id !== id);
  save('messaging', s, true);
  return s.channels.length < n;
}

// ───────────────── Control de Canales ─────────────────

export function channelStatus() {
  const s = st();
  return (s.channels || []).map((c) => {
    const act = activeChannels.get(c.id);
    return {
      id: c.id,
      name: c.name,
      type: c.type,
      enabled: c.enabled,
      connected: !!act?.connected,
      status: act?.status || (c.enabled ? 'stopped' : 'disabled'),
      lastError: act?.lastError || null,
      lastMessageAt: act?.lastMessageAt || null,
      botUser: act?.botUser || null,
      locked: !(c.allowedUsers || []).length && c.type !== 'webhook',
      lastBlocked: act?.lastBlocked || null,
      stats: c.stats || { received: 0, sent: 0 }
    };
  });
}

export async function startChannel(id) {
  const c = getRawChannel(id);
  if (!c) throw new Error('Canal no encontrado: ' + id);
  if (activeChannels.has(id)) stopChannel(id);

  const rawToken = c.token ? decrypt(c.token) : '';

  if (c.type === 'telegram') {
    if (!rawToken) throw new Error('Se requiere un Bot Token de Telegram.');
    await startTelegram(c, rawToken);
  } else if (c.type === 'discord') {
    if (!rawToken) throw new Error('Se requiere un Bot Token de Discord.');
    await startDiscord(c, rawToken);
  } else if (c.type === 'webhook') {
    await startWebhook(c);
  } else {
    throw new Error('Tipo de canal no soportado: ' + c.type);
  }
}

export function stopChannel(id) {
  const act = activeChannels.get(id);
  if (!act) return;

  if (act.abortController) {
    try { act.abortController.abort(); } catch { }
  }
  if (act.ws) {
    try { act.ws.close(); } catch { }
  }
  if (act.server) {
    try { act.server.close(); } catch { }
  }
  activeChannels.delete(id);
}

export async function startAll() {
  const s = st();
  for (const c of s.channels || []) {
    if (c.enabled && !activeChannels.has(c.id)) {
      try {
        await startChannel(c.id);
      } catch (e) {
        console.error(`[messaging] Error al iniciar canal ${c.name}:`, e.message);
      }
    }
  }
}

export function stopAll() {
  for (const id of activeChannels.keys()) {
    stopChannel(id);
  }
}

// ───────────────── Proveedor: Telegram ─────────────────

async function startTelegram(c, token) {
  const controller = new AbortController();
  const entry = {
    type: 'telegram',
    abortController: controller,
    connected: false,
    status: 'connecting',
    lastError: null,
    lastMessageAt: null
  };
  activeChannels.set(c.id, entry);

  // Validar bot token y obtener info
  try {
    const meRes = await fetch(`https://api.telegram.org/bot${token}/getMe`, { signal: controller.signal });
    const meData = await meRes.json();
    if (!meData.ok) throw new Error(meData.description || 'Token de Telegram inválido');
    entry.connected = true;
    entry.status = 'listening';
    entry.botUser = meData.result?.username;
  } catch (e) {
    entry.status = 'error';
    entry.lastError = e.message;
    throw e;
  }

  // Bucle Long-Polling
  (async () => {
    let offset = 0;
    while (!controller.signal.aborted) {
      try {
        const url = `https://api.telegram.org/bot${token}/getUpdates?offset=${offset}&timeout=25`;
        const res = await fetch(url, { signal: controller.signal });
        const data = await res.json();
        if (!data.ok) {
          entry.lastError = data.description;
          await new Promise((r) => setTimeout(r, 4000));
          continue;
        }

        entry.connected = true;
        entry.status = 'listening';

        for (const update of data.result || []) {
          offset = Math.max(offset, update.update_id + 1);
          const msg = update.message;
          if (!msg || !msg.text) continue;

          const fromUsername = msg.from?.username || String(msg.from?.id || '');
          const fromId = String(msg.from?.id || '');
          const live = getRawChannel(c.id) || c; // la lista de usuarios autorizados puede cambiar sin reiniciar el canal

          // Solo usuarios autorizados. Sin ninguno, el canal está bloqueado (se le dice al usuario cómo autorizarse).
          if (!isAllowed(live, fromUsername, fromId)) {
            entry.lastBlocked = { user: fromUsername, id: fromId, at: Date.now() };
            const who = `${msg.from?.username ? '@' + msg.from.username : 'sin nombre de usuario'} (ID ${fromId})`;
            await sendTelegramMessage(token, msg.chat.id, (live.allowedUsers || []).length
              ? '⛔ No tienes permiso para usar este bot.'
              : `🔒 Este bot aún no tiene usuarios autorizados. Tu usuario es ${who}: añádelo en Shadow Nexo → Bots → Mensajería → «${live.name}».`, { plain: true });
            continue;
          }

          entry.lastMessageAt = Date.now();
          c.stats = c.stats || { received: 0, sent: 0 };
          c.stats.received++;
          saveStats(c.id, c.stats);

          // Ejecutar a través de runner si está disponible
          if (runner) {
            // Indicador "escribiendo…" mientras el bot trabaja (Telegram lo borra a los ~5 s)
            const typing = () => fetch(`https://api.telegram.org/bot${token}/sendChatAction`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ chat_id: msg.chat.id, action: 'typing' })
            }).catch(() => { });
            typing();
            const typingTimer = setInterval(typing, 4500);

            try {
              const viaRoutine = await routineReply(live, msg.text, fromUsername);
              if (viaRoutine) {
                await sendTelegramMessage(token, msg.chat.id, viaRoutine);
                c.stats.sent++;
                saveStats(c.id, c.stats);
                continue;
              }
              const replyText = await runner({
                channelId: c.id,
                channelType: 'telegram',
                agentId: c.agentId,
                botId: c.botId,
                model: c.model,
                text: msg.text,
                from: fromUsername,
                chatId: msg.chat.id
              });

              if (replyText) {
                await sendTelegramMessage(token, msg.chat.id, replyText);
                c.stats.sent++;
                saveStats(c.id, c.stats);
              }
            } catch (err) {
              await sendTelegramMessage(token, msg.chat.id, `⚠️ Error: ${err.message}`, { plain: true });
            } finally {
              clearInterval(typingTimer);
            }
          }
        }
      } catch (e) {
        if (controller.signal.aborted) break;
        entry.connected = false;
        entry.status = 'error';
        entry.lastError = e.message;
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  })();
}

async function sendTelegramMessage(token, chatId, text, { plain = false } = {}) {
  // Telegram admite un máximo de 4096 caracteres por mensaje
  const chunks = chunkString(text, 4000);
  const post = async (body) => {
    try {
      const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return (await r.json().catch(() => ({}))).ok === true;
    } catch { return false; }
  };
  for (const chunk of chunks) {
    // Telegram responde 400 (no lanza) cuando el Markdown no es válido: entonces se reenvía como texto plano.
    if (plain || !(await post({ chat_id: chatId, text: chunk, parse_mode: 'Markdown' }))) await post({ chat_id: chatId, text: chunk });
  }
}

// ───────────────── Proveedor: Discord ─────────────────

async function startDiscord(c, token) {
  const controller = new AbortController();
  const entry = {
    type: 'discord',
    abortController: controller,
    connected: false,
    status: 'connecting',
    lastError: null,
    lastMessageAt: null,
    ws: null
  };
  activeChannels.set(c.id, entry);

  const ws = new WebSocket('wss://gateway.discord.gg/?v=10&encoding=json');
  entry.ws = ws;

  let heartbeatInterval = null;
  let heartbeatAck = true;

  ws.on('open', () => {
    entry.connected = true;
    entry.status = 'authenticating';
  });

  ws.on('message', async (data) => {
    try {
      const payload = JSON.parse(data.toString());
      const { op, d, t } = payload;

      // Op 10: Hello -> Iniciar Heartbeat e Identify
      if (op === 10) {
        const interval = d.heartbeat_interval;
        heartbeatInterval = setInterval(() => {
          if (!heartbeatAck) {
            ws.close();
            return;
          }
          heartbeatAck = false;
          ws.send(JSON.stringify({ op: 1, d: null }));
        }, interval);

        // Identify (Intent: GUILD_MESSAGES 512, DIRECT_MESSAGES 4096, MESSAGE_CONTENT 32768)
        ws.send(JSON.stringify({
          op: 2,
          d: {
            token,
            intents: 512 | 4096 | 32768,
            properties: { os: process.platform, browser: 'ShadowNexo', device: 'ShadowNexo' }
          }
        }));
      } else if (op === 11) {
        heartbeatAck = true;
      } else if (op === 0) {
        if (t === 'READY') {
          entry.status = 'listening';
          entry.botUser = d.user?.username;
          entry.botUserId = d.user?.id;
        } else if (t === 'MESSAGE_CREATE') {
          // Ignorar mensajes de bots
          if (d.author?.bot) return;

          const fromUsername = d.author?.username || '';
          const fromId = d.author?.id || '';
          const live = getRawChannel(c.id) || c;

          // Solo usuarios autorizados (sin ninguno, el canal no hace nada; en Discord no se contesta para no hacer ruido).
          if (!isAllowed(live, fromUsername, fromId)) { entry.lastBlocked = { user: fromUsername, id: fromId, at: Date.now() }; return; }

          entry.lastMessageAt = Date.now();
          c.stats = c.stats || { received: 0, sent: 0 };
          c.stats.received++;
          saveStats(c.id, c.stats);

          if (runner) {
            try {
              const viaRoutine = await routineReply(live, d.content, fromUsername);
              if (viaRoutine) {
                await sendDiscordMessage(token, d.channel_id, viaRoutine);
                c.stats.sent++;
                saveStats(c.id, c.stats);
                return;
              }
              const replyText = await runner({
                channelId: c.id,
                channelType: 'discord',
                agentId: c.agentId,
                botId: c.botId,
                model: c.model,
                text: d.content,
                from: fromUsername,
                channel_id: d.channel_id
              });

              if (replyText) {
                await sendDiscordMessage(token, d.channel_id, replyText);
                c.stats.sent++;
                saveStats(c.id, c.stats);
              }
            } catch (err) {
              await sendDiscordMessage(token, d.channel_id, `⚠️ Error: ${err.message}`);
            }
          }
        }
      }
    } catch (e) {
      entry.lastError = e.message;
    }
  });

  ws.on('error', (err) => {
    entry.lastError = err.message;
    entry.status = 'error';
    entry.connected = false;
  });

  ws.on('close', () => {
    clearInterval(heartbeatInterval);
    entry.connected = false;
    entry.status = 'disconnected';
  });
}

async function sendDiscordMessage(token, channelId, text) {
  const chunks = chunkString(text, 1950);
  for (const chunk of chunks) {
    await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ content: chunk })
    });
  }
}

// ───────────────── Proveedor: Webhook ─────────────────

async function startWebhook(c) {
  const port = c.port || 3820;
  const entry = {
    type: 'webhook',
    connected: false,
    status: 'starting',
    lastError: null,
    lastMessageAt: null,
    server: null
  };
  activeChannels.set(c.id, entry);

  if (!c.key) { const s = st(); const raw = (s.channels || []).find((x) => x.id === c.id); if (raw) { raw.key = newKey(); c.key = raw.key; save('messaging', s, true); } }

  const server = http.createServer(async (req, res) => {
    if (req.method === 'POST') {
      // Clave obligatoria: Authorization: Bearer <clave del canal>
      const live = getRawChannel(c.id) || c;
      const got = Buffer.from(String(req.headers.authorization || ''));
      const want = Buffer.from(`Bearer ${live.key || ''}`);
      if (!live.key || got.length !== want.length || !crypto.timingSafeEqual(got, want)) {
        entry.lastBlocked = { user: 'petición sin clave', at: Date.now() };
        res.writeHead(401, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok: false, error: 'Falta la cabecera Authorization: Bearer <clave del canal> (la ves en Bots → Mensajería).' }));
      }
      let body = '';
      req.on('data', (d) => { body += d; if (body.length > 200e3) req.destroy(); });
      req.on('end', async () => {
        try {
          let json;
          try { json = JSON.parse(body || '{}'); } catch { json = { text: body }; }
          const text = json.text || json.message || json.content || '';
          const from = json.from || json.user || 'webhook';

          entry.lastMessageAt = Date.now();
          c.stats = c.stats || { received: 0, sent: 0 };
          c.stats.received++;
          saveStats(c.id, c.stats);

          if (!runner) {
            res.writeHead(503, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ error: 'Runner no inicializado' }));
          }

          const viaRoutine = await routineReply(live, text, from);
          if (viaRoutine) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ ok: true, reply: viaRoutine, routine: true }));
          }

          const replyText = await runner({
            channelId: c.id,
            channelType: 'webhook',
            agentId: c.agentId,
            botId: c.botId,
            model: c.model,
            text,
            from
          });

          c.stats.sent++;
          saveStats(c.id, c.stats);

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, reply: replyText }));
        } catch (e) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: e.message }));
        }
      });
    } else {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end(`Shadow Nexo Webhook Channel [${c.name}] activo en puerto ${port}`);
    }
  });

  entry.server = server;

  await new Promise((resolve, reject) => {
    server.listen(port, '127.0.0.1', () => {
      entry.connected = true;
      entry.status = 'listening';
      resolve();
    });
    server.on('error', (e) => {
      entry.status = 'error';
      entry.lastError = e.message;
      reject(e);
    });
  });
}

// ───────────────── Utilidades ─────────────────

function chunkString(str, size) {
  if (!str) return [];
  const s = String(str);
  const numChunks = Math.ceil(s.length / size);
  const chunks = new Array(numChunks);
  for (let i = 0, o = 0; i < numChunks; ++i, o += size) {
    chunks[i] = s.substr(o, size);
  }
  return chunks;
}

function saveStats(channelId, stats) {
  const s = st();
  const ch = (s.channels || []).find((x) => x.id === channelId);
  if (ch) {
    ch.stats = stats;
    save('messaging', s, false);
  }
}

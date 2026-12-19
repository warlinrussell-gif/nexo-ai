// Voz: transcripción (whisper.cpp local, OpenAI, Groq) y síntesis (Piper local, OpenAI, ElevenLabs).
// La voz del sistema (SAPI/Web Speech) se gestiona en la interfaz.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { getRuntimes, whisperModelPath, piperVoicePath } from './runtimes.js';
import { getProvider, listProviders } from './providers.js';
import { freePort, sleep, uid } from './util.js';
import { dir } from './paths.js';
import { killTree } from './llama.js';

let whisper = null; // { proc, port, model }

async function ensureWhisper(modelId, threads) {
  const rt = getRuntimes().whisper.installed;
  if (!rt) throw new Error('El motor de voz local (whisper.cpp) no está instalado. Instálalo en Ajustes → Voz.');
  const m = whisperModelPath(modelId);
  if (!fs.existsSync(m.path)) throw new Error(`Falta el modelo de voz ${m.id}. Descárgalo en Ajustes → Voz.`);
  if (whisper && whisper.model === m.path && whisper.proc.exitCode === null) return whisper;
  if (whisper) { await killTree(whisper.proc); whisper = null; }
  const port = await freePort(39150);
  const args = ['-m', m.path, '--host', '127.0.0.1', '--port', String(port), '-t', String(threads || Math.max(4, Math.min(8, Math.floor(os.cpus().length / 2)))), '-bo', '1'];
  const proc = spawn(rt.serverPath, args, { cwd: path.dirname(rt.serverPath), windowsHide: true });
  const logs = [];
  proc.stderr.on('data', (d) => { logs.push(d.toString()); if (logs.length > 50) logs.shift(); });
  proc.stdout.on('data', (d) => { logs.push(d.toString()); if (logs.length > 50) logs.shift(); });
  const t = Date.now();
  while (Date.now() - t < 60000) {
    if (proc.exitCode !== null) throw new Error('whisper-server se cerró: ' + logs.slice(-3).join(' '));
    try { const r = await fetch(`http://127.0.0.1:${port}/`); if (r.status < 500) break; } catch { }
    await sleep(300);
  }
  whisper = { proc, port, model: m.path };
  return whisper;
}

/** Deja Whisper cargado para que la primera frase no espere al arranque del motor. */
export async function warm({ engine = 'whisper-local', model = 'small-q5_1', tts, piperVoice, rate } = {}) {
  const jobs = [];
  if (engine === 'whisper-local') jobs.push(ensureWhisper(model));
  if (tts === 'piper') jobs.push(warmPiper(piperVoice, rate));
  await Promise.all(jobs);
}

export async function stopWhisper() { await stopPiper(); if (whisper) { await killTree(whisper.proc); whisper = null; } }

function findKey(type) {
  const p = listProviders({ withKeys: true }).find((x) => x.type === type && x.apiKey);
  return p ? getProvider(p.id) : null;
}

/** wav: Buffer (WAV PCM 16 kHz mono) */
export async function transcribe(wav, { engine = 'whisper-local', model = 'small-q5_1', language = 'es', threads, prompt } = {}) {
  const blob = new Blob([wav], { type: 'audio/wav' });
  if (engine === 'whisper-local') {
    const w = await ensureWhisper(model, threads);
    const fd = new FormData();
    fd.append('file', blob, 'audio.wav');
    fd.append('response_format', 'json');
    fd.append('temperature', '0.0');
    if (language && language !== 'auto') fd.append('language', language);
    if (prompt) fd.append('prompt', prompt);
    // Whisper procesa siempre 30 s de audio; con frases cortas basta un contexto menor (2-3 veces más rápido).
    const ac = audioCtxFor(wav); if (ac) fd.append('audio_ctx', String(ac));
    const r = await fetch(`http://127.0.0.1:${w.port}/inference`, { method: 'POST', body: fd });
    if (!r.ok) throw new Error('Error de transcripción local: ' + r.status);
    const j = await r.json();
    return cleanTranscript(j.text || '');
  }
  const cfg = engine === 'groq'
    ? { p: findKey('groq'), url: 'https://api.groq.com/openai/v1/audio/transcriptions', model: 'whisper-large-v3-turbo' }
    : { p: findKey('openai'), url: 'https://api.openai.com/v1/audio/transcriptions', model: 'gpt-4o-mini-transcribe' };
  if (!cfg.p) throw new Error(`Configura una clave de ${engine === 'groq' ? 'Groq' : 'OpenAI'} en Ajustes → Proveedores para usar esta transcripción.`);
  const fd = new FormData();
  fd.append('file', blob, 'audio.wav');
  fd.append('model', cfg.model);
  if (language && language !== 'auto') fd.append('language', language);
  const r = await fetch(cfg.url, { method: 'POST', headers: { Authorization: `Bearer ${cfg.p.apiKey}` }, body: fd });
  if (!r.ok) throw new Error(`Error de transcripción (${r.status}): ${(await r.text()).slice(0, 200)}`);
  return cleanTranscript((await r.json()).text || '');
}

/** Contexto de audio de Whisper ajustado a la duración del WAV (1500 = 30 s). 0 = completo. */
export function audioCtxFor(wav) {
  try {
    if (wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF') return 0;
    const rate = wav.readUInt32LE(24), bps = wav.readUInt32LE(28);
    const secs = (wav.length - 44) / (bps || rate * 2);
    if (!(secs > 0) || secs > 26) return 0;
    return Math.min(1500, Math.max(640, Math.ceil(((secs + 2) * 50) / 64) * 64));
  } catch { return 0; }
}

// Frases que Whisper se inventa con silencio o ruido de fondo.
const HALLU = /^(gracias por ver( el v[ií]deo)?|subt[ií]tulos (realizados )?por la comunidad de amara\.org|subt[ií]tulos? (en espa[ñn]ol )?(por|de) .*|amara\.org|suscr[ií]bete.*|m[uú]sica|\.+|…)$/i;
function cleanTranscript(t) {
  const out = cleanRaw(t);
  return HALLU.test(out.replace(/[.!¡\s]+$/, '').trim()) ? '' : out;
}
function cleanRaw(t) {
  return t.replace(/\[(BLANK_AUDIO|MÚSICA|Música|música|MUSIC|Music|silencio|SILENCIO)\]/g, '').replace(/\(\s*(música|music|silencio)\s*\)/gi, '').replace(/\s+/g, ' ').trim();
}

/** Texto apto para leer en voz alta: sin código, tablas, enlaces, markdown ni emojis. */
export function speechText(text) {
  return String(text || '')
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/^\s*\|.*\|\s*$/gm, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*#+\s*/gm, '').replace(/^\s*[-*•]\s+/gm, '').replace(/^\s*\d+[.)]\s+/gm, '')
    .replace(/\p{Extended_Pictographic}|\uFE0F/gu, '')
    .replace(/[*_#>`~|]/g, '')
    .replace(/\s+/g, ' ').trim();
}

// Piper persistente: cargar la voz tarda 1-3 s, así que se deja un proceso abierto por voz/velocidad
// y se le pasa una línea por frase (escribe un WAV por línea en una carpeta y devuelve su ruta).
let piperP = null; // { proc, key, outDir, queue:[{resolve,reject,timer}], buf }
function piperKey(voice, speed) { return voice + '|' + (Math.round((speed || 1) * 100) / 100); }
async function stopPiper() { const p = piperP; piperP = null; if (p) { for (const q of p.queue) q.reject(new Error('Piper detenido')); try { p.proc.stdin.end(); } catch { } try { await killTree(p.proc); } catch { } } }
function ensurePiper(voice, speed) {
  const rt = getRuntimes().piper.installed;
  if (!rt) throw new Error('Piper (voz local) no está instalado. Instálalo en Ajustes → Voz.');
  const v = piperVoicePath(voice);
  if (!fs.existsSync(v.onnx)) throw new Error('La voz ' + voice + ' no está descargada. Elígela en el panel de voz para descargarla.');
  const key = piperKey(voice, speed);
  if (piperP && piperP.key === key && piperP.proc.exitCode === null) return piperP;
  if (piperP) stopPiper();
  const outDir = path.join(dir('tmp'), 'piper-' + process.pid);
  fs.mkdirSync(outDir, { recursive: true });
  const proc = spawn(rt.bin, ['--model', v.onnx, '--config', v.json, '--output_dir', outDir, '--length_scale', String(1 / (speed || 1)), '--sentence_silence', '0.12'], { cwd: path.dirname(rt.bin), windowsHide: true });
  const st = { proc, key, outDir, queue: [], buf: '', err: '' };
  proc.stdout.on('data', (d) => {
    st.buf += d.toString();
    let i;
    while ((i = st.buf.indexOf('\n')) >= 0) {
      const line = st.buf.slice(0, i).trim(); st.buf = st.buf.slice(i + 1);
      if (!/\.wav$/i.test(line)) continue;
      const q = st.queue.shift(); if (!q) continue;
      clearTimeout(q.timer);
      fs.readFile(line, (e, data) => { fs.unlink(line, () => { }); e ? q.reject(e) : q.resolve(data); });
    }
  });
  proc.stderr.on('data', (d) => { st.err = (st.err + d.toString()).slice(-600); });
  const fail = () => { if (piperP === st) piperP = null; for (const q of st.queue.splice(0)) { clearTimeout(q.timer); q.reject(new Error('Piper se cerró: ' + st.err.slice(-200))); } };
  proc.on('close', fail); proc.on('error', fail);
  piperP = st;
  return st;
}
function piperSay(voice, speed, line) {
  const st = ensurePiper(voice, speed);
  return new Promise((resolve, reject) => {
    const q = { resolve, reject };
    q.timer = setTimeout(() => { const i = st.queue.indexOf(q); if (i >= 0) st.queue.splice(i, 1); reject(new Error('Piper no respondió a tiempo')); if (piperP === st) stopPiper(); }, 25000);
    st.queue.push(q);
    st.proc.stdin.write(line.replace(/[\r\n]+/g, ' ') + '\n');
  });
}
/** Deja Piper con la voz cargada (sintetiza una sílaba que se descarta). */
export async function warmPiper(voice, speed) { try { await piperSay(voice || 'es_MX-claude-high', speed, 'Hola.'); } catch { } }

/** Devuelve { data: base64, mime, ms } */
export async function synthesize(text, { engine = 'piper', voice, speed = 1, openaiVoice = 'alloy', elevenVoice } = {}) {
  const clean = speechText(text);
  if (!clean) throw new Error('Texto vacío');
  const t0 = Date.now();
  if (engine === 'piper') {
    const wav = await piperSay(voice || 'es_MX-claude-high', speed, clean);
    return { data: wav.toString('base64'), mime: 'audio/wav', ms: Date.now() - t0 };
  }
  if (engine === 'openai') {
    const p = findKey('openai');
    if (!p) throw new Error('Configura tu clave de OpenAI para usar su voz.');
    const r = await fetch('https://api.openai.com/v1/audio/speech', { method: 'POST', headers: { Authorization: `Bearer ${p.apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice: openaiVoice, input: clean, speed, response_format: 'mp3' }) });
    if (!r.ok) throw new Error(`TTS OpenAI ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return { data: Buffer.from(await r.arrayBuffer()).toString('base64'), mime: 'audio/mpeg' };
  }
  if (engine === 'elevenlabs') {
    const key = elevenKey;
    if (!key) throw new Error('Configura tu clave de ElevenLabs en Ajustes → Voz.');
    const vid = elevenVoice || 'JBFqnCBsd6RMkjVDRZzb';
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${vid}?output_format=mp3_44100_128`, { method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: clean, model_id: 'eleven_multilingual_v2' }) });
    if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return { data: Buffer.from(await r.arrayBuffer()).toString('base64'), mime: 'audio/mpeg' };
  }
  throw new Error('Motor de voz desconocido: ' + engine);
}

let elevenKey = '';
export function setElevenKey(k) { elevenKey = k || ''; }

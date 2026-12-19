// Límites reales de contexto y salida de los modelos por API.
// Orden: ajuste a mano → error de «contexto excedido» aprendido → lo que dice el proveedor → catálogo de OpenRouter → tabla → 128000.

const num = (...v) => { for (const x of v) { const n = Number(x); if (Number.isFinite(n) && n > 0) return Math.floor(n); } return 0; };
const min = (...v) => { const l = v.map((x) => num(x)).filter(Boolean); return l.length ? Math.min(...l) : 0; };

/** Lee los límites de una entrada de /models (cada proveedor usa nombres distintos). */
export function fromModelInfo(m, kind) {
  const top = m.top_provider || {};
  const ctx = min(m.context_window_tokens || m.context_length || m.context_window || m.max_context_length || m.max_model_len || m.inputTokenLimit || m.max_input_tokens || m.meta?.n_ctx_train || m.limits?.max_context_window_tokens, top.context_length, m.meta?.n_ctx);
  const out = num(m.maximum_output_tokens, top.max_completion_tokens, m.max_completion_tokens, m.max_output_tokens, m.outputTokenLimit, m.limits?.max_output_tokens, kind === 'anthropic' ? m.max_tokens : 0);
  return { ...(ctx ? { ctx } : {}), ...(out ? { out } : {}) };
}

// Respaldo cuando nadie informa (revisada 2026-12).
const TABLE = [
  [/claude.*(opus|sonnet|haiku|fable)-?5/, 1000000, 128000],
  [/claude/, 200000, 64000],
  [/gpt-?oss/, 131072, 32768],
  [/gpt-?(5|6)/, 400000, 128000],
  [/gpt-?4\.1/, 1047576, 32768],
  [/gpt-?4o/, 128000, 16384],
  [/(^|\/)o[34](-|$)/, 200000, 100000],
  [/gemini-?(2|3)/, 1048576, 65536],
  [/deepseek-?v4/, 1048576, 65536],
  [/deepseek-(chat|reasoner)/, 131072, 8192],
  [/grok-?[45]/, 256000, 32768],
  [/qwen-?4/, 1048576, 65536],
  [/qwen-?3/, 131072, 32768],
  [/llama-?3\.[1-9]/, 131072, 8192],
  [/mistral-(large|medium)/, 131072, 32768],
];

const norm = (id) => String(id).toLowerCase().split('/').pop().replace(/:[a-z]+$/, '');
const bare = (id) => norm(id).replace(/-(uncensored|abliterated|fast|latest)\b/g, '');

/** Límite efectivo de un modelo de un proveedor. `all` = todos los proveedores guardados (para el catálogo de OpenRouter). */
export function modelLimits(p, id, all = []) {
  const info = (p.models || []).find((m) => m.id === id) || {};
  let ctx = num(info.ctx), out = num(info.out), src = ctx ? 'proveedor' : '';
  if (p.type === 'ollama' && p.live?.[id]) { ctx = p.live[id]; src = 'Ollama'; }
  if (!ctx && p.type !== 'ollama' && p.type !== 'lmstudio') {
    const cat = all.filter((x) => x.type === 'openrouter').flatMap((x) => x.models || []).filter((m) => m.ctx);
    const hit = cat.find((m) => norm(m.id) === norm(id)) || cat.find((m) => bare(m.id) === bare(id));
    if (hit) { ctx = hit.ctx; out = out || num(hit.out); src = 'catálogo de OpenRouter'; }
  }
  // Sin respuesta de Ollama no se supone la ventana del modelo: usa la suya (4096 por defecto).
  if (!ctx && p.type === 'ollama') { ctx = 4096; src = 'valor por defecto de Ollama'; }
  if (!ctx) {
    const t = TABLE.find(([re]) => re.test(String(id).toLowerCase()));
    if (t) { ctx = t[1]; out = out || t[2]; src = 'tabla de respaldo'; }
  }
  if (!ctx) { ctx = 128000; src = 'valor por defecto'; }
  const learned = num(p.learned?.[id]);
  if (learned && (learned < ctx || src === 'valor por defecto')) { ctx = learned; src = 'aprendido de un error'; }
  const manual = num(p.ctxModels?.[id], p.ctx);
  if (manual) { ctx = manual; src = 'fijado a mano'; }
  return { ctx, out, src };
}

/** Saca la ventana real del texto de un error de «contexto excedido»; 0 si no la dice. */
export function limitFromError(msg) {
  const s = String(msg || '').replace(/(\d)[,_](?=\d{3}\b)/g, '$1');
  const res = [
    /\d+\s*\+\s*\d+\s*>\s*(\d{4,8})/, // «entrada + salida > ventana»
    /maximum context (?:length|window|size)(?: of this model| for this model)?(?: is|:| of)?\s*(\d{4,8})/i,
    /(?:context (?:length|window|size|limit)|context_length|n_ctx)(?: is| of|:| =)\s*\(?(\d{4,8})/i,
    /available context size\s*\(?(\d{4,8})/i,
    /tokens?\s*>\s*(\d{4,8})\s*(?:maximum|max)/i,
    /(?:exceeds?|over) (?:the )?(?:model'?s )?(?:maximum|max|limit of|context (?:length|window) of)[^\d]{0,30}(\d{4,8})/i,
    /(\d{4,8})[ -]token (?:context|limit)/i,
  ];
  for (const re of res) { const m = re.exec(s); if (m) return Number(m[1]); }
  return 0;
}

/** «200000», «200k», «1m» → número; 0 si no lo es. */
export function parseTokens(text) {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*([km]?)\s*$/i.exec(String(text || ''));
  if (!m) return 0;
  const n = Math.round(Number(m[1].replace(',', '.')) * ({ k: 1000, m: 1000000, '': 1 })[m[2].toLowerCase()]);
  return n >= 1024 ? n : 0;
}

/** Ventana que Ollama usa de verdad: la del modelo cargado, o num_ctx, o su valor por defecto (4096); nunca más que la del modelo. */
export async function ollamaContext(baseUrl, id) {
  const root = baseUrl.replace(/\/v1\/?$/, '').replace(/\/$/, '');
  const get = async (path, body) => {
    const r = await fetch(root + path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: AbortSignal.timeout(4000) });
    return r.ok ? r.json() : {};
  };
  try {
    const [show, ps] = await Promise.all([get('/api/show', { model: id }), get('/api/ps')]);
    const max = num(Object.entries(show.model_info || {}).find(([k]) => k.endsWith('.context_length'))?.[1]);
    const loaded = num((ps.models || []).find((m) => m.name === id || m.model === id)?.context_length);
    if (loaded) return loaded;
    const set = num(/^num_ctx\s+(\d+)/m.exec(show.parameters || '')?.[1], process.env.OLLAMA_CONTEXT_LENGTH);
    return max ? Math.min(max, set || 4096) : set;
  } catch { return 0; }
}

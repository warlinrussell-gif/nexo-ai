// Definición y ejecución de la herramienta "browser", compartida por los agentes de Nexo y el servidor MCP para OpenCode.
import { truncate } from './util.js';
import fs from 'node:fs';
import path from 'node:path';
import { checkFiles } from './browser-common.js';

export const BROWSER_DESCRIPTION = 'Controla el navegador de Nexo (visible para el usuario, con sesión persistente; según Ajustes es el panel integrado o una ventana de Chrome real). Acciones: navigate (url o búsqueda), read (texto de la página + elementos interactivos numerados [n]; offset para seguir leyendo páginas largas), find (text: localiza texto y elementos que lo contienen), click (index), hover (index), type (index, text, submit), fill (fields: [{index, value}] rellena varios campos de un formulario de una vez; checkboxes con value "true"/"false"), select (index, value: elige una opción de un desplegable), press (key: Enter/Tab/Escape/ArrowDown...), scroll (direction, amount), wait (seconds, o text para esperar a que aparezca), back, forward, screenshot (ver la página), console (mensajes y errores de la consola JS), upload (files: rutas completas; index opcional del botón o zona de subida: sube archivos sin abrir el diálogo de Windows), evaluate (script JS). Tras navigate/click usa read para ver el resultado.';

export const BROWSER_PROPERTIES = {
    action: { type: 'string', enum: ['navigate', 'read', 'find', 'click', 'hover', 'type', 'fill', 'select', 'press', 'scroll', 'wait', 'back', 'forward', 'screenshot', 'console', 'evaluate', 'upload'] },
    files: { type: 'array', items: { type: 'string' }, description: 'upload: rutas completas de los archivos a subir' },
    url: { type: 'string' }, index: { type: 'integer' }, text: { type: 'string' }, submit: { type: 'boolean' }, key: { type: 'string' }, direction: { type: 'string', enum: ['up', 'down'] }, amount: { type: 'number' }, script: { type: 'string' },
    value: { type: 'string' }, fields: { type: 'array', items: { type: 'object', properties: { index: { type: 'integer' }, value: { type: 'string' } }, required: ['index', 'value'] } }, offset: { type: 'integer', description: 'Carácter desde el que seguir leyendo (read)' }, seconds: { type: 'number' }
};

/** Acepta "url" o {url}; rechaza lo demás en vez de buscarlo como texto. */
export function urlArg(v) {
    const u = typeof v === 'string' ? v : v?.url;
    if (typeof u !== 'string' || !u.trim()) throw new Error('Indica la dirección o la búsqueda en "url" (texto), p. ej. {"action":"navigate","url":"https://example.com"}.');
    return u.trim();
}

/** Ejecuta una acción sobre un controlador de navegador (integrado o Chrome real). */
// Último texto visto por página: tras clic/scroll/escribir se devuelve solo lo NUEVO (antes ~6k caracteres por clic llenaban el contexto)
let lastSeen = { url: '', lines: new Set() };
function remember(r) { lastSeen = { url: r.url, lines: new Set(String(r.text || '').split('\n').map((l) => l.trim()).filter(Boolean)) }; }
function delta(r, cap = 2500) {
  const lines = String(r.text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const same = lastSeen.url === r.url && lastSeen.lines.size > 0;
  const fresh = same ? lines.filter((l) => !lastSeen.lines.has(l)) : lines;
  remember(r);
  if (!same) return r.text;
  const t = fresh.join('\n');
  return t ? (t.length > cap ? t.slice(0, cap) + '\n[… más texto nuevo: usa action=read]' : t) : '(el texto visible no cambió; usa action=read si necesitas toda la página)';
}
let evalStreak = 0; // evaluate seguidos sin otra acción
/** Si el script usa await a nivel superior, lo envuelve en una función async (expresión o bloque). */
function prepScript(src) {
  const s = String(src || '');
  if (!/\bawait\b/.test(s) || /^\s*\(?\s*async\b/.test(s)) return s;
  try { new Function('return (async () => (' + s + '\n))'); return '(async () => (' + s + '\n))()'; } catch { }
  return '(async () => {\n' + s + '\n})()';
}
export async function runBrowserAction(b, a) {
  evalStreak = a.action === 'evaluate' ? evalStreak + 1 : 0;
    const summary = (s) => `Página: ${s.title || '(sin título)'}\nURL: ${s.url}`;
    switch (a.action) {
      case 'navigate': { const s = await b.navigate(urlArg(a.url || a.text)); const r = await b.read({ maxChars: 6000 }); remember(r); return `${summary(s)}\n\n## Contenido\n${r.text}\n\n## Elementos interactivos\n${r.elements}`; }
      case 'read': { const r = await b.read({ maxChars: 14000, offset: a.offset || 0 }); if (!a.offset) remember(r); return `Página: ${r.title}\nURL: ${r.url}\nScroll: ${r.scrollY}/${r.scrollHeight}px${r.more ? `\nTexto mostrado: caracteres ${r.from}-${r.to} de ${r.total} (continúa con offset=${r.to})` : ''}\n\n## Contenido\n${r.text}\n\n## Elementos interactivos\n${r.elements}`; }
      case 'find': return await b.find(a.text || a.value || '');
      case 'hover': { await b.hover(a.index); return `Ratón sobre [${a.index}]`; }
      case 'fill': return await b.fill(a.fields || []);
      case 'select': return await b.select(a.index, a.value ?? a.text ?? '');
      case 'wait': return await b.wait({ seconds: a.seconds, text: a.text }) + (a.seconds > 30 ? `. OJO: pediste ${a.seconds} s pero cada espera dura como máximo 30 s; si aún no está, vuelve a llamar wait.` : '');
      case 'console': return b.consoleLog();
      case 'click': { const s = await b.click(a.index); const r = await b.read({ maxChars: 5000 }); return `Clic en [${a.index}]. ${summary(s)}\n\n## Contenido nuevo\n${delta(r)}\n\n## Elementos interactivos\n${r.elements}`; }
      case 'type': { const s = await b.type(a.index, a.text || '', a.submit); if (a.submit) { const r = await b.read({ maxChars: 5000 }); return `Escrito y enviado. ${summary(s)}\n\n## Contenido nuevo\n${delta(r)}\n\n## Elementos interactivos\n${r.elements}`; } let d = ''; try { const r = await b.read({ maxChars: 200 }); d = String(r.elements || '').split('\n').find((l) => l.startsWith(`[${a.index}] `)) || ''; } catch { } return `Texto escrito en ${d || `[${a.index}]`}\nComprueba que es la caja correcta (p. ej. el cuadro de petición y no el nombre del proyecto, un buscador u otro campo). Si no lo es, haz clic en la caja correcta (las que tienen CAJA-DE-TEXTO) y vuelve a escribir; no repitas lo mismo.`; }
      case 'press': { const s = await b.press(a.key || 'Enter'); return `Tecla ${a.key || 'Enter'} pulsada. ${summary(s)}`; }
      case 'scroll': { await b.scroll(a.direction || 'down', a.amount || 1); const r = await b.read({ maxChars: 6000 }); return `Desplazado. Scroll ${r.scrollY}/${r.scrollHeight}\n\n## Contenido nuevo\n${delta(r, 5000)}\n\n## Elementos\n${r.elements}`; }
      case 'back': return summary(await b.back());
      case 'forward': return summary(await b.forward());
      case 'screenshot': { const img = await b.screenshot(); return { text: 'Captura del navegador', images: [img] }; }
      case 'evaluate': { const out = truncate(await b.evaluate(prepScript(a.script)), 20000); return evalStreak >= 4 ? `${out}

[Aviso de Nexo: llevas ${evalStreak} evaluate seguidos explorando la página. Es lento. Usa action=scroll (ya desplaza el contenedor correcto) y action=read (devuelve el texto visible y el scroll real); si el contenido es muy largo, lee por tramos con read y offset. Reserva evaluate para una consulta concreta.]` : out; }
      case 'upload': { const list = checkFiles(a.files || a.text, fs, path); if (typeof b.upload !== 'function') throw new Error('Este navegador no permite subir archivos.'); await b.upload(Number.isInteger(a.index) ? a.index : null, list); return `Subidos ${list.length} archivo(s) al selector de archivos${Number.isInteger(a.index) ? ` de [${a.index}]` : ''}: ${list.map((f) => path.basename(f)).join(', ')}. Comprueba con action=read que la página los muestra.`; }
      default: throw new Error('Acción desconocida');
    }
}

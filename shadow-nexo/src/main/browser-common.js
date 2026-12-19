// Lógica compartida por el panel integrado, Chrome y la extensión (una sola copia).

/** Dirección completa, o búsqueda si no parece una dirección. */
export function toUrl(url) {
  const u = String(url || '').trim();
  if (!u) throw new Error('Falta la dirección o la búsqueda.');
  if (/^([a-z]+:\/\/|(about|data|blob|file|chrome|view-source):)/i.test(u)) return u;
  return /\s/.test(u) || !/[.:]/.test(u) ? `https://duckduckgo.com/?q=${encodeURIComponent(u)}` : 'https://' + u;
}

/** Busca un texto en la página: fragmentos donde aparece y elementos interactivos que lo contienen. */
export async function findInPage(b, query) {
  const q = String(query || '').trim();
  if (!q) throw new Error('Indica text con lo que buscar');
  const r = await b.read({ maxChars: 1e9 });
  const low = r.text.toLowerCase(), ql = q.toLowerCase();
  const hits = [];
  for (let i = low.indexOf(ql); i >= 0 && hits.length < 15; i = low.indexOf(ql, i + ql.length)) hits.push(`…${r.text.slice(Math.max(0, i - 80), i + ql.length + 80).replace(/\s+/g, ' ')}… (offset ${Math.max(0, i - 200)})`);
  const els = [...new Set(r.elements.split('\n').filter((l) => l.toLowerCase().includes(ql)))].slice(0, 25);
  if (!hits.length && !els.length) return `"${q}" no aparece en la página (${r.url}).`;
  return `Resultados para "${q}" en ${r.url}:\n\n## En el texto (${hits.length})\n${hits.join('\n') || '—'}\n\n## Elementos interactivos\n${els.join('\n') || '—'}`;
}

/** Expresión (para la página) que devuelve el <input type=file> del elemento [index], el de su formulario/diálogo o el último de la página. */
export function fileInputExpr(index) {
  const el = Number.isInteger(index) ? `document.querySelector('[data-nexo-id="${index}"]')` : 'null';
  return `(() => { const el = ${el}; const all = [...document.querySelectorAll('input[type=file]')]; if (el && el.matches('input[type=file]')) return el; const inner = el && el.querySelector('input[type=file]'); if (inner) return inner; const near = el && el.closest('form, [role=dialog], label, section, div')?.querySelector('input[type=file]'); return near || all[all.length - 1] || null; })()`;
}

/** Comprueba las rutas a subir (absolutas y existentes). */
export function checkFiles(files, fs, path) {
  const list = (Array.isArray(files) ? files : [files]).map((f) => String(f || '').trim()).filter(Boolean);
  if (!list.length) throw new Error('Indica en "files" la ruta completa de los archivos a subir, p. ej. ["E:\\carpeta\\escena1.png"].');
  for (const f of list) { if (!path.isAbsolute(f)) throw new Error(`Usa la ruta completa: ${f}`); if (!fs.existsSync(f)) throw new Error(`No existe el archivo: ${f}`); }
  return list;
}

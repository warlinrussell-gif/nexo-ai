// Scripts que se inyectan en la página. NO copiar código aquí: la fuente única es resources/nexo-extension/read.js
import fs from 'node:fs';
const SOURCE = fs.readFileSync(new URL('../../resources/nexo-extension/read.js', import.meta.url), 'utf8');
// «window» local: no deja nada en la página y así el mismo archivo vale para la extensión y para el resto
const wrap = (call) => `(() => { const __w = {}; ((window) => {\n${SOURCE}\n})(__w); return __w.${call}; })()`;
/** Lista texto y elementos interactivos numerados (sin shadow DOM: aquí los elementos se buscan con querySelector). */
export const READ_SCRIPT = wrap('__nexoRead(false)');
export const scrollScript = (dir, amount) => wrap(`__nexoScroll(${JSON.stringify(String(dir))}, ${Number(amount) || 1})`);

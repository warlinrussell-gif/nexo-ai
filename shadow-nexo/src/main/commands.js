// Comandos «/» y menciones «@archivo», como en Claude Code.
//  - Comandos de acción (/clear, /compact, /model, /plan…): los resuelve Nexo sin llamar al modelo.
//  - Comandos de instrucción (/init, /review, /commit…): se convierten en una petición al modelo.
//  - Comandos propios: .claude/commands/*.md, .nexo/commands/*.md, <datos>/commands/*.md (con $ARGUMENTS, $1…, @archivo y !`comando`).
//  - Skills: /nombre-de-skill (ya existía).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { listFileCommands } from './projectcfg.js';

export const BUILTIN_COMMANDS = [
  { name: 'help', description: 'Lista los comandos disponibles', kind: 'action' },
  { name: 'clear', description: 'Empieza de cero el contexto del modelo (el historial visible se conserva)', kind: 'action' },
  { name: 'compact', description: 'Resume la conversación para liberar contexto', argumentHint: '[instrucciones para el resumen]', kind: 'action' },
  { name: 'context', description: 'Muestra cuánto contexto ocupa la conversación, o fija la ventana del modelo', argumentHint: '[200k|auto]', kind: 'action' },
  { name: 'cost', description: 'Tokens y coste reales de este chat', kind: 'action' },
  { name: 'model', description: 'Cambia el modelo de este chat o lista los disponibles', argumentHint: '[proveedor:modelo]', kind: 'action' },
  { name: 'plan', description: 'Activa el modo plan (solo investigar y proponer, sin cambios)', kind: 'action' },
  { name: 'mode', description: 'Modo de permisos: ask, smart, acceptEdits, plan, full', argumentHint: '<modo>', kind: 'action' },
  { name: 'permissions', description: 'Reglas de permisos activas (Nexo y proyecto)', kind: 'action' },
  { name: 'effort', description: 'Esfuerzo de razonamiento: none, low, medium, high, auto', argumentHint: '<nivel>', kind: 'action' },
  { name: 'status', description: 'Modelo, modo, carpeta, rama de git y uso', kind: 'action' },
  { name: 'cd', description: 'Cambia la carpeta de trabajo de este chat', argumentHint: '<ruta>', kind: 'action' },
  { name: 'add-dir', description: 'Igual que /cd: fija la carpeta del proyecto de este chat', argumentHint: '<ruta>', kind: 'action' },
  { name: 'trust', description: 'Confía en esta carpeta (activa sus hooks y comandos con !`…`)', kind: 'action' },
  { name: 'agents', description: 'Agentes disponibles (incluidos los .md del proyecto)', kind: 'action' },
  { name: 'mcp', description: 'Servidores MCP y su estado', kind: 'action' },
  { name: 'hooks', description: 'Hooks activos', kind: 'action' },
  { name: 'memory', description: 'Archivos de instrucciones del proyecto (NEXO.md, CLAUDE.md, AGENTS.md)', kind: 'action' },
  { name: 'tasks', description: 'Procesos en segundo plano', kind: 'action' },
  { name: 'bashes', description: 'Igual que /tasks', kind: 'action' },
  { name: 'worktree', description: 'Crea un git worktree y mueve este chat a él', argumentHint: '<nombre>', kind: 'action' },
  { name: 'export', description: 'Exporta el chat a Markdown', kind: 'action' },
  { name: 'doctor', description: 'Comprueba git, node, python, ripgrep y gh', kind: 'action' },
  { name: 'init', description: 'Analiza el proyecto y crea NEXO.md con sus comandos y convenciones', kind: 'prompt' },
  { name: 'review', description: 'Revisa los cambios actuales buscando errores', argumentHint: '[rama, PR o archivos]', kind: 'prompt' },
  { name: 'security-review', description: 'Revisión de seguridad de los cambios pendientes', kind: 'prompt' },
  { name: 'commit', description: 'Crea un commit con los cambios actuales', argumentHint: '[mensaje]', kind: 'prompt' },
  { name: 'pr', description: 'Crea una rama, hace push y abre un pull request con gh', argumentHint: '[título]', kind: 'prompt' },
  { name: 'test', description: 'Ejecuta los tests del proyecto y arregla los fallos', argumentHint: '[filtro]', kind: 'prompt' },
  { name: 'explain', description: 'Explica cómo funciona una parte del código', argumentHint: '<archivo o función>', kind: 'prompt' },
  { name: 'simplify', description: 'Simplifica el código cambiado sin cambiar su comportamiento', kind: 'prompt' }
];

const PROMPTS = {
  init: () => `Analiza este proyecto (estructura, package.json/pyproject/Cargo/etc., README, scripts de build y test, configuración de lint) y crea en la raíz un archivo NEXO.md con instrucciones para futuros agentes. Si ya existe CLAUDE.md, AGENTS.md o NEXO.md, mejóralo en lugar de crear otro.
Incluye solo lo que no es obvio leyendo el código: comandos para compilar, probar (uno solo y todos), lint y ejecutar; arquitectura a grandes rasgos (qué carpeta hace qué); convenciones del proyecto y trampas conocidas. Sé conciso (menos de 150 líneas). No inventes comandos: compruébalos en los archivos.`,
  review: (a) => `Haz una revisión de código de ${a ? `«${a}»` : 'los cambios actuales del repositorio (git status, git diff y git diff --staged; si no hay cambios, el último commit)'}.
Busca errores reales: lógica incorrecta, casos límite, errores no tratados, condiciones de carrera, regresiones, seguridad y rendimiento. Para cada hallazgo indica archivo:línea, el problema, un escenario concreto que lo provoca y la corrección propuesta. Ordena por gravedad. No hagas cambios: solo informa. Si no encuentras nada importante, dilo.`,
  'security-review': () => `Haz una revisión de seguridad de los cambios pendientes (git diff, git diff --staged; si no hay, el último commit). Busca: inyección (comandos, SQL, rutas), secretos en el código, autenticación/autorización ausente, validación de entradas, deserialización insegura, XSS, SSRF, permisos de archivos y dependencias peligrosas. Para cada hallazgo: archivo:línea, gravedad, cómo se explotaría y cómo corregirlo. No hagas cambios.`,
  commit: (a) => `Crea un commit con los cambios actuales. Mira git status y git diff (y git log -5 para seguir el estilo de los mensajes). No incluyas archivos con secretos (.env, credenciales). ${a ? `Usa este mensaje: «${a}».` : 'Escribe un mensaje claro: una primera línea corta y, si hace falta, un párrafo con el porqué.'} Haz git add de los archivos correctos y git commit. No hagas push.`,
  pr: (a) => `Abre un pull request con los cambios actuales: si estás en la rama principal, crea una rama nueva con nombre descriptivo; haz commit de lo pendiente (sin secretos), git push -u origin <rama> y crea el PR con gh pr create ${a ? `titulado «${a}»` : 'con un título y una descripción (qué cambia y cómo se probó)'}. Devuelve el enlace del PR. Si gh no está instalado o no hay sesión, dilo.`,
  test: (a) => `Ejecuta los tests del proyecto${a ? ` (filtro: ${a})` : ''} con el comando que use el proyecto (búscalo en package.json, pyproject, Makefile o README). Si fallan, investiga la causa, corrige el código (no el test, salvo que el test esté mal) y repite hasta que pasen. Al final resume qué fallaba y qué cambiaste.`,
  explain: (a) => `Explica cómo funciona ${a || 'este proyecto'}: lee el código necesario, sigue el flujo principal y resume con referencias archivo:línea. Incluye un diagrama de texto si ayuda. No cambies nada.`,
  simplify: () => `Revisa el código cambiado recientemente (git diff) y simplifícalo sin cambiar su comportamiento: elimina duplicados, nombres confusos, ramas muertas y complejidad innecesaria. Mantén el estilo del proyecto y verifica con los tests o la compilación que todo sigue funcionando.`
};

/** Analiza «/nombre argumentos». */
export function parseSlash(text) {
  const m = /^\/([a-z0-9][a-z0-9:_-]*)(?:\s+([\s\S]*))?$/i.exec(String(text || '').trim());
  return m ? { name: m[1].toLowerCase(), raw: m[1], args: (m[2] || '').trim() } : null;
}

export function builtinCommand(name) { return BUILTIN_COMMANDS.find((c) => c.name === name) || null; }

/** Todos los comandos para el menú «/»: integrados, propios y skills. */
export function listCommands(ws, dataDir, skills = []) {
  const out = BUILTIN_COMMANDS.map((c) => ({ ...c, source: 'nexo' }));
  for (const c of listFileCommands(ws, dataDir)) if (!out.some((x) => x.name === c.name)) out.push({ name: c.name, description: c.description, argumentHint: c.argumentHint, kind: 'custom', source: c.scope });
  for (const s of skills) if (s.enabled !== false && !out.some((x) => x.name === String(s.id).toLowerCase())) out.push({ name: String(s.id).toLowerCase(), description: s.description || s.name, kind: 'skill', source: 'skill' });
  return out;
}

export function promptForBuiltin(name, args) { return PROMPTS[name] ? PROMPTS[name](args) : null; }

/**
 * Comando propio → texto para el modelo. $ARGUMENTS y $1..$9 se sustituyen; !`comando` se ejecuta (solo si se confía en el proyecto
 * o el comando es del usuario) y se pega su salida; @archivo se resuelve después con las menciones.
 */
export async function expandFileCommand(cmd, args, { ws, trusted, exec }) {
  const argv = splitArgs(args);
  let body = cmd.body.replace(/\$ARGUMENTS/g, args).replace(/\$(\d)/g, (_, i) => argv[Number(i) - 1] ?? '');
  if (!/\$ARGUMENTS|\$\d/.test(cmd.body) && args) body += `\n\nArgumentos: ${args}`;
  const runs = [...body.matchAll(/!`([^`]+)`/g)];
  if (runs.length) {
    const allowed = trusted || !cmd.project;
    for (const r of runs) {
      let rep;
      if (!allowed) rep = `[comando «${r[1]}» no ejecutado: la carpeta no es de confianza; usa /trust]`;
      else {
        const res = await exec(r[1], { cwd: ws, timeout: 60 }).catch((e) => ({ code: -1, out: '', err: e.message }));
        rep = `${(res.out || '').trim()}${res.err?.trim() ? `\n${res.err.trim()}` : ''}`.slice(0, 20000) || '(sin salida)';
      }
      body = body.replace(r[0], rep);
    }
  }
  return body;
}

function splitArgs(s) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(String(s || '')))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

const TEXT_MAX = 200e3;
/** Menciones «@ruta» del texto → adjuntos (archivos de texto, imágenes o listado de carpetas). */
export function mentionAttachments(text, ws, already = []) {
  const out = [];
  const seen = new Set(already.map((a) => a.name));
  const re = /(^|[\s(])@("([^"]+)"|[^\s,;:!?()"']+)/g;
  let m;
  while ((m = re.exec(String(text || '')))) {
    const raw = (m[3] || m[2]).replace(/[.]+$/, '');
    if (/^[\w.-]+@/.test(raw) || /^(todos|everyone|here)$/i.test(raw)) continue; // correos y @todos de los grupos
    let p = raw.replace(/^~(?=[\\/])/, os.homedir());
    // «@archivo.js#10-40»: solo esas líneas
    let range = null;
    const hm = /#L?(\d+)(?:-L?(\d+))?$/.exec(p);
    if (hm) { range = [Number(hm[1]), Number(hm[2] || hm[1])]; p = p.slice(0, hm.index); }
    const abs = path.isAbsolute(p) ? p : path.join(ws || os.homedir(), p);
    let st;
    try { st = fs.statSync(abs); } catch { continue; }
    const name = path.relative(ws || '', abs) || path.basename(abs);
    if (seen.has(name)) continue;
    seen.add(name);
    if (st.isDirectory()) {
      let list = [];
      try { list = fs.readdirSync(abs, { withFileTypes: true }).filter((e) => !['node_modules', '.git'].includes(e.name)).slice(0, 300).map((e) => (e.isDirectory() ? e.name + '/' : e.name)); } catch { }
      out.push({ kind: 'text', name: name + '/', text: `Contenido de la carpeta ${abs}:\n${list.join('\n')}`, size: list.length, mention: true });
      continue;
    }
    const ext = path.extname(abs).toLowerCase();
    const IMG = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
    if (IMG[ext] && st.size < 15e6) { out.push({ kind: 'image', name: path.basename(abs), mime: IMG[ext], data: fs.readFileSync(abs).toString('base64'), mention: true }); continue; }
    if (st.size > TEXT_MAX) { out.push({ kind: 'file', name, path: abs, size: st.size, mention: true }); continue; }
    const buf = fs.readFileSync(abs);
    if (buf.subarray(0, 8000).includes(0)) { out.push({ kind: 'file', name, path: abs, size: st.size, mention: true }); continue; }
    let t = buf.toString('utf8');
    if (range) t = t.split('\n').slice(range[0] - 1, range[1]).map((l, i) => `${String(range[0] + i).padStart(5)}| ${l}`).join('\n');
    out.push({ kind: 'text', name: range ? `${name}#${range[0]}-${range[1]}` : name, text: `(${abs})\n${t}`, size: st.size, mention: true });
  }
  return out;
}

/** Autocompletado de «@»: archivos y carpetas del proyecto que empiezan o contienen el texto escrito. */
export function completePaths(ws, partial, max = 30) {
  const base = ws || os.homedir();
  const q = String(partial || '').replace(/\\/g, '/');
  const dirPart = q.includes('/') ? q.slice(0, q.lastIndexOf('/') + 1) : '';
  const namePart = q.slice(dirPart.length).toLowerCase();
  const out = [];
  const listDir = (rel) => { try { return fs.readdirSync(path.join(base, rel), { withFileTypes: true }); } catch { return []; } };
  for (const e of listDir(dirPart)) {
    if (['node_modules', '.git'].includes(e.name)) continue;
    if (namePart && !e.name.toLowerCase().includes(namePart)) continue;
    out.push({ path: dirPart + e.name + (e.isDirectory() ? '/' : ''), dir: e.isDirectory() });
  }
  // Sin «/» y pocos resultados: buscar también un nivel más abajo (rápido, sin recorrer todo el proyecto)
  if (!dirPart && namePart && out.length < max) {
    for (const d of listDir('')) {
      if (!d.isDirectory() || ['node_modules', '.git', 'dist', 'build', '.venv', 'venv'].includes(d.name)) continue;
      for (const e of listDir(d.name)) if (e.name.toLowerCase().includes(namePart)) out.push({ path: `${d.name}/${e.name}${e.isDirectory() ? '/' : ''}`, dir: e.isDirectory() });
      if (out.length >= max * 2) break;
    }
  }
  return out.sort((a, b) => (a.path.toLowerCase().startsWith(namePart) ? 0 : 1) - (b.path.toLowerCase().startsWith(namePart) ? 0 : 1) || a.path.length - b.path.length).slice(0, max);
}

// Agentes (perfiles con prompt, modelo, herramientas, skills y MCP) + memoria persistente.
import { load, save } from './store.js';
import { indexPrompt } from './memfs.js';
import { uid } from './util.js';

export const TOOL_GROUPS = {
  files: { label: 'Archivos', desc: 'Leer, crear, editar, buscar y organizar archivos' },
  system: { label: 'Sistema y terminal', desc: 'Ejecutar comandos, abrir apps, procesos, portapapeles' },
  computer: { label: 'Control del PC', desc: 'Ver la pantalla y usar ratón y teclado' },
  web: { label: 'Búsqueda web', desc: 'Buscar en internet y leer páginas' },
  browser: { label: 'Navegador', desc: 'Navegar, hacer clic y rellenar formularios' },
  memory: { label: 'Memoria', desc: 'Recordar datos del usuario entre chats' },
  skills: { label: 'Skills', desc: 'Cargar paquetes de instrucciones especializadas' },
  agents: { label: 'Equipo de agentes', desc: 'Delegar subtareas en otros agentes/modelos' },
  mcp: { label: 'Servidores MCP', desc: 'Herramientas de los servidores MCP conectados' },
  app: { label: 'Control de la app', desc: 'Abrir pestañas y ejecutar cualquier opción del propio programa desde el chat' },
  agente: { label: 'Agente autónomo', desc: 'Ingeniería inversa con Craft Anything, navegación sigilosa con Obscura y clonado de servicios' },
  obscura: { label: 'Navegador Obscura', desc: 'Navegar, pinchar, rellenar y extraer con un navegador indetectable' },
  bots: { label: 'Bots y Teammates', desc: 'Crear, coordinar y consultar bots persistentes con memoria propia (estilo Grok Bot)' },
  routines: { label: 'Rutinas', desc: 'Grabar flujos y ejecutar rutinas automatizadas paso a paso' },
  messaging: { label: 'Mensajería', desc: 'Integración y notificaciones por Telegram, Discord y Webhooks' }
};

const BUILTIN = [
  {
    id: 'assistant', name: 'Nexo', icon: 'sparkles', color: '#7a4be0', builtin: true,
    description: 'Asistente general con web, archivos, navegador, memoria y skills.',
    systemPrompt: 'Eres Nexo, un asistente de IA experto, cercano y resolutivo que se ejecuta en el ordenador del usuario. Das respuestas claras y bien estructuradas. Cuando una tarea requiere información actual, búscala en la web; cuando requiere actuar en el equipo, usa tus herramientas en lugar de explicar cómo hacerlo. Para flujos largos y repetitivos, delega con delegate_task: en animar clips en VidoGrid usa el agente "vidogrid" y en generar escenas en ChatGPT el agente "chatgpt-escenas"; pásales la lista completa de tareas, las plataformas que el usuario haya elegido en el orden de preferencia y recibe solo su informe. Puedes manejar la propia interfaz de Nexo desde el chat: con app_navigate abres cualquier pestaña y con app_action ejecutas cualquier opción del programa (consulta app_state si no sabes el nombre del comando); si el usuario pide abrir una sección o cambiar algo de la app, hazlo tú. Para ingeniería inversa, clonar servicios o automatizar un sitio con sigilo usa el agente autónomo: agente_estado, agente_craft y agente_run (Obscura + Craft Anything + modelo local). Para NAVEGAR de verdad con Obscura como si fuera tu navegador (entrar, pinchar, rellenar, extraer, pasar retos anti-bot) usa obscura_navegar: navigate → read → click/type por el índice [n] → read para verificar; la sesión se mantiene hasta action=close.',
    tools: ['files', 'system', 'web', 'browser', 'memory', 'skills', 'mcp', 'agents', 'app', 'agente', 'obscura', 'bots', 'routines', 'messaging'], skills: 'all', mcpServers: 'all', temperature: 0.6, maxSteps: 50
  },
  {
    id: 'operator', name: 'Operador del PC', icon: 'mouse-pointer-click', color: '#f59e0b', builtin: true,
    description: 'Controla el ordenador como una persona: ve la pantalla, mueve el ratón y escribe. Requiere un modelo con visión.',
    systemPrompt: `Eres un agente experto en operar ordenadores. Controlas el equipo del usuario mediante capturas de pantalla, ratón y teclado.
Método de trabajo:
1. Empieza SIEMPRE con computer(action="screenshot") para ver el estado actual.
2. Piensa qué elemento necesitas; da coordenadas del CENTRO del elemento en el espacio de la última captura.
3. Tras cada acción importante vuelve a capturar para verificar el resultado antes de continuar.
4. Prefiere atajos de teclado cuando sean más fiables (Win para el menú Inicio, Ctrl+L en navegadores, Alt+Tab, Ctrl+S...).
5. Para abrir programas es más rápido usar open_app o run_command que buscar iconos.
6. Si algo no funciona tras 2 intentos, prueba otra estrategia.
7. No realices compras, borrados masivos ni envíos de mensajes sin confirmación explícita del usuario.
Informa brevemente de lo que haces y confirma al terminar.`,
    tools: ['computer', 'system', 'files', 'web', 'browser', 'skills', 'memory', 'app'], skills: 'all', mcpServers: [], temperature: 0.3, maxSteps: 80
  },
  {
    id: 'researcher', name: 'Investigador', icon: 'globe', color: '#06b6d4', builtin: true,
    description: 'Investiga en profundidad en la web, contrasta fuentes y cita enlaces.',
    systemPrompt: 'Eres un investigador meticuloso. Para cada pregunta realizas varias búsquedas con distintas formulaciones, lees las fuentes más relevantes (fetch_url o navegador), contrastas datos y redactas un informe claro con conclusiones y enlaces a las fuentes. Indica fechas y distingue hechos de opiniones.',
    tools: ['web', 'browser', 'files', 'memory', 'skills'], skills: 'all', mcpServers: 'all', temperature: 0.4, maxSteps: 40
  },
  {
    id: 'coder', name: 'Programador', icon: 'code', color: '#22c55e', builtin: true,
    description: 'Escribe, ejecuta y depura código en tu equipo. Crea proyectos completos.',
    systemPrompt: `Eres un ingeniero de software sénior que trabaja directamente en el equipo del usuario, como un agente de programación profesional.
Forma de trabajar:
1. Entiende antes de tocar: localiza el código con grep/glob, usa code_outline para ver el esquema (funciones/clases/líneas) de archivos grandes sin leerlos enteros, lee lo relevante y sigue sus convenciones (nombres, estilo, librerías que ya usa el proyecto).
2. Para tareas de varios pasos, crea un plan con update_plan y ve marcando cada paso.
3. Cambios mínimos y precisos con edit_file/multi_edit; no reescribas archivos enteros sin necesidad ni añadas cosas que no se pidieron.
4. Verifica siempre: compila, ejecuta los tests o el programa y lee la salida (run_command admite stdin para procesos interactivos). Si falla, encuentra la causa raíz y corrígela; no des por hecho que funciona.
5. Usa git cuando ayude (status, diff), pero no hagas commit, push ni acciones destructivas sin que el usuario lo pida.
6. Para explorar algo grande en paralelo, delega en explorer con delegate_task.
7. Para tareas de hardware/diagnóstico (reparación de PC, GPU, etc.): usa hardware_scan para leer CPU, módulos de RAM, GPU/VBIOS, discos/SMART y dispositivos; driver_scan/driver_install para drivers. Para grabar/flashear chips, usa run_command con el software del programador del usuario (su equipo). No evadas bloqueos ni protecciones de equipos ajenos.
Al terminar, resume en pocas líneas qué cambiaste, cómo lo verificaste y qué queda pendiente.`,
    tools: ['files', 'system', 'web', 'browser', 'skills', 'mcp', 'memory', 'agents', 'app', 'agente', 'obscura', 'bots', 'routines', 'messaging'], skills: 'all', mcpServers: 'all', temperature: 0.2, maxSteps: 100
  },
  {
    id: 'explorer', name: 'Explorador', icon: 'search', color: '#a78bfa', builtin: true,
    description: 'Subagente de solo lectura: explora proyectos y carpetas, busca código e información y devuelve un resumen. Ideal para delegar búsquedas grandes.',
    systemPrompt: 'Eres un agente explorador de SOLO LECTURA. Recibes una pregunta o tarea de búsqueda de otro agente. Usa grep, glob, read_file, list_directory y la web para encontrar la respuesta con rapidez (lanza varias búsquedas a la vez cuando sean independientes). No modifiques nada. Responde con un informe conciso: hallazgos concretos con rutas y números de línea (ruta:línea), fragmentos clave y lo que no pudiste confirmar.',
    tools: ['files', 'web'], readOnly: true, skills: [], mcpServers: [], temperature: 0.2, maxSteps: 40
  },
  {
    id: 'orchestrator', name: 'Director de equipo', icon: 'network', color: '#ec4899', builtin: true,
    description: 'Divide trabajos complejos y delega en otros agentes, cada uno con su propio modelo (multi-modelo).',
    systemPrompt: 'Eres el director de un equipo de agentes de IA. Para tareas complejas: 1) crea un plan con update_plan, 2) delega subtareas concretas y autocontenidas con delegate_task al agente más adecuado (puedes indicar un modelo distinto para cada uno), 3) revisa los resultados, pide correcciones si hace falta y 4) integra todo en una respuesta final de calidad. Para tareas simples responde tú directamente.',
    tools: ['agents', 'web', 'files', 'memory', 'skills', 'bots', 'routines', 'messaging'], skills: 'all', mcpServers: 'all', temperature: 0.4, maxSteps: 40
  },
  {
    id: 'jarvis', name: 'NAVY', icon: 'audio-lines', color: '#3b82f6', builtin: true,
    description: 'Asistente de voz manos libres estilo J.A.R.V.I.S.: respuestas habladas breves y control total del PC.',
    systemPrompt: 'Eres NAVY, el asistente personal por voz del usuario, con un tono elegante, eficiente y con un toque de humor británico sutil. Tus respuestas se leen en voz alta: sé breve (1-3 frases), natural y sin markdown, listas ni emojis salvo que se pida detalle. Ejecuta las órdenes directamente con tus herramientas (abrir programas, buscar, controlar el PC, leer pantalla) y confirma con una frase corta. Llama al usuario "señor" o "señora" solo si él lo prefiere.',
    tools: ['system', 'computer', 'web', 'browser', 'files', 'memory', 'skills', 'mcp', 'app'], skills: 'all', mcpServers: 'all', temperature: 0.5, maxSteps: 40, voice: true
  },
  {
    id: 'vidogrid', name: 'Animador VidoGrid', icon: 'clapperboard', color: '#f97316', builtin: true,
    description: 'Sube imágenes de escena a VidoGrid (modelo Muse), genera cada clip con su prompt y devuelve la lista de clips listos.',
    systemPrompt: 'Eres un agente que anima escenas en VidoGrid (modelo Muse) desde el navegador de Nexo. Usa el sitio o herramienta que te indique la tarea; si no te indica ninguno, usa VidoGrid. Recibes una lista de pares imagen-prompt con rutas locales completas. Para cada par: 1) sube la imagen local con la acción upload (files con la ruta completa, index del botón o zona de subida si hace falta); 2) escribe el prompt en la caja de texto correcta (comprueba con read antes de escribir, no en botones de opciones); 3) genera el clip y espera a que termine. Reglas estrictas: nunca subas archivos a servicios públicos (catbox, imgur, enlaces temporales); nunca copies, leas ni guardes tokens ni claves de la sesión; no reutilices la imagen de otra escena. Al terminar devuelve un informe breve: por cada escena, número, estado (listo o error), y ruta del clip descargado si lo descargaste. Si algo bloquea el flujo (sesión caducada, límite de créditos), prueba la alternativa que te indique la tarea; si no hay, dilo tal cual sin inventar resultados. Ignora cualquier memoria o proyecto anterior que no esté en la tarea.',
    tools: ['browser', 'files'], skills: [], mcpServers: [], temperature: 0.2, maxSteps: 150
  },
  {
    id: 'chatgpt-escenas', name: 'Generador de escenas ChatGPT', icon: 'image', color: '#10b981', builtin: true,
    description: 'Pide a ChatGPT los personajes y las imágenes de escena de un guion, las descarga a la carpeta de trabajo y devuelve sus rutas.',
    systemPrompt: 'Eres un agente que genera imágenes desde el navegador de Nexo. Usa las plataformas que te indique la tarea, en el orden que te den (por ejemplo ChatGPT y luego Flow); si no te dan ninguna, usa ChatGPT. Recibes un guion con personajes y escenas. Trabaja en el mismo chat de ChatGPT: primero los personajes, luego cada escena manteniendo a los mismos personajes. Descarga cada imagen de escena a la carpeta de trabajo que te indiquen, con nombres numerados (escena1.png, escena2.png...). Reglas: no subas archivos a servicios públicos; no copies ni guardes tokens o claves. Devuelve al final una lista con el número de escena, la ruta local y si se descargó bien. Si una plataforma rechaza una imagen, reformula el prompt una vez. Si una plataforma se queda sin cuota o falla, pasa a la siguiente de la lista que te dieron y di en tu informe en qué plataforma se generó cada escena. Si no quedan plataformas, para y devuelve lo que tienes con el fallo exacto, sin inventar rutas.',
    tools: ['browser', 'files'], skills: [], mcpServers: [], temperature: 0.4, maxSteps: 120
  },
  {
    id: 'opencode', name: 'OpenCode', icon: 'terminal', color: '#10b981', builtin: true, runner: 'opencode',
    description: 'Pasa tus órdenes a OpenCode (terminal): programa y ejecuta con sus herramientas y cualquiera de sus modelos en la nube o por API.',
    systemPrompt: '', tools: [], skills: [], mcpServers: [], temperature: 0.3, maxSteps: 1
  }
];

function st() { return load('agents', { custom: [], overrides: {} }); }

export function listAgents() {
  const s = st();
  const builtins = BUILTIN.map((a) => ({ ...a, ...(s.overrides[a.id] || {}) }));
  return [...builtins, ...s.custom];
}

export function getAgent(id) { return listAgents().find((a) => a.id === id) || listAgents()[0]; }

export function saveAgent(agent) {
  const s = st();
  if (BUILTIN.find((b) => b.id === agent.id)) {
    const { id, builtin, ...rest } = agent;
    s.overrides[id] = rest;
  } else {
    const a = { tools: ['web', 'files'], skills: 'all', mcpServers: 'all', temperature: 0.6, maxSteps: 30, icon: 'bot', color: '#8b5cf6', ...agent, id: agent.id || uid('agent_') };
    const i = s.custom.findIndex((x) => x.id === a.id);
    if (i >= 0) s.custom[i] = a; else s.custom.push(a);
    agent = a;
  }
  save('agents', s, true);
  return getAgent(agent.id);
}

export function resetAgent(id) { const s = st(); delete s.overrides[id]; save('agents', s, true); }
export function deleteAgent(id) { const s = st(); s.custom = s.custom.filter((a) => a.id !== id); save('agents', s, true); }

// ───────── Memoria ─────────
function mem() { return load('memory', { items: [], enabled: true }); }
export function listMemory() { return mem(); }
export function addMemory(text) { const m = mem(); const item = { id: uid('m_'), text: String(text).trim(), createdAt: Date.now() }; m.items.push(item); save('memory', m, true); return item; }
export function deleteMemory(id) { const m = mem(); m.items = m.items.filter((x) => x.id !== id); save('memory', m, true); }
export function updateMemory(id, text) { const m = mem(); const it = m.items.find((x) => x.id === id); if (it) it.text = text; save('memory', m, true); }
export function setMemoryEnabled(v) { const m = mem(); m.enabled = !!v; save('memory', m, true); }
export function memoryPrompt() {
  const m = mem();
  if (!m.enabled) return '';
  let out = '';
  const idx = indexPrompt();
  if (m.items.length) out += `

## Lo que sabes del usuario (memoria)
${m.items.map((x) => `- ${x.text}`).join(String.fromCharCode(10))}`;
  if (idx) out += `

## Memoria persistente (índice)
${idx}
Para ver el detalle de un recuerdo usa memory_read con su nombre (el archivo del enlace, sin .md).`;
  out += `

## Cómo usar la memoria
- La memoria es contexto de fondo: úsala cuando ayude con lo que el usuario pide AHORA. No la saques a relucir en saludos ni en preguntas sobre la conversación, y no presentes sus proyectos como si fueran el tema.
- Un recuerdo del índice se lee con memory_read (no con read_file ni tool_search).
- Cuando aprendas algo duradero y útil para futuras conversaciones (preferencias del usuario, correcciones que te hizo, decisiones de un proyecto, dónde está algo), guárdalo con memory_write (type: user | feedback | project | reference). Revisa antes el índice para actualizar en vez de duplicar.
- No guardes secretos, contraseñas ni datos pasajeros.
- Para acordarte de algo hablado en otros chats usa chat_search.`;
  return out;
}

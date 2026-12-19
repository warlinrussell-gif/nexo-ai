/* Shadow Nexo · modo código en la interfaz (paridad con Claude Code).
 * Menú «/» de comandos, autocompletado «@» de archivos, chip de permisos y esfuerzo, y panel lateral
 * con Cambios, Git, Terminal, Tareas y Uso. Módulo independiente del bundle: solo usa window.nexo
 * (call/on) y lee el estado de window.__nexoStore. No guarda ni borra chats.
 */
(() => {
  if (window.__nexoCodeLoaded) return;
  window.__nexoCodeLoaded = true;

  /* ---------- utilidades ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = () => window.__nexoStore?.getState?.();
  const call = (...a) => window.nexo.call(...a);
  const on = (ch, fn) => { try { window.nexo.on(ch, fn); } catch (e) { console.warn('[nexo-code]', e); } };
  const safe = fn => { try { return fn(); } catch (e) { console.warn('[nexo-code]', e); } };
  const clean = e => String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  const toast = (t, type = 'info', ms) => safe(() => store()?.toast?.(t, type, ms));
  const errToast = e => toast(clean(e), 'error', 7000);
  const chatId = () => store()?.currentChatId || null;
  const inChat = () => store()?.view === 'chat' && !document.querySelector('main.main .nx-dash');
  const fmt = n => Number(n || 0).toLocaleString('es-ES');
  const kfmt = n => { n = Number(n || 0); return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace('.', ',') + ' M' : n >= 1e4 ? (n / 1e3).toFixed(1).replace('.', ',') + ' k' : fmt(n); };
  const money = c => { c = Number(c || 0); return '$' + (c === 0 ? '0' : c < 0.01 ? c.toFixed(6) : c < 1 ? c.toFixed(4) : c.toFixed(2)).replace('.', ','); };
  const base = p => String(p || '').split(/[\\/]/).filter(Boolean).pop() || String(p || '');
  const dirOf = p => { const s = String(p || ''); const i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\')); return i > 0 ? s.slice(0, i) : ''; };
  const short = (s, n) => { s = String(s || ''); return s.length > n ? '…' + s.slice(-(n - 1)) : s; };
  const ago = ts => { if (!ts) return ''; const s = Math.max(0, (Date.now() - ts) / 1000); return s < 60 ? 'hace ' + Math.round(s) + ' s' : s < 3600 ? 'hace ' + Math.round(s / 60) + ' min' : s < 86400 ? 'hace ' + Math.round(s / 3600) + ' h' : 'hace ' + Math.round(s / 86400) + ' d'; };
  const stripAnsi = s => String(s).replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\x1b\][^\x07]*(\x07|\x1b\\)/g, '').replace(/\r\n/g, '\n').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n');
  const LS = { get: (k, d) => { try { const v = localStorage.getItem('nxc-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('nxc-' + k, JSON.stringify(v)); } catch { } } };

  const svg = p => `<svg viewBox="0 0 24 24">${p}</svg>`;
  const I = {
    code: svg('<path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16"/>'),
    panel: svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M15 4v16"/>'),
    files: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9.5 13h5M12 10.5v5"/>'),
    git: svg('<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="8" r="2.2"/><path d="M6 8.2v7.6M18 10.2c0 4-4 4.3-10.3 6.6"/>'),
    term: svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="m7 9 3 3-3 3M12.5 15H17"/>'),
    tasks: svg('<path d="M4 6h2M4 12h2M4 18h2M9 6h11M9 12h11M9 18h11"/>'),
    gauge: svg('<path d="M12 14 16 9"/><path d="M3.5 18a9 9 0 1 1 17 0"/>'),
    x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
    ref: svg('<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5L20 16M20 20v-4h-4"/>'),
    undo: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
    open: svg('<path d="M14 4h6v6M10 14 20 4M19 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4"/>'),
    stop: svg('<rect x="6" y="6" width="12" height="12" rx="2"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    minus: svg('<path d="M5 12h14"/>'),
    check: svg('<path d="m5 12 5 5 9-10"/>'),
    up: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
    down: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'),
    branch: svg('<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="7" r="2"/><path d="M6 7v10M18 9c0 5-6 4-12 8"/>'),
    folder: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    file: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
    slash: svg('<path d="M15 4 9 20"/>'),
    bolt: svg('<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>'),
    trash: svg('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>'),
    pr: svg('<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="18" r="2.2"/><path d="M6 8.2v7.6M18 15.8V9a3 3 0 0 0-3-3h-4M13 3.5 10.5 6 13 8.5"/>'),
    copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'),
  };

  const MODES = [
    { id: 'ask', label: 'Preguntar', d: 'Pide permiso antes de editar archivos o ejecutar comandos', c: '#8e9ab5' },
    { id: 'smart', label: 'Inteligente', d: 'Solo pregunta lo arriesgado (recomendado)', c: '#34d399' },
    { id: 'acceptEdits', label: 'Aceptar ediciones', d: 'Edita archivos sin preguntar; los comandos sí preguntan', c: '#60a5fa' },
    { id: 'plan', label: 'Modo plan', d: 'Solo investiga y propone un plan; no cambia nada', c: '#a78bfa' },
    { id: 'full', label: 'Acceso total', d: 'No pregunta nada (cuidado)', c: '#e0a043' },
  ];
  const EFFORTS = [['auto', 'Auto'], ['none', 'Sin razonar'], ['low', 'Bajo'], ['medium', 'Medio'], ['high', 'Alto'], ['xhigh', 'Muy alto'], ['max', 'Máximo']];
  const modeOf = id => MODES.find(m => m.id === id) || MODES[1];
  const effortName = v => (EFFORTS.find(e => e[0] === v) || [v, v])[1];

  /* ---------- estado del chat (modo, esfuerzo, carpeta) ---------- */
  const INFO = { key: undefined, data: null, at: 0, busy: false };
  async function refreshInfo(force) {
    const id = chatId();
    if (!force && INFO.key === id && Date.now() - INFO.at < 8000) return INFO.data;
    if (INFO.busy) return INFO.data;
    INFO.busy = true;
    try {
      const d = await call('code.info', id);
      INFO.key = id; INFO.data = d; INFO.at = Date.now();
    } catch (e) { console.warn('[nexo-code] code.info', e); }
    finally { INFO.busy = false; }
    renderChip();
    renderPanelHead();
    return INFO.data;
  }
  function patchChatCache(id, patch) {
    safe(() => window.__nexoStore.setState(s => s.chatCache?.[id] ? { chatCache: { ...s.chatCache, [id]: { ...s.chatCache[id], ...patch } } } : {}));
  }
  async function setMode(m) {
    const id = chatId();
    try {
      if (id) { await call('code.setMode', id, m); patchChatCache(id, { permissionMode: m }); }
      else { const st = store(); await st.saveSettings({ permissions: { ...(st.settings?.permissions || {}), mode: m } }); }
      toast('Permisos: ' + modeOf(m).label + (id ? '' : ' (predeterminado)'), m === 'full' ? 'warning' : 'success', 2500);
    } catch (e) { errToast(e); }
    await refreshInfo(true);
  }
  async function setEffort(v) {
    const id = chatId();
    try {
      if (id) { await call('code.setEffort', id, v); patchChatCache(id, { reasoningEffort: v }); }
      else await store().saveSettings({ reasoningEffort: v });
      toast('Esfuerzo de razonamiento: ' + effortName(v), 'success', 2200);
    } catch (e) { errToast(e); }
    await refreshInfo(true);
  }
  async function pickWorkspace() {
    const id = chatId();
    if (!id) { toast('Abre o empieza un chat para elegir su carpeta.', 'info'); return; }
    try { const p = await call('code.setWorkspace', id, null); if (p) { patchChatCache(id, { workspace: p }); toast('Carpeta del chat: ' + p, 'success', 3000); } } catch (e) { errToast(e); }
    await refreshInfo(true);
    if (PANEL.open) refreshTab(true);
  }

  /* ---------- cuadro del chat: menú «/» y autocompletado «@» ---------- */
  const isTa = t => t && t.tagName === 'TEXTAREA' && !!t.closest('.composer');
  const valueSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
  function setTa(ta, v, caret) {
    valueSetter.call(ta, v);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    const c = caret == null ? v.length : caret;
    ta.focus(); ta.setSelectionRange(c, c);
  }
  function sendComposer(ta) {
    setTimeout(() => {
      const comp = ta.closest('.composer');
      const b = comp && [...comp.querySelectorAll('.composer-bar button')].find(x => /^Enviar/.test(x.title || ''));
      if (b && !b.disabled) b.click();
      else ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
    }, 40);
  }

  const CMDS = { key: undefined, at: 0, list: [] };
  const UNDO = { name: 'undo', description: 'Deshace los cambios de archivos de la última tarea (y su commit)', kind: 'action', source: 'nexo' };
  async function commands() {
    const id = chatId();
    if (CMDS.key === id && Date.now() - CMDS.at < 15000 && CMDS.list.length) return CMDS.list;
    try {
      const l = await call('code.commands', id);
      if (Array.isArray(l)) { CMDS.list = l.some(c => c.name === 'undo') ? l : [...l.slice(0, 1), UNDO, ...l.slice(1)]; CMDS.key = id; CMDS.at = Date.now(); }
    } catch (e) { console.warn('[nexo-code] code.commands', e); }
    return CMDS.list;
  }
  const SRC = { nexo: '', skill: 'skill', project: 'proyecto', user: 'tuyo', global: 'tuyo' };

  const ac = el('div', 'nxc-ac');
  const AC = { kind: null, items: [], idx: 0, ta: null, start: 0, end: 0, dismissed: null, seq: 0, hint: '' };
  function closeAc() { AC.kind = null; AC.items = []; if (ac.parentElement) ac.remove(); }
  function placeAc() {
    const comp = AC.ta?.closest('.composer');
    if (!comp) return closeAc();
    const r = comp.getBoundingClientRect();
    ac.style.left = (r.left + 6) + 'px';
    ac.style.width = Math.max(260, Math.min(r.width - 12, 680)) + 'px';
    ac.style.bottom = (window.innerHeight - r.top + 6) + 'px';
    ac.style.maxHeight = Math.max(140, Math.min(360, r.top - 70)) + 'px';
  }
  function renderAc() {
    if (!AC.kind) return;
    if (AC.kind === 'hint') {
      ac.innerHTML = `<div class="nxc-hint">${I.slash}<span>${esc(AC.hint)}</span></div>`;
    } else if (!AC.items.length) {
      ac.innerHTML = `<div class="nxc-hint">${AC.kind === 'at' ? 'Ningún archivo coincide' : 'Ningún comando coincide'}</div>`;
    } else if (AC.kind === 'slash') {
      ac.innerHTML = `<div class="nxc-ac-h">Comandos <small>↑↓ elegir · Tab completar · Enter usar · Esc cerrar</small></div>` + AC.items.map((c, i) => `<button class="nxc-it ${i === AC.idx ? 'on' : ''}" data-i="${i}"><b>/${esc(c.name)}</b>${c.argumentHint ? `<i>${esc(c.argumentHint)}</i>` : ''}<span>${esc(c.description || '')}</span>${SRC[c.source] ?? c.source ? `<em>${esc(SRC[c.source] ?? c.source)}</em>` : ''}</button>`).join('');
    } else {
      ac.innerHTML = `<div class="nxc-ac-h">Archivos <small>${esc(short(INFO.data?.workspace || '', 46))}</small></div>` + AC.items.map((f, i) => `<button class="nxc-it file ${i === AC.idx ? 'on' : ''}" data-i="${i}">${f.dir ? I.folder : I.file}<b>${esc(f.path)}</b></button>`).join('');
    }
    if (!ac.parentElement) document.body.appendChild(ac);
    placeAc();
    $('.nxc-it.on', ac)?.scrollIntoView({ block: 'nearest' });
  }
  let atTimer = 0;
  async function onType(ta) {
    const v = ta.value, caret = ta.selectionStart ?? v.length, before = v.slice(0, caret);
    if (AC.dismissed != null && AC.dismissed === v) return;
    AC.dismissed = null;
    AC.ta = ta;
    let m = /^\/([\w:.-]*)$/.exec(before);
    if (m) {
      const seq = ++AC.seq, q = m[1].toLowerCase();
      const list = await commands();
      if (seq !== AC.seq) return;
      const score = c => c.name.startsWith(q) ? 0 : c.name.includes(q) ? 1 : q.length >= 3 && (c.description || '').toLowerCase().includes(q) ? 2 : 9;
      AC.items = list.map((c, i) => [score(c), i, c]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
      if (AC.kind !== 'slash' || AC.q !== q) AC.idx = 0;
      AC.kind = 'slash'; AC.q = q; AC.start = 0; AC.end = caret + (/^[\w:.-]*/.exec(v.slice(caret))?.[0].length || 0);
      return renderAc();
    }
    m = /^\/([\w:.-]+) $/.exec(v);
    if (m && caret === v.length) {
      const c = (await commands()).find(x => x.name === m[1].toLowerCase());
      if (c?.argumentHint) { AC.kind = 'hint'; AC.items = []; AC.hint = `/${c.name} ${c.argumentHint} — ${c.description || ''}`; return renderAc(); }
    }
    m = /(^|[\s(])@("?)([^\s@"]*)$/.exec(before);
    if (m) {
      const partial = m[3], seq = ++AC.seq;
      const start = caret - partial.length - m[2].length - 1;
      clearTimeout(atTimer);
      atTimer = setTimeout(async () => {
        let list = [];
        try { list = await call('code.complete', chatId(), partial); } catch (e) { console.warn('[nexo-code] code.complete', e); }
        if (seq !== AC.seq) return;
        if (!INFO.data) refreshInfo();
        if (AC.kind !== 'at' || AC.q !== partial) AC.idx = 0;
        AC.kind = 'at'; AC.q = partial; AC.items = list || []; AC.start = start;
        AC.end = caret + (/^[^\s"]*"?/.exec(ta.value.slice(caret))?.[0].length || 0);
        renderAc();
      }, partial ? 110 : 0);
      return;
    }
    AC.seq++;
    closeAc();
  }
  function pick(i, how) {
    const it = AC.items[i], ta = AC.ta;
    if (!it || !ta) return;
    const v = ta.value;
    if (AC.kind === 'slash') {
      const rest = v.slice(AC.end).trim();
      const needs = /^</.test(it.argumentHint || '') || it.kind === 'skill';
      const runNow = how !== 'tab' && !needs && !rest;
      const txt = '/' + it.name + (rest ? ' ' + rest : (runNow ? '' : ' '));
      closeAc();
      AC.dismissed = runNow ? txt : null;
      setTa(ta, txt);
      if (runNow) sendComposer(ta);
      else onType(ta);
      return;
    }
    const p = /\s/.test(it.path) ? `"${it.path}"` : it.path;
    const ins = '@' + p + (it.dir ? '' : ' ');
    const nv = v.slice(0, AC.start) + ins + v.slice(AC.end).replace(/^ /, it.dir ? '' : '');
    closeAc();
    setTa(ta, nv, AC.start + ins.length - (it.dir && /\s/.test(it.path) ? 1 : 0));
    if (it.dir) onType(ta);
  }
  ac.addEventListener('mousedown', e => {
    e.preventDefault();
    const b = e.target.closest('.nxc-it');
    if (b) pick(Number(b.dataset.i), 'click');
  });
  const stopKey = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  window.addEventListener('keydown', e => {
    if (MENU.open && e.key === 'Escape') { closeMenu(); stopKey(e); return; }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'j' || e.key === 'J')) { togglePanel(); stopKey(e); return; }
    if (!AC.kind || !isTa(e.target) || e.isComposing) return;
    if (AC.kind === 'hint') { if (e.key === 'Escape') { AC.dismissed = e.target.value; closeAc(); stopKey(e); } return; }
    const n = AC.items.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!n) return; AC.idx = (AC.idx + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; renderAc(); stopKey(e); }
    else if (e.key === 'Tab' && !e.shiftKey) { if (!n) return; pick(AC.idx, 'tab'); stopKey(e); }
    else if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey) { if (!n) return; pick(AC.idx, 'enter'); stopKey(e); }
    else if (e.key === 'Escape') { AC.dismissed = e.target.value; closeAc(); stopKey(e); }
  }, true);
  document.addEventListener('input', e => { if (isTa(e.target)) onType(e.target); }, true);
  document.addEventListener('click', e => { if (isTa(e.target) && (AC.kind || /[@/]/.test(e.target.value))) onType(e.target); }, true);
  document.addEventListener('keyup', e => { if (isTa(e.target) && /^(Arrow(Left|Right)|Home|End)$/.test(e.key)) onType(e.target); }, true);
  document.addEventListener('focusout', e => { if (isTa(e.target)) setTimeout(() => { if (document.activeElement !== e.target) closeAc(); }, 160); }, true);
  window.addEventListener('resize', () => { if (AC.kind) placeAc(); if (MENU.open) placeMenu(); });

  /* ---------- chip de permisos y esfuerzo (en la barra del cuadro) ---------- */
  const chip = el('button', 'tool-btn nxc-chip');
  const pbtn = el('button', 'tool-btn nxc-pbtn', I.code + '<span>Código</span><em></em>');
  pbtn.title = 'Panel de código: cambios, git, terminal, tareas y uso (Ctrl+J)';
  pbtn.addEventListener('click', () => togglePanel());
  chip.addEventListener('click', e => { e.stopPropagation(); MENU.open ? closeMenu() : openMenu(); });
  function curMode() {
    const d = INFO.data;
    if (d && INFO.key === chatId()) return d.mode;
    const st = store(), ch = st?.chatCache?.[st?.currentChatId];
    return ch?.permissionMode || st?.settings?.permissions?.mode || 'smart';
  }
  function curEffort() {
    const d = INFO.data;
    if (d && INFO.key === chatId()) return d.effort || 'auto';
    const st = store(), ch = st?.chatCache?.[st?.currentChatId];
    return ch?.reasoningEffort || st?.settings?.reasoningEffort || 'auto';
  }
  function renderChip() {
    const m = modeOf(curMode()), ef = curEffort();
    const h = `<i style="--m:${m.c}"></i><b>${esc(m.label)}</b>${ef && ef !== 'auto' ? `<span>· ${esc(effortName(ef))}</span>` : ''}`;
    if (chip.dataset.h !== h) { chip.dataset.h = h; chip.innerHTML = h; chip.style.setProperty('--m', m.c); }
    chip.classList.toggle('warn', m.id === 'full');
    chip.title = `Permisos: ${m.label} — ${m.d}. Esfuerzo: ${effortName(ef)}. Clic para cambiar.`;
  }
  function mountComposer() {
    const bars = [...document.querySelectorAll('.composer .composer-bar')];
    const bar = bars.find(b => b.offsetParent) || bars[0];
    if (!bar) { if (chip.parentElement) chip.remove(); if (pbtn.parentElement) pbtn.remove(); return; }
    const perm = [...bar.children].find(b => /^Permisos de las herramientas/.test(b.title || ''));
    if (perm) perm.classList.add('nxc-hide');
    if (perm) { if (perm.nextElementSibling !== chip) perm.after(chip); }
    else if (chip.parentElement !== bar) bar.insertBefore(chip, bar.children[1] || null);
    if (chip.nextElementSibling !== pbtn) chip.after(pbtn);
    pbtn.classList.toggle('on', PANEL.open);
  }

  const menu = el('div', 'nxc-menu');
  const MENU = { open: false };
  function closeMenu() { MENU.open = false; menu.remove(); }
  function placeMenu() {
    const r = chip.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 340)) + 'px';
    menu.style.bottom = (window.innerHeight - r.top + 8) + 'px';
  }
  function renderMenu() {
    const id = chatId(), cur = curMode(), ef = curEffort(), ws = INFO.data?.workspace;
    menu.innerHTML = `
      <div class="h">${id ? 'Permisos de este chat' : 'Permisos predeterminados'}</div>
      ${MODES.map(m => `<button class="md ${m.id === cur ? 'on' : ''}" data-mode="${m.id}"><i style="--m:${m.c}"></i><span><b>${esc(m.label)}</b><small>${esc(m.d)}</small></span>${m.id === cur ? I.check : ''}</button>`).join('')}
      <div class="h">Esfuerzo de razonamiento</div>
      <div class="ef">${EFFORTS.map(([v, l]) => `<button data-effort="${v}" class="${v === ef ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>
      <div class="h">Carpeta del proyecto</div>
      <button class="ws" data-a="ws" ${id ? '' : 'disabled'}>${I.folder}<span title="${esc(ws || '')}">${esc(short(ws || 'Predeterminada', 40))}</span><em>${id ? 'Cambiar…' : 'abre un chat'}</em></button>
      ${INFO.data?.workspace && INFO.data.trusted === false && INFO.data.projectHooks ? `<div class="note">Carpeta sin confianza: sus hooks y comandos <code>!\`…\`</code> no se ejecutan. Usa <code>/trust</code>.</div>` : ''}
      <button class="pn" data-a="panel">${I.panel}<span>${PANEL.open ? 'Cerrar' : 'Abrir'} el panel de código</span><kbd>Ctrl+J</kbd></button>`;
  }
  async function openMenu() {
    MENU.open = true;
    renderMenu();
    document.body.appendChild(menu);
    placeMenu();
    await refreshInfo(true);
    if (MENU.open) { renderMenu(); placeMenu(); }
  }
  menu.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.mode) { closeMenu(); await setMode(b.dataset.mode); return; }
    if (b.dataset.effort) { await setEffort(b.dataset.effort); renderMenu(); return; }
    if (b.dataset.a === 'ws') { closeMenu(); await pickWorkspace(); return; }
    if (b.dataset.a === 'panel') { closeMenu(); togglePanel(); }
  });
  document.addEventListener('mousedown', e => { if (MENU.open && !menu.contains(e.target) && !chip.contains(e.target)) closeMenu(); }, true);

  /* ---------- panel lateral ---------- */
  const TABS = [['changes', 'Cambios', I.files], ['git', 'Git', I.git], ['term', 'Terminal', I.term], ['tasks', 'Tareas', I.tasks], ['usage', 'Uso', I.gauge]];
  const PANEL = { open: !!LS.get('open', false), tab: LS.get('tab', 'changes'), w: Math.max(340, Math.min(900, LS.get('w', 460))), key: undefined, loading: false };
  if (!TABS.some(t => t[0] === PANEL.tab)) PANEL.tab = 'changes';
  const panel = el('aside', 'nxc-panel', `
    <div class="nxc-grip" title="Arrastra para cambiar el ancho"></div>
    <header><span class="t">${I.code}<b>Código</b></span><span class="ws"></span><button class="ic" data-a="refresh" title="Actualizar">${I.ref}</button><button class="ic" data-a="close" title="Cerrar (Ctrl+J)">${I.x}</button></header>
    <nav>${TABS.map(([id, l, ic]) => `<button data-tab="${id}">${ic}<span>${l}</span><em></em></button>`).join('')}</nav>
    <div class="nxc-body">${TABS.map(([id]) => `<section data-pane="${id}"></section>`).join('')}</div>`);
  const pane = id => $(`[data-pane="${id}"]`, panel);
  const tabBadge = (id, v) => { const e = $(`[data-tab="${id}"] em`, panel); if (e) { e.textContent = v || ''; e.classList.toggle('on', !!v); } };
  function togglePanel(v) {
    PANEL.open = v == null ? !PANEL.open : !!v;
    LS.set('open', PANEL.open);
    applyPanel();
    if (PANEL.open) { refreshInfo(); refreshTab(true); }
  }
  function applyPanel() {
    const show = PANEL.open && inChat();
    if (show && !panel.parentElement) document.body.appendChild(panel);
    if (!show && panel.parentElement) panel.remove();
    document.body.classList.toggle('nxc-open', show);
    document.documentElement.style.setProperty('--nxc-w', PANEL.w + 'px');
    for (const b of panel.querySelectorAll('nav [data-tab]')) b.classList.toggle('on', b.dataset.tab === PANEL.tab);
    for (const s of panel.querySelectorAll('[data-pane]')) s.hidden = s.dataset.pane !== PANEL.tab;
    pbtn.classList.toggle('on', PANEL.open);
  }
  function renderPanelHead() {
    const ws = INFO.data?.workspace || '';
    const e = $('header .ws', panel);
    if (e && e.dataset.v !== ws) { e.dataset.v = ws; e.textContent = short(ws, 48); e.title = ws ? 'Carpeta del chat: ' + ws : ''; }
  }
  panel.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]');
    if (t && t.closest('nav')) { PANEL.tab = t.dataset.tab; LS.set('tab', PANEL.tab); applyPanel(); refreshTab(true); return; }
    const a = e.target.closest('header [data-a]');
    if (a?.dataset.a === 'close') togglePanel(false);
    if (a?.dataset.a === 'refresh') { refreshInfo(true); refreshTab(true); }
  });
  // Ancho del panel arrastrando el borde
  $('.nxc-grip', panel).addEventListener('mousedown', e => {
    e.preventDefault();
    const x0 = e.clientX, w0 = PANEL.w;
    document.body.classList.add('nxc-drag');
    const mv = ev => { PANEL.w = Math.max(340, Math.min(Math.min(900, window.innerWidth - 420), w0 + (x0 - ev.clientX))); document.documentElement.style.setProperty('--nxc-w', PANEL.w + 'px'); };
    const up = () => { document.body.classList.remove('nxc-drag'); window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); LS.set('w', PANEL.w); };
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
  });

  const empty = (t, sub) => `<div class="nxc-empty"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const errBox = e => `<div class="nxc-err">${esc(clean(e))}</div>`;
  function diffHtml(d, max = 5000) {
    if (!d) return '<div class="nxc-none">Sin diferencias de texto visibles (solo saltos de línea o espacios).</div>';
    const lines = d.split('\n');
    const cut = lines.length > max;
    return '<pre class="nxc-diff">' + lines.slice(0, max).map(l => {
      const c = l.startsWith('+++') || l.startsWith('---') || l.startsWith('diff ') || l.startsWith('index ') ? 'h' : l[0] === '+' ? 'a' : l[0] === '-' ? 'd' : l.startsWith('@@') ? 'k' : '';
      return `<span class="${c}">${esc(l) || ' '}</span>`;
    }).join('') + (cut ? `<span class="k">… ${fmt(lines.length - max)} líneas más</span>` : '') + '</pre>';
  }
  function twoStep(b, label) {
    if (b.dataset.armed) return true;
    const old = b.innerHTML;
    b.dataset.armed = '1'; b.classList.add('armed'); b.innerHTML = label;
    setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.classList.remove('armed'); b.innerHTML = old; } }, 3500);
    return false;
  }
  function refreshTab(force) {
    if (!PANEL.open || !panel.parentElement) return;
    const f = { changes: loadChanges, git: loadGit, term: showTerm, tasks: loadTasks, usage: loadUsage }[PANEL.tab];
    if (f) safe(() => f(force));
  }

  /* ----- Cambios del chat ----- */
  const CH = { open: new Set(), list: [] };
  const STN = { added: ['A', 'Nuevo'], modified: ['M', 'Modificado'], deleted: ['D', 'Borrado'] };
  async function loadChanges() {
    const box = pane('changes'), id = chatId();
    if (!id) { box.innerHTML = empty('Abre un chat para ver sus cambios.', 'Aquí aparecen los archivos que Nexo crea, edita o borra en el chat, con su diff, y puedes revertirlos uno a uno.'); return; }
    let list;
    try { list = await call('code.changes', id); } catch (e) { box.innerHTML = errBox(e); return; }
    if (id !== chatId()) return;
    CH.list = list || [];
    setChangesBadge(CH.list.length);
    if (!CH.list.length) { box.innerHTML = empty('Este chat aún no ha cambiado archivos.', 'Cuando Nexo edite o cree archivos aparecerán aquí con su diff. También puedes usar /undo para deshacer la última tarea.'); return; }
    const add = CH.list.reduce((s, f) => s + (f.added || 0), 0), rem = CH.list.reduce((s, f) => s + (f.removed || 0), 0);
    box.innerHTML = `<div class="nxc-sum"><b>${CH.list.length} archivo${CH.list.length === 1 ? '' : 's'}</b><span class="a">+${fmt(add)}</span><span class="d">−${fmt(rem)}</span></div>` +
      CH.list.map(f => `<div class="nxc-file ${CH.open.has(f.path) ? 'open' : ''}" data-p="${esc(f.path)}">
        <div class="row" data-a="toggle" title="${esc(f.path)}"><span class="st ${f.status}" title="${STN[f.status]?.[1] || f.status}">${STN[f.status]?.[0] || '?'}</span>
        <span class="nm"><b>${esc(base(f.path))}</b><small>${esc(short(dirOf(f.path), 60))}</small></span>
        <span class="cnt">${f.binary ? '<i>binario</i>' : !f.added && !f.removed && f.status === 'modified' ? '<i title="Solo cambian los saltos de línea o espacios invisibles">fin de línea</i>' : `<i class="a">+${fmt(f.added)}</i><i class="d">−${fmt(f.removed)}</i>`}</span>
        <span class="acts">${f.status !== 'deleted' ? `<button class="ic" data-a="open" title="Abrir el archivo">${I.open}</button>` : ''}<button class="ic rv" data-a="revert" title="Revertir este archivo">${I.undo}</button></span></div>
        <div class="diff"></div></div>`).join('');
    for (const p of CH.open) { const n = [...box.querySelectorAll('.nxc-file')].find(x => x.dataset.p === p); if (n) loadFileDiff(n); else CH.open.delete(p); }
  }
  async function loadFileDiff(n) {
    const d = $('.diff', n);
    d.innerHTML = '<div class="nxc-none">Cargando…</div>';
    try { const r = await call('code.fileDiff', chatId(), n.dataset.p); d.innerHTML = r.binary ? '<div class="nxc-none">Archivo binario: no se muestra el diff.</div>' : diffHtml(r.diff); }
    catch (e) { d.innerHTML = errBox(e); }
  }
  pane('changes').addEventListener('click', async e => {
    const n = e.target.closest('.nxc-file'); if (!n) return;
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'open') { e.stopPropagation(); call('code.openPath', n.dataset.p).catch(errToast); return; }
    if (a === 'revert') {
      e.stopPropagation();
      const b = e.target.closest('button');
      if (!twoStep(b, '¿Revertir?')) return;
      try { const r = await call('code.revertFile', chatId(), n.dataset.p); toast(`${base(n.dataset.p)}: ${r === 'borrado' ? 'eliminado (lo había creado el chat)' : 'restaurado a como estaba'}`, 'success', 3500); } catch (err) { errToast(err); }
      loadChanges();
      return;
    }
    if (a === 'toggle') {
      const p = n.dataset.p;
      if (CH.open.has(p)) { CH.open.delete(p); n.classList.remove('open'); $('.diff', n).innerHTML = ''; }
      else { CH.open.add(p); n.classList.add('open'); loadFileDiff(n); }
    }
  });
  function setChangesBadge(n) {
    tabBadge('changes', n || '');
    const e = $('em', pbtn); if (e) { e.textContent = n ? String(n) : ''; e.classList.toggle('on', !!n); }
  }
  async function countChanges() {
    const id = chatId();
    if (!id) { setChangesBadge(0); return; }
    try { const l = await call('code.changes', id); if (id === chatId()) setChangesBadge((l || []).length); } catch { }
  }

  /* ----- Git ----- */
  const GIT = { st: null, open: new Set(), busy: false, out: '', pr: false };
  const GST = { M: 'Modificado', A: 'Añadido', D: 'Borrado', R: 'Renombrado', C: 'Copiado', U: 'Conflicto', untracked: 'Nuevo (sin seguimiento)' };
  async function loadGit() {
    const box = pane('git'), id = chatId();
    let s;
    try { s = await call('git.status', id); } catch (e) { box.innerHTML = errBox(e); return; }
    if (id !== chatId()) return;
    GIT.st = s;
    if (!s?.repo) { box.innerHTML = empty(`${esc(short(s?.cwd || 'Esta carpeta', 60))} no es un repositorio de git.`, 'Elige otra carpeta desde el chip de permisos del cuadro de texto, o pídele a Nexo «inicializa git aquí».'); tabBadge('git', ''); return; }
    tabBadge('git', s.files.length || '');
    const staged = s.files.filter(f => f.staged), un = s.files.filter(f => !f.staged);
    const row = (f, isStaged) => `<div class="nxc-file ${GIT.open.has((isStaged ? 'S:' : 'U:') + f.path) ? 'open' : ''}" data-p="${esc(f.path)}" data-s="${isStaged ? 1 : ''}">
      <div class="row" data-a="gdiff" title="${esc(f.path)}"><span class="st g${esc(f.status)}" title="${esc(GST[f.status] || f.status)}">${f.status === 'untracked' ? 'U' : esc(f.status)}</span>
      <span class="nm"><b>${esc(base(f.path))}</b><small>${esc(dirOf(f.path))}</small></span>
      <span class="acts">${!isStaged && f.status !== 'untracked' ? `<button class="ic rv" data-a="discard" title="Descartar los cambios de este archivo">${I.undo}</button>` : ''}<button class="ic" data-a="${isStaged ? 'unstage' : 'stage'}" title="${isStaged ? 'Quitar del commit' : 'Añadir al commit'}">${isStaged ? I.minus : I.plus}</button></span></div><div class="diff"></div></div>`;
    box.innerHTML = `
      <div class="nxc-gh">
        <label class="br">${I.branch}<select data-a="checkout" title="Cambiar de rama">${s.branches.map(b => `<option ${b === s.branch ? 'selected' : ''}>${esc(b)}</option>`).join('') || `<option>${esc(s.branch)}</option>`}</select></label>
        <button class="ic" data-a="newbranch" title="Nueva rama">${I.plus}</button>
        <span class="sync">${s.upstream ? `<span title="Commits por subir">${I.up}${s.ahead}</span><span title="Commits por bajar">${I.down}${s.behind}</span>` : '<small>sin rama remota</small>'}</span>
        <span class="sp"></span>
        <button class="b" data-a="pull" title="git pull --ff-only">${I.down}Pull</button>
        <button class="b" data-a="push" title="git push">${I.up}Push</button>
        <button class="b" data-a="pr" title="Abrir un pull request con gh">${I.pr}PR</button>
      </div>
      <div class="nxc-root" title="${esc(s.root)}">${esc(short(s.root, 70))}${s.remote ? ` · <span>${esc(short(s.remote.replace(/^https?:\/\//, ''), 50))}</span>` : ''}</div>
      ${GIT.pr ? `<form class="nxc-pr"><input name="title" placeholder="Título del PR (vacío = usar los commits)"><textarea name="body" rows="3" placeholder="Descripción (opcional)"></textarea><label><input type="checkbox" name="draft"> Borrador</label><span class="sp"></span><button type="button" class="b" data-a="prcancel">Cancelar</button><button class="b pri" type="submit">Crear PR</button></form>` : ''}
      ${GIT.out ? `<pre class="nxc-out">${esc(GIT.out)}</pre>` : ''}
      <div class="nxc-gsec"><b>Preparados para el commit</b><small>${staged.length}</small><span class="sp"></span>${staged.length ? '<button class="lk" data-a="unstageall">Quitar todos</button>' : ''}</div>
      ${staged.map(f => row(f, true)).join('') || '<div class="nxc-none">Nada preparado.</div>'}
      <div class="nxc-gsec"><b>Cambios</b><small>${un.length}</small><span class="sp"></span>${un.length ? '<button class="lk" data-a="stageall">Añadir todos</button>' : ''}</div>
      ${un.map(f => row(f, false)).join('') || '<div class="nxc-none">Sin cambios pendientes.</div>'}
      <form class="nxc-commit"><textarea name="msg" rows="2" placeholder="Mensaje del commit"></textarea>
        <div><label title="git add -A antes del commit"><input type="checkbox" name="all" ${staged.length ? '' : 'checked'}> Incluir todos los cambios</label><span class="sp"></span><button class="b pri" type="submit">${I.check}Commit</button></div></form>
      <div class="nxc-gsec"><b>Historial</b></div>
      <div class="nxc-log">${(s.log || []).map(c => `<div><code>${esc(c.hash)}</code><span>${esc(c.subject)}</span><small>${esc(c.author)} · ${esc(c.when)}</small></div>`).join('') || '<div class="nxc-none">Sin commits todavía.</div>'}</div>`;
    const ta = $('.nxc-commit textarea', box); if (ta && GIT.draft) ta.value = GIT.draft;
    for (const k of GIT.open) {
      const [s1, p] = [k.slice(0, 1), k.slice(2)];
      const n = [...box.querySelectorAll('.nxc-file')].find(x => x.dataset.p === p && !!x.dataset.s === (s1 === 'S'));
      if (n) loadGitDiff(n); else GIT.open.delete(k);
    }
  }
  async function loadGitDiff(n) {
    const d = $('.diff', n);
    d.innerHTML = '<div class="nxc-none">Cargando…</div>';
    try { const r = await call('git.diff', chatId(), n.dataset.p, !!n.dataset.s); d.innerHTML = r.binary ? '<div class="nxc-none">Archivo binario.</div>' : diffHtml(r.diff); }
    catch (e) { d.innerHTML = errBox(e); }
  }
  async function gitDo(b, fn, okMsg) {
    if (GIT.busy) return;
    GIT.busy = true;
    const box = pane('git');
    box.classList.add('busy');
    if (b) b.disabled = true;
    try {
      const r = await fn();
      if (r?.out) GIT.out = r.out;
      if (okMsg) toast(typeof okMsg === 'function' ? okMsg(r) : okMsg, 'success', 3500);
      return r;
    } catch (e) { GIT.out = clean(e); errToast(e); }
    finally { GIT.busy = false; box.classList.remove('busy'); await loadGit(); }
  }
  pane('git').addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    const b = e.target.closest('button'), n = e.target.closest('.nxc-file'), id = chatId();
    if (a === 'gdiff' && n) {
      const k = (n.dataset.s ? 'S:' : 'U:') + n.dataset.p;
      if (GIT.open.has(k)) { GIT.open.delete(k); n.classList.remove('open'); $('.diff', n).innerHTML = ''; }
      else { GIT.open.add(k); n.classList.add('open'); loadGitDiff(n); }
      return;
    }
    if (a === 'stage' && n) { e.stopPropagation(); return gitDo(b, () => call('git.stage', id, [n.dataset.p])); }
    if (a === 'unstage' && n) { e.stopPropagation(); return gitDo(b, () => call('git.unstage', id, [n.dataset.p])); }
    if (a === 'discard' && n) { e.stopPropagation(); if (!twoStep(b, '¿Descartar?')) return; return gitDo(b, () => call('git.discard', id, n.dataset.p), 'Cambios descartados: ' + base(n.dataset.p)); }
    if (a === 'stageall') return gitDo(b, () => call('git.stage', id, []));
    if (a === 'unstageall') return gitDo(b, () => call('git.unstage', id, []));
    if (a === 'pull') return gitDo(b, () => call('git.pull', id), 'Pull hecho');
    if (a === 'push') return gitDo(b, () => call('git.push', id), 'Push hecho');
    if (a === 'pr') { GIT.pr = !GIT.pr; loadGit(); return; }
    if (a === 'prcancel') { GIT.pr = false; loadGit(); return; }
    if (a === 'newbranch') {
      const g = $('.nxc-gh', pane('git'));
      if ($('.nb', g)) return;
      const f = el('form', 'nb', `<input placeholder="nombre-de-la-rama" spellcheck="false"><button class="b pri">Crear</button>`);
      g.after(f); $('input', f).focus();
      f.addEventListener('submit', ev => { ev.preventDefault(); const v = $('input', f).value.trim(); if (v) gitDo(null, () => call('git.checkout', id, v, true), 'Rama creada: ' + v); });
      return;
    }
    if (a === 'openurl') { call('app.openExternal', e.target.closest('[data-url]').dataset.url); }
  });
  pane('git').addEventListener('change', e => {
    if (e.target.matches('select[data-a=checkout]')) { const v = e.target.value; if (v !== GIT.st?.branch) gitDo(null, () => call('git.checkout', chatId(), v, false), 'Rama: ' + v); }
  });
  pane('git').addEventListener('input', e => { if (e.target.matches('.nxc-commit textarea')) GIT.draft = e.target.value; });
  pane('git').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, id = chatId();
    if (f.matches('.nxc-commit')) {
      const msg = f.msg.value.trim();
      if (!msg) { toast('Escribe un mensaje para el commit.', 'info'); f.msg.focus(); return; }
      const r = await gitDo($('button[type=submit]', f), () => call('git.commit', id, msg, f.all.checked), 'Commit creado');
      if (r) GIT.draft = '';
      return;
    }
    if (f.matches('.nxc-pr')) {
      const r = await gitDo($('button[type=submit]', f), () => call('git.pr', id, { title: f.title.value.trim() || undefined, body: f.body.value, draft: f.draft.checked }));
      if (r?.url) { GIT.pr = false; GIT.out = 'Pull request: ' + r.url; toast('Pull request creado', 'success', 4000); await loadGit(); const o = $('.nxc-out', pane('git')); if (o) o.innerHTML = `Pull request creado: <a data-a="openurl" data-url="${esc(r.url)}">${esc(r.url)}</a>`; }
    }
  });

  /* ----- Terminal ----- */
  const TERMS = new Map();   // clave del chat → terminal
  const byId = new Map();    // id de la terminal → terminal
  const termKey = () => chatId() || '_';
  const MAXOUT = 400000;
  function termUi() {
    const box = pane('term');
    if (!$('.nxc-term', box)) {
      box.innerHTML = `<div class="nxc-term"><div class="bar"><span class="cwd"></span><span class="sp"></span><button class="b" data-a="tstop" title="Detener el comando (reinicia la terminal en la misma carpeta)">${I.stop}Detener</button><button class="b" data-a="tclear" title="Limpiar (Ctrl+L)">Limpiar</button></div>
        <pre class="out" tabindex="0"></pre><form class="in"><span class="ps">›</span><input spellcheck="false" autocomplete="off" placeholder="Escribe un comando y pulsa Enter"><i class="spin"></i></form></div>`;
      const inp = $('.in input', box);
      $('.in', box).addEventListener('submit', ev => { ev.preventDefault(); const v = inp.value; if (!v.trim()) return; inp.value = ''; runTerm(v); });
      inp.addEventListener('keydown', ev => {
        const t = TERMS.get(termKey()); if (!t) return;
        if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
          if (!t.hist.length) return;
          ev.preventDefault();
          t.hi = ev.key === 'ArrowUp' ? Math.max(0, (t.hi < 0 ? t.hist.length : t.hi) - 1) : t.hi < 0 ? -1 : t.hi + 1;
          if (t.hi >= t.hist.length) t.hi = -1;
          inp.value = t.hi < 0 ? '' : t.hist[t.hi];
        } else if (ev.key === 'l' && ev.ctrlKey) { ev.preventDefault(); clearTerm(); }
        else if (ev.key === 'c' && ev.ctrlKey && inp.selectionStart === inp.selectionEnd && t.busy) { ev.preventDefault(); stopTerm(); }
      });
      box.addEventListener('click', ev => {
        const a = ev.target.closest('[data-a]')?.dataset.a;
        if (a === 'tstop') stopTerm(); else if (a === 'tclear') clearTerm();
        else if (!window.getSelection()?.toString() && ev.target.closest('.out')) inp.focus();
      });
    }
    return box;
  }
  async function ensureTerm() {
    const k = termKey();
    let t = TERMS.get(k);
    if (t && !t.dead) return t;
    if (t?.creating) return t.creating;
    const old = t;
    t = { key: k, id: null, cwd: '', shell: '', segs: old?.segs || [], size: old?.size || 0, busy: false, hist: old?.hist || [], hi: -1, dead: false };
    TERMS.set(k, t);
    t.creating = (async () => {
      try {
        const cwd = old?.cwd || (INFO.key === chatId() ? INFO.data?.workspace : null) || (await refreshInfo(true))?.workspace || null;
        const r = await call('term.create', chatId(), cwd);
        t.id = r.id; t.cwd = r.cwd; t.shell = r.shell; byId.set(r.id, t);
        if (!t.segs.length) pushOut(t, `${r.shell} · ${r.cwd}\n`, 'sys');
      } catch (e) { t.dead = true; pushOut(t, 'No se pudo abrir la terminal: ' + clean(e) + '\n', 'err'); }
      t.creating = null;
      return t;
    })();
    return t.creating;
  }
  function pushOut(t, text, cls) {
    if (!text) return;
    const last = t.segs[t.segs.length - 1];
    if (last && last.c === (cls || '')) last.t += text; else t.segs.push({ t: text, c: cls || '' });
    t.size += text.length;
    while (t.size > MAXOUT && t.segs.length > 1) t.size -= t.segs.shift().t.length;
    if (TERMS.get(termKey()) === t && PANEL.tab === 'term' && panel.parentElement) {
      const out = $('.nxc-term .out', pane('term'));
      if (out) {
        const stick = out.scrollHeight - out.scrollTop - out.clientHeight < 40;
        const lastEl = out.lastElementChild;
        if (lastEl && lastEl.dataset.c === (cls || '')) lastEl.append(text); else { const s = el('span', cls || ''); s.dataset.c = cls || ''; s.textContent = text; out.appendChild(s); }
        while (out.childNodes.length > 1 && t.size < out.textContent.length - 1000) out.firstChild.remove();
        if (stick) out.scrollTop = out.scrollHeight;
      }
    }
  }
  function paintTerm(t) {
    const box = termUi(), out = $('.out', box);
    out.innerHTML = '';
    for (const s of t?.segs || []) { const n = el('span', s.c); n.dataset.c = s.c; n.textContent = s.t; out.appendChild(n); }
    out.scrollTop = out.scrollHeight;
    termState(t);
  }
  function termState(t) {
    const box = pane('term');
    const c = $('.cwd', box); if (c && t) { c.textContent = short(t.cwd || '', 60); c.title = t.cwd || ''; }
    $('.nxc-term', box)?.classList.toggle('busy', !!t?.busy);
    const ps = $('.ps', box); if (ps) ps.textContent = (t?.shell === 'PowerShell' ? 'PS' : '$') + ' ›';
    tabBadge('term', t?.busy ? '•' : '');
  }
  async function showTerm() {
    termUi();
    const t = await ensureTerm();
    paintTerm(t);
    setTimeout(() => $('.in input', pane('term'))?.focus(), 30);
  }
  async function runTerm(cmd) {
    const t = await ensureTerm();
    if (!t.id) return;
    t.hist = t.hist.filter(x => x !== cmd); t.hist.push(cmd); if (t.hist.length > 100) t.hist.shift(); t.hi = -1;
    const tail = t.segs[t.segs.length - 1]?.t || '';
    pushOut(t, `${tail && !tail.endsWith('\n') ? '\n' : ''}${tail ? '\n' : ''}${t.shell === 'PowerShell' ? 'PS ' + t.cwd + '>' : '$'} ${cmd}\n`, 'cmd');
    t.busy = true; termState(t);
    try { await call('term.run', t.id, cmd); } catch (e) { t.busy = false; termState(t); pushOut(t, clean(e) + '\n', 'err'); if (/ya no existe/.test(clean(e))) t.dead = true; }
  }
  async function stopTerm() {
    const t = TERMS.get(termKey()); if (!t?.id) return;
    const old = t.id;
    try { const r = await call('term.kill', old); if (r?.cwd) t.cwd = r.cwd; } catch { }
    byId.delete(old); t.dead = true; t.busy = false;
    pushOut(t, '\n^C · comando detenido; terminal reiniciada\n', 'sys');
    await ensureTerm(); termState(TERMS.get(termKey()));
  }
  function clearTerm() { const t = TERMS.get(termKey()); if (!t) return; t.segs = []; t.size = 0; paintTerm(t); }
  on('term-data', ({ id, data, err }) => { const t = byId.get(id); if (t) pushOut(t, stripAnsi(data), err ? 'err' : ''); });
  on('term-done', ({ id, code, cwd }) => {
    const t = byId.get(id); if (!t) return;
    t.busy = false; if (cwd) t.cwd = cwd;
    if (code != null && code !== 0) pushOut(t, `[código de salida ${code}]\n`, 'err');
    if (TERMS.get(termKey()) === t) termState(t);
  });
  on('term-exit', ({ id, code }) => {
    const t = byId.get(id); if (!t) return;
    byId.delete(id); t.dead = true; t.busy = false;
    pushOut(t, `\n[la terminal se cerró${code != null ? ' (código ' + code + ')' : ''}; escribe otro comando para abrir una nueva]\n`, 'sys');
    if (TERMS.get(termKey()) === t) termState(t);
  });

  /* ----- Tareas en segundo plano ----- */
  const TK = { open: new Set() };
  async function loadTasks() {
    const box = pane('tasks');
    let list;
    try { list = await call('tasks.list'); } catch (e) { box.innerHTML = errBox(e); return; }
    const cur = chatId();
    list = (list || []).sort((a, b) => (b.running - a.running) || ((b.chatId === cur) - (a.chatId === cur)) || ((b.startedAt || 0) - (a.startedAt || 0)));
    const run = list.filter(x => x.running).length;
    tabBadge('tasks', run || '');
    if (!list.length) { box.innerHTML = empty('No hay procesos en segundo plano.', 'Cuando Nexo arranque un servidor, un watcher o un comando largo en segundo plano, aparecerá aquí con su salida y podrás detenerlo.'); return; }
    box.innerHTML = `<div class="nxc-sum"><b>${list.length} proceso${list.length === 1 ? '' : 's'}</b><span>${run} en marcha</span></div>` + list.map(p => `
      <div class="nxc-task ${p.running ? 'run' : ''} ${TK.open.has(p.pid) ? 'open' : ''}" data-pid="${p.pid}">
        <div class="row"><i class="dot"></i><span class="nm"><code>${esc(p.command)}</code><small>PID ${p.pid} · ${p.running ? 'en marcha' : 'terminado' + (p.code != null ? ' (código ' + p.code + ')' : '')}${p.startedAt ? ' · ' + ago(p.startedAt) : ''}${p.chatId ? (p.chatId === cur ? ' · este chat' : ' · otro chat') : ''}</small></span>
        <span class="acts"><button class="b" data-a="log">${TK.open.has(p.pid) ? 'Ocultar' : 'Salida'}</button>${p.running ? `<button class="b rv" data-a="kill">${I.stop}Detener</button>` : ''}</span></div>
        <pre class="nxc-out log" ${TK.open.has(p.pid) ? '' : 'hidden'}></pre></div>`).join('');
    for (const pid of TK.open) { const n = $(`.nxc-task[data-pid="${pid}"]`, box); if (n) loadLog(n); else TK.open.delete(pid); }
  }
  async function loadLog(n) {
    const pre = $('.log', n);
    try { const t = await call('tasks.log', Number(n.dataset.pid)); const stick = pre.scrollHeight - pre.scrollTop - pre.clientHeight < 30 || !pre.textContent; pre.textContent = stripAnsi(t || '(sin salida todavía)'); if (stick) pre.scrollTop = pre.scrollHeight; }
    catch (e) { pre.textContent = clean(e); }
  }
  pane('tasks').addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a, n = e.target.closest('.nxc-task'); if (!a || !n) return;
    const pid = Number(n.dataset.pid);
    if (a === 'log') { TK.open.has(pid) ? TK.open.delete(pid) : TK.open.add(pid); loadTasks(); }
    if (a === 'kill') { if (!twoStep(e.target.closest('button'), '¿Detener?')) return; try { await call('tasks.kill', pid); toast('Proceso ' + pid + ' detenido', 'success', 2500); } catch (err) { errToast(err); } setTimeout(loadTasks, 700); }
  });

  /* ----- Uso (tokens y coste reales) ----- */
  async function loadUsage() {
    const box = pane('usage'), id = chatId();
    if (!id) { box.innerHTML = empty('Abre un chat para ver su uso.', 'Tokens de entrada, caché, salida, peticiones y coste reales que devuelve el proveedor.'); return; }
    let u;
    try { u = await call('code.usage', id); } catch (e) { box.innerHTML = errBox(e); return; }
    if (id !== chatId()) return;
    if (!u || !u.requests && !u.input && !u.output) { box.innerHTML = empty('Este chat aún no ha gastado tokens.', 'Los comandos locales (como /help o /status) no llaman al modelo y no cuentan.'); return; }
    const inTot = (u.input || 0) + (u.cacheRead || 0) + (u.cacheWrite || 0);
    const hit = inTot ? Math.round((u.cacheRead || 0) / inTot * 100) : 0;
    const pct = u.ctx && u.last ? Math.min(100, Math.round(u.last / u.ctx * 100)) : null;
    const card = (l, v, sub, cls) => `<div class="c ${cls || ''}"><small>${l}</small><b>${v}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
    const models = Object.entries(u.byModel || {});
    box.innerHTML = `
      <div class="nxc-cards">
        ${card('Entrada', kfmt(u.input), fmt(u.input) + ' tokens')}
        ${card('Caché leída', kfmt(u.cacheRead), inTot ? hit + ' % de la entrada' : '', 'cache')}
        ${card('Caché escrita', kfmt(u.cacheWrite), fmt(u.cacheWrite) + ' tokens', 'cache')}
        ${card('Salida', kfmt(u.output), u.reasoning ? 'incluye ' + kfmt(u.reasoning) + ' de razonamiento' : fmt(u.output) + ' tokens')}
        ${card('Peticiones', fmt(u.requests), 'llamadas al modelo')}
        ${card('Coste', u.hasCost ? money(u.cost) : '—', u.hasCost ? 'según el proveedor' : 'sin coste informado (local o gratis)', 'cost')}
      </div>
      ${pct != null ? `<div class="nxc-ctx"><div><b>Contexto de la última petición</b><span>${fmt(u.last)} / ${fmt(u.ctx)} tokens · ${pct} %</span></div><i><u style="width:${pct}%;--c:${pct > 85 ? 'var(--red,#e05d4f)' : pct > 65 ? 'var(--amber,#e0a043)' : 'var(--green,#4ead6b)'}"></u></i></div>` : ''}
      ${u.estimated ? '<div class="nxc-note">Algunos valores son <b>estimados</b>: el proveedor no devolvió el uso real en todas las respuestas.</div>' : ''}
      ${models.length ? `<table class="nxc-tab"><thead><tr><th>Modelo</th><th>Entrada</th><th>Salida</th><th>Coste</th></tr></thead><tbody>${models.map(([k, v]) => `<tr><td title="${esc(k)}">${esc(k)}</td><td>${kfmt(v.input)}</td><td>${kfmt(v.output)}</td><td>${v.cost ? money(v.cost) : '—'}</td></tr>`).join('')}</tbody></table>` : ''}
      <div class="nxc-note dim">Total del chat, sumando subagentes y compactaciones. Escribe <code>/cost</code> o <code>/context</code> en el chat para verlo como mensaje.</div>`;
  }

  /* ---------- sincronización ---------- */
  let lastChat, lastIn, tick = 0;
  function loop() {
    safe(() => {
      tick++;
      const id = chatId(), vis = inChat();
      mountComposer();
      if (vis !== lastIn) { lastIn = vis; applyPanel(); }
      if (id !== lastChat) {
        lastChat = id;
        INFO.key = undefined; CH.open.clear(); GIT.open.clear(); GIT.out = ''; GIT.pr = false; GIT.draft = '';
        closeAc(); closeMenu();
        renderChip();
        refreshInfo(true);
        countChanges();
        if (PANEL.open) refreshTab(true);
      }
      if (tick % 4 === 0) renderChip();
      if (PANEL.open && panel.parentElement) {
        if (PANEL.tab === 'tasks' && tick % 5 === 0) loadTasks();
        if (PANEL.tab === 'git' && tick % 25 === 0 && !GIT.busy && !panel.contains(document.activeElement)) loadGit();
      }
      if (tick % 15 === 0 && chip.isConnected && !document.hidden) refreshInfo();
    });
  }
  on('run-end', ({ chatId: c }) => {
    if (c !== chatId()) return;
    CMDS.at = 0;
    setTimeout(() => { refreshInfo(true); countChanges(); if (PANEL.open && PANEL.tab !== 'term') refreshTab(true); }, 300);
  });
  on('chat-meta', p => { if (p?.chatId === chatId() && (p.permissionMode || p.workspace)) refreshInfo(true); });
  on('code-notify', () => { if (PANEL.open && PANEL.tab === 'tasks') loadTasks(); });

  function start() {
    applyPanel();
    renderChip();
    setInterval(loop, 600);
    loop();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

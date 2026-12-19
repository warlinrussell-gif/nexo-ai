/* Shadow Nexo · barra lateral compacta (acciones en filas + árbol de chats agrupado, como la app de escritorio de Claude).
 * Conserva el contenedor, colores y fondos de la piel de Nexo. No sustituye los botones originales: los oculta y les
 * delega los clics, así React y nexo-shell siguen funcionando igual. No borra chats sin confirmación.
 */
(() => {
  if (window.__nexoSideLoaded) return;
  window.__nexoSideLoaded = true;

  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = () => window.__nexoStore?.getState?.();
  const call = (...a) => window.nexo.call(...a);
  const safe = fn => { try { return fn(); } catch (e) { console.warn('[nexo-side]', e); } };
  const clean = e => String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  const toast = (t, type = 'info', ms) => safe(() => store()?.toast?.(t, type, ms));
  const LS = { get: (k, d) => { try { const v = localStorage.getItem('nxs-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('nxs-' + k, JSON.stringify(v)); } catch { } } };
  const base = p => String(p || '').split(/[\\/]/).filter(Boolean).pop() || String(p || '');

  const svg = p => `<svg viewBox="0 0 24 24">${p}</svg>`;
  const I = {
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    search: svg('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>'),
    grid: svg('<rect x="3.5" y="3.5" width="7" height="8" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="5" rx="1.5"/><rect x="13.5" y="11.5" width="7" height="9" rx="1.5"/><rect x="3.5" y="14.5" width="7" height="6" rx="1.5"/>'),
    bot: svg('<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4M9 13v2M15 13v2"/>'),
    cube: svg('<path d="M12 3 4 7.5v9L12 21l8-4.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>'),
    agents: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.2a4.5 4.5 0 0 1 5 4.3"/>'),
    book: svg('<path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20a2 2 0 0 0 2 1h13v-3"/>'),
    dots: svg('<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>'),
    chev: svg('<path d="m9 6 6 6-6 6"/>'),
    down: svg('<path d="m6 9 6 6 6-6"/>'),
    gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    pin: svg('<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>'),
    pen: svg('<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    folder: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    trash: svg('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>'),
    group: svg('<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2.5 19a5.5 5.5 0 0 1 11 0M10.5 19a5.5 5.5 0 0 1 11 0"/>'),
  };

  // Acciones de arriba: [id, etiqueta, icono, cómo se activa]
  const TOP = [
    ['new', 'Nuevo chat', I.plus, () => { $('.side-new')?.click(); setTimeout(goChat, 30); }],
    ['search', 'Buscar', I.search, () => openFind()],
    ['dash', 'Dashboard', I.grid, () => { if (document.body.classList.contains('nx-dash-on') && !document.body.matches('.nx-bpage-on,.nx-cpage-on')) return; closePages(); $('.side-nav .nx-side-dash:not(.nx-side-chats):not(.nx-side-bots)')?.click(); }],
    ['bots', 'Bots', I.bot, () => $('.nx-side-bots')?.click()],
    ['Modelos', 'Modelos', I.cube, () => navItem('Modelos')?.click()],
    ['Agentes', 'Agentes', I.agents, () => navItem('Agentes')?.click()],
    ['Skills', 'Skills', I.book, () => navItem('Skills')?.click()],
  ];
  const TOP_LABELS = new Set(['Modelos', 'Agentes', 'Skills']);
  const NOT_MORE = new Set([...TOP_LABELS, 'Buscar', 'Chats']);   // ya están arriba (Buscar une «Buscar» y «Buscar chats»)
  const label = b => $('.side-label', b)?.textContent.trim() || b.textContent.trim();
  const navItems = () => [...document.querySelectorAll('.side-nav > .side-item')].filter(b => !b.classList.contains('nx-side-dash'));
  const navItem = name => navItems().find(b => label(b) === name);
  const moreItems = () => navItems().filter(b => !NOT_MORE.has(label(b)));
  function goChat() { closePages(); const st = store(); if (st?.view !== 'chat') st?.setView?.('chat'); $('.nx-top [data-t=chat]')?.click(); }
  // nexo-shell cierra sus páginas (Dashboard, Bots, Buscar chats) cuando se pulsa un elemento de la barra original
  // (.chat-item, .side-item…). Nuestras filas no lo son, así que le enviamos ese mismo clic con un elemento oculto.
  function closePages() {
    if (!document.body.matches('.nx-dash-on,.nx-bpage-on,.nx-cpage-on')) return;
    const f = el('span', 'chat-item'); f.hidden = true; root.appendChild(f); f.click(); f.remove();
  }

  const S = {
    more: !!LS.get('more', false),
    closed: new Set(LS.get('closed', [])),      // secciones plegadas
    open: new Set(LS.get('open', [])),          // chats padre desplegados
    unread: new Set(LS.get('unread', [])),
    bots: [], botsAt: 0, sig: '', menu: null, renaming: null,
    q: null,                                    // texto del buscador (null = cerrado)
  };
  const saveSets = () => { LS.set('closed', [...S.closed]); LS.set('open', [...S.open]); LS.set('unread', [...S.unread].slice(-200)); };

  const root = el('div', 'nxs');
  root.innerHTML = `<div class="nxs-acts"></div><div class="nxs-find" hidden>${I.search}<input type="text" placeholder="Buscar chats…" spellcheck="false"><button class="x" title="Cerrar (Esc)"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div class="nxs-list"></div>`;
  const acts = $('.nxs-acts', root), list = $('.nxs-list', root), find = $('.nxs-find', root), findIn = $('input', find);

  /* ---------- buscador (filtra la lista; desde ahí se salta a la búsqueda dentro de los mensajes) ---------- */
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function openFind() {
    if (S.q == null) S.q = '';
    find.hidden = false; findIn.focus(); findIn.select();
    render(true); renderActs();
  }
  function closeFind() {
    S.q = null; findIn.value = ''; find.hidden = true;
    render(true); renderActs();
  }
  findIn.addEventListener('input', () => { S.q = findIn.value; render(true); });
  findIn.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); closeFind(); }
    else if (e.key === 'Enter') { e.preventDefault(); const r = list.querySelector('.nxs-row[data-id]'); if (r) { openChat(r.dataset.id); closeFind(); } }
    else if (e.key === 'ArrowDown') { e.preventDefault(); list.querySelector('.nxs-row[data-id]')?.focus(); }
  });
  $('.x', find).addEventListener('click', closeFind);
  function deepSearch(q) {
    const b = navItem('Buscar');
    if (!b) { $('.nx-side-chats')?.click(); return; }
    b.click();
    if (!q) return;
    let n = 0;
    const fill = () => {
      const inp = $('main.main input[type=search], main.main input[placeholder*="Busca" i], main.main input[placeholder*="Search" i]');
      if (!inp) { if (n++ < 15) setTimeout(fill, 80); return; }
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inp, q);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      inp.focus();
    };
    setTimeout(fill, 60);
  }
  const gear = el('button', 'nxs-gear', I.gear);
  gear.title = 'Ajustes';
  gear.addEventListener('click', e => { e.stopPropagation(); closePages(); const st = store(); st?.setView?.('settings'); });

  /* ---------- acciones ---------- */
  function renderActs() {
    const st = store();
    const isDash = !!$('main.main .nx-dash:not(.nx-cpage):not(.nx-bpage)'), isChats = !!$('main.main .nx-cpage'), isBots = !!$('main.main .nx-bpage');
    const activeOf = id => id === 'dash' ? isDash : id === 'search' ? (S.q != null || isChats) : id === 'bots' ? isBots : TOP_LABELS.has(id) ? (!isDash && !isChats && !isBots && navItem(id)?.classList.contains('active')) : false;
    const more = moreItems();
    const moreActive = !isDash && !isChats && !isBots && more.some(b => b.classList.contains('active') && label(b) !== 'Chats');
    const h = TOP.map(([id, l, ic]) => `<button class="nxs-a ${activeOf(id) ? 'on' : ''}" data-act="${esc(id)}" title="${esc(l)}">${ic}<span>${esc(l)}</span></button>`).join('') +
      `<button class="nxs-a ${moreActive && !S.more ? 'on' : ''}" data-act="more" title="Más">${I.dots}<span>Más</span><i class="chv ${S.more ? 'up' : ''}">${I.down}</i></button>` +
      (S.more ? `<div class="nxs-more">${more.map((b, i) => `<button class="nxs-a sub ${!isDash && !isChats && !isBots && b.classList.contains('active') && label(b) !== 'Chats' ? 'on' : ''}" data-more="${i}" title="${esc(label(b))}">${b.querySelector('svg')?.outerHTML || I.dots}<span>${esc(label(b))}</span></button>`).join('')}</div>` : '');
    if (acts.dataset.h !== h) { acts.dataset.h = h; acts.innerHTML = h; }
    void st;
  }
  acts.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.act === 'more') { S.more = !S.more; LS.set('more', S.more); renderActs(); return; }
    if (b.dataset.more != null) { moreItems()[Number(b.dataset.more)]?.click(); setTimeout(renderActs, 60); return; }
    const t = TOP.find(x => x[0] === b.dataset.act); if (t) { t[3](); setTimeout(renderActs, 60); }
  });

  /* ---------- datos ---------- */
  async function loadBots(force) {
    if (!force && Date.now() - S.botsAt < 15000) return;
    S.botsAt = Date.now();
    try { S.bots = (await call('bots.list')) || []; } catch { }
    render();
  }
  // Raíz de un chat siguiendo la cadena de padres (continuaciones «(cont. N)», «(nueva)»…)
  function buildTree(chats) {
    const byId = new Map(chats.map(c => [c.id, c]));
    // Respaldo para continuaciones antiguas sin padre guardado: el chat original con el mismo título base
    const SUF = /\s*\((?:cont\.(?:\s*\d+)?|nueva)\)\s*$/i;
    const baseT = t => String(t || '').replace(SUF, '').replace(/[….\s]+$/, '').trim().toLowerCase();
    const byBase = new Map();
    for (const c of [...chats].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))) {
      const k = baseT(c.title), cur = byBase.get(k);
      if (!cur || (!SUF.test(c.title || '') && SUF.test(cur.title || ''))) byBase.set(k, c);
    }
    const par = c => {
      if (c.parent && byId.has(c.parent) && c.parent !== c.id) return c.parent;
      if (SUF.test(c.title || '')) { const r = byBase.get(baseT(c.title)); if (r && r.id !== c.id) return r.id; }
      return null;
    };
    const rootOf = c => { let r = c, n = 0, p; while ((p = par(r)) && n++ < 80) r = byId.get(p); return n >= 80 ? c : r; };
    const kids = new Map();
    const roots = [];
    for (const c of chats) {
      const r = rootOf(c);
      if (r === c) roots.push(c);
      else { if (!kids.has(r.id)) kids.set(r.id, []); kids.get(r.id).push(c); }
    }
    const act = c => Math.max(c.updatedAt || 0, ...(kids.get(c.id) || []).map(k => k.updatedAt || 0));
    roots.sort((a, b) => (b.pinned - a.pinned) || act(b) - act(a));
    for (const k of kids.values()) k.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return { roots, kids, act };
  }

  /* ---------- árbol de chats ---------- */
  function rowHtml(c, lv, hasKids, isOpen, st, after = '') {
    const run = st.running?.has?.(c.id), cur = c.id === st.currentChatId, un = !run && !cur && S.unread.has(c.id);
    const dot = run ? '<i class="dot run" title="Trabajando"></i>' : un ? '<i class="dot new" title="Respuesta nueva sin leer"></i>' : '';
    const t = c.title || 'Chat sin título';
    const sm = lv > 0 && /\((cont\.(?:\s*\d+)?|nueva)\)\s*$/i.exec(t);
    const shown = sm ? `<b>${esc(sm[1])}</b> <small>${esc(new Date(c.updatedAt || c.createdAt || Date.now()).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }))}</small>` : esc(t);
    return `<div class="nxs-row ${cur ? 'on' : ''} ${c.pinned ? 'pinned' : ''}" data-id="${esc(c.id)}" tabindex="-1" style="--lv:${lv}" title="${esc(t)}">
      ${hasKids ? `<button class="tw ${isOpen ? 'open' : ''}" data-tw="${esc(c.id)}" title="${isOpen ? 'Plegar' : 'Desplegar'}">${I.chev}</button>` : '<span class="tw"></span>'}
      <span class="t">${shown}</span>${after}
      ${dot}<button class="mn" data-mn="${esc(c.id)}" title="Opciones">${I.dots}</button></div>`;
  }
  function section(key, title, body, count) {
    const closed = S.closed.has(key);
    return `<div class="nxs-sec ${closed ? 'closed' : ''}" data-sec="${esc(key)}"><button class="nxs-h" data-sech="${esc(key)}" title="${esc(title)}"><span>${esc(title)}</span>${count != null ? `<small>${count}</small>` : ''}<i>${I.down}</i></button>${closed ? '' : `<div class="nxs-b">${body}</div>`}</div>`;
  }
  function render(force) {
    const st = store(); if (!st) return;
    const chats = st.chats || [];
    const running = [...(st.running || [])];
    const sig = JSON.stringify([chats.map(c => [c.id, c.title, c.updatedAt, c.pinned, c.ws, c.parent, c.botId, c.botIds?.length]), running, st.currentChatId, [...S.closed], [...S.open], [...S.unread], S.bots.map(b => [b.id, b.name, b.picture?.emoji, b.status, b.picture?.color, b.hidden]), S.renaming, S.q]);
    if (!force && sig === S.sig) return;
    S.sig = sig;
    const keepScroll = list.scrollTop;
    const q = norm(S.q || '').trim();
    if (q) {
      const words = q.split(/\s+/);
      const hit = c => { const t = norm(c.title) + ' ' + norm(c.preview) + ' ' + norm(base(c.ws)); return words.every(w => t.includes(w)); };
      const found = chats.filter(hit).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const shownQ = esc(S.q.trim());
      list.innerHTML = `<div class="nxs-sec"><div class="nxs-h nolink"><span>${found.length ? `${found.length} chat${found.length === 1 ? '' : 's'}` : 'Ningún chat con ese título'}</span></div><div class="nxs-b">` +
        found.slice(0, 120).map(c => rowHtml(c, 0, false, false, st, c.ws ? `<small class="ws">${esc(base(c.ws))}</small>` : '')).join('') +
        `</div></div><button class="nxs-a deep" data-deep="1">${I.search}<span>Buscar «${shownQ}» dentro de los mensajes</span></button>`;
      list.scrollTop = 0;
      return;
    }
    const botChats = chats.filter(c => c.botId || c.botIds?.length);
    const normal = chats.filter(c => !c.botId && !c.botIds?.length);
    const { roots, kids } = buildTree(normal);
    // Desplegar automáticamente el padre del chat abierto
    for (const [rid, ks] of kids) { if (ks.some(k => k.id === st.currentChatId) && !S.open.has(rid)) { S.open.add(rid); saveSets(); } }
    const tree = (rs) => rs.map(r => {
      const ks = kids.get(r.id) || [], op = S.open.has(r.id);
      return rowHtml(r, 0, ks.length, op, st) + (op ? ks.map(k => rowHtml(k, 1, false, false, st)).join('') : '');
    }).join('');
    let h = '';
    const pinned = roots.filter(r => r.pinned);
    if (pinned.length) h += section('pinned', 'Fijados', tree(pinned), pinned.length);
    // Bots: su chat propio + chats de grupo
    if (S.bots.length || botChats.length) {
      const botRows = S.bots.filter(b => !b.hidden).map(b => {
        const ch = botChats.find(c => c.botId === b.id);
        const run = (ch && st.running?.has?.(ch.id)) || b.status === 'working';
        const cur = ch && ch.id === st.currentChatId, un = ch && !run && !cur && S.unread.has(ch.id);
        const em = b.picture?.emoji || b.avatar, col = b.picture?.color || 'var(--accent)';
        const av = `<span class="av" style="--c:${esc(col)}">${esc(em || (b.name || '?').slice(0, 1).toUpperCase())}</span>`;
        const wait = b.status === 'waiting';
        return `<div class="nxs-row bot ${cur ? 'on' : ''}" data-bot="${esc(b.id)}" ${ch ? `data-id="${esc(ch.id)}"` : ''} style="--lv:0" title="${esc(b.name + (b.label ? ' · ' + b.label : ''))}"><span class="tw"></span>${av}<span class="t">${esc(b.name)}</span>${run ? '<i class="dot run" title="Trabajando"></i>' : wait ? '<i class="dot new" title="Esperando tu respuesta"></i>' : un ? '<i class="dot new" title="Respuesta nueva sin leer"></i>' : ''}</div>`;
      }).join('');
      const groups = botChats.filter(c => c.botIds?.length).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const groupRows = groups.map(c => rowHtml(c, 0, false, false, st).replace('<span class="tw"></span>', `<span class="tw"></span><span class="av g">${I.group}</span>`)).join('');
      h += section('bots', 'Bots', botRows + groupRows, null);
    }
    // Grupos por carpeta del proyecto
    const groups = new Map();
    for (const r of roots.filter(x => !x.pinned)) {
      const k = r.ws || '';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    const order = [...groups.entries()].sort((a, b) => Math.max(...b[1].map(x => x.updatedAt || 0)) - Math.max(...a[1].map(x => x.updatedAt || 0)));
    for (const [k, rs] of order) h += section('ws:' + k, k ? base(k) : 'Chats', tree(rs), null).replace(`title="${esc(k ? base(k) : 'Chats')}"`, `title="${esc(k || 'Chats sin carpeta de proyecto (carpeta predeterminada)')}"`);
    if (!chats.length) h += '<div class="nxs-empty">Aún no hay chats. Empieza uno con «Nuevo chat».</div>';
    list.innerHTML = h;
    list.scrollTop = keepScroll;
    if (S.renaming) startRename(S.renaming, true);
  }

  /* ---------- clics en la lista ---------- */
  async function openChat(id) {
    const st = store(); if (!st) return;
    S.unread.delete(id); saveSets();
    await st.openChat?.(id);
    goChat();
  }
  list.addEventListener('click', async e => {
    if (e.target.closest('[data-deep]')) { const q = (S.q || '').trim(); closeFind(); deepSearch(q); return; }
    const sh = e.target.closest('[data-sech]');
    if (sh) { const k = sh.dataset.sech; S.closed.has(k) ? S.closed.delete(k) : S.closed.add(k); saveSets(); render(true); return; }
    const tw = e.target.closest('[data-tw]');
    if (tw) { e.stopPropagation(); const k = tw.dataset.tw; S.open.has(k) ? S.open.delete(k) : S.open.add(k); saveSets(); render(true); return; }
    const mn = e.target.closest('[data-mn]');
    if (mn) { e.stopPropagation(); openMenu(mn.dataset.mn, mn); return; }
    const row = e.target.closest('.nxs-row'); if (!row || row.classList.contains('editing')) return;
    if (row.dataset.bot) {
      const b = $(`.nx-sb[data-sb="${row.dataset.bot}"]`);
      if (b) { b.click(); setTimeout(() => { S.unread.delete(row.dataset.id); saveSets(); render(true); }, 400); }
      else { try { const id = await call('bots.chat', row.dataset.bot); await store()?.refreshChats?.(); await openChat(id); } catch (err) { toast(clean(err), 'error'); } }
      return;
    }
    if (row.dataset.id) { openChat(row.dataset.id); if (S.q != null && S.q.trim()) closeFind(); }
  });
  // Teclado dentro de la lista (filas enfocables en el buscador)
  list.addEventListener('keydown', e => {
    const row = e.target.closest?.('.nxs-row[data-id]'); if (!row) return;
    if (e.key === 'Enter') { e.preventDefault(); row.click(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const rows = [...list.querySelectorAll('.nxs-row[data-id]')], i = rows.indexOf(row);
      const nx = rows[i + (e.key === 'ArrowDown' ? 1 : -1)];
      if (nx) nx.focus(); else if (e.key === 'ArrowUp') findIn.focus();
    } else if (e.key === 'Escape' && S.q != null) { e.preventDefault(); closeFind(); }
  });
  list.addEventListener('auxclick', e => { if (e.button === 1) e.preventDefault(); });
  list.addEventListener('contextmenu', e => { const row = e.target.closest('.nxs-row[data-id]:not(.bot)'); if (row) { e.preventDefault(); openMenu(row.dataset.id, row, e); } });

  /* ---------- menú «···» del chat ---------- */
  const menu = el('div', 'nxs-menu');
  function closeMenu() { S.menu = null; menu.remove(); }
  function openMenu(id, anchor, ev) {
    const st = store(), c = (st.chats || []).find(x => x.id === id); if (!c) return;
    S.menu = id;
    menu.innerHTML = `
      <button data-m="ren">${I.pen}<span>Renombrar</span></button>
      <button data-m="pin">${I.pin}<span>${c.pinned ? 'Quitar de fijados' : 'Fijar arriba'}</span></button>
      <button data-m="move">${I.folder}<span>Mover a otra carpeta…</span></button>
      <div class="sep"></div>
      <button data-m="del" class="danger">${I.trash}<span>Eliminar…</span></button>`;
    document.body.appendChild(menu);
    const r = anchor.getBoundingClientRect();
    const x = ev ? ev.clientX : r.right - 4, y = ev ? ev.clientY : r.bottom + 2;
    menu.style.left = Math.min(x, window.innerWidth - 230) + 'px';
    menu.style.top = Math.min(y, window.innerHeight - 190) + 'px';
  }
  menu.addEventListener('click', async e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const id = S.menu, st = store(), c = (st.chats || []).find(x => x.id === id);
    closeMenu();
    if (!c) return;
    try {
      if (b.dataset.m === 'ren') startRename(id);
      else if (b.dataset.m === 'pin') { await st.updateChat(id, { pinned: !c.pinned }); await st.refreshChats?.(); }
      else if (b.dataset.m === 'move') {
        const p = await call('code.setWorkspace', id, null);
        if (p) { await st.refreshChats?.(); toast('Chat movido a ' + base(p), 'success', 2500); }
      }
      else if (b.dataset.m === 'del') {
        const kids = (st.chats || []).filter(x => x.parent === id).length;
        if (confirm(`¿Eliminar el chat «${c.title || 'sin título'}»? Se borra del disco y no se puede deshacer.${kids ? `\n\nSus ${kids} continuaciones NO se borran: quedarán sueltas en la lista.` : ''}`)) {
          await st.deleteChat(id); await st.refreshChats?.();
        }
      }
    } catch (err) { toast(clean(err), 'error', 6000); }
  });
  document.addEventListener('mousedown', e => { if (S.menu && !menu.contains(e.target)) closeMenu(); }, true);
  window.addEventListener('keydown', e => { if (S.menu && e.key === 'Escape') { closeMenu(); e.stopPropagation(); } }, true);

  function startRename(id, again) {
    const row = [...list.querySelectorAll('.nxs-row')].find(r => r.dataset.id === id && !r.dataset.bot);
    if (!row) return;
    S.renaming = id;
    const t = $('.t', row), old = t.textContent;
    row.classList.add('editing');
    t.contentEditable = 'plaintext-only'; t.focus();
    if (!again) { const r = document.createRange(); r.selectNodeContents(t); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    let done = false;
    const end = async save => {
      if (done) return; done = true;
      S.renaming = null;
      const v = t.textContent.replace(/\s+/g, ' ').trim();
      t.contentEditable = 'false'; row.classList.remove('editing');
      if (save && v && v !== old) { try { await store().updateChat(id, { title: v }); await store().refreshChats?.(); } catch (err) { toast(clean(err), 'error'); t.textContent = old; } }
      else t.textContent = old;
      render(true);
    };
    t.onkeydown = k => { k.stopPropagation(); if (k.key === 'Enter') { k.preventDefault(); end(true); } else if (k.key === 'Escape') { k.preventDefault(); end(false); } };
    t.onblur = () => end(true);
  }

  /* ---------- montaje ---------- */
  function mount() {
    const side = $('.side');
    if (!side) return;
    document.body.classList.add('nxs-on');
    const top = $('.side-top', side);
    if (root.parentElement !== side || root.previousElementSibling !== top) { if (top) top.after(root); else side.prepend(root); }
    const foot = $('.side-foot', side);
    if (foot && gear.parentElement !== foot) foot.appendChild(gear);
    side.classList.toggle('nxs-mini', side.classList.contains('mini') || side.getBoundingClientRect().width < 150);
  }

  // Estado: sin leer (orange) cuando termina un chat que no está abierto
  window.nexo.on('run-end', ({ chatId }) => { if (chatId && chatId !== store()?.currentChatId) { S.unread.add(chatId); saveSets(); } render(true); });
  window.nexo.on('bots-changed', () => loadBots(true));

  function start() {
    mount(); renderActs(); render(true); loadBots(true);
    safe(() => window.__nexoStore.subscribe(() => { if (!S.renaming) render(); }));
    let tick = 0;
    setInterval(() => safe(() => {
      tick++;
      mount();
      renderActs();
      const cur = store()?.currentChatId;
      if (cur && S.unread.has(cur)) { S.unread.delete(cur); saveSets(); }
      if (tick % 20 === 0) loadBots();
      if (!S.renaming) render();
    }), 500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

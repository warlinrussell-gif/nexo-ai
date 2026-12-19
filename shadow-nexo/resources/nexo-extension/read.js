// FUENTE ÚNICA del lector de páginas y del desplazamiento. La usan la extensión (tal cual) y, a través de
// src/main/browser-read-script.js, el panel integrado, Chrome y Obscura. Edita SOLO aquí y sube la versión del manifest.
window.__nexoScroller = (horiz) => {
  // La ventana puede medir algo más que la pantalla y aun así no moverse (ChatGPT, Gmail, paneles): se busca el contenedor interior que sí se desplaza.
  let best = null, bestArea = 0;
  const walk = (rootNode) => { for (const el of rootNode.querySelectorAll('*')) {
    if (el.shadowRoot) walk(el.shadowRoot);
    if (horiz ? el.scrollWidth <= el.clientWidth + 8 : el.scrollHeight <= el.clientHeight + 8) continue;
    if (el === document.body || el === document.documentElement) continue;
    if (!/(auto|scroll|overlay)/.test(getComputedStyle(el)[horiz ? 'overflowX' : 'overflowY'])) continue;
    const r = el.getBoundingClientRect(); const vis = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    if (vis > bestArea) { bestArea = vis; best = el; }
  } };
  walk(document);
  // solo cuenta si ocupa buena parte de la pantalla (un menú lateral con scroll no es «la página»)
  return best && bestArea >= 0.4 * innerWidth * innerHeight ? best : null;
};
window.__nexoRead = (deep = true) => (function nexoRead(deep) {
  document.querySelectorAll('[data-nexo-id]').forEach((e) => e.removeAttribute('data-nexo-id'));
  const sel = 'a[href], button, input:not([type=hidden]), textarea, select, summary, label[for], [onclick], [tabindex]:not([tabindex="-1"]), [contenteditable]:not([contenteditable=false]), [role=button], [role=link], [role=tab], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [role=checkbox], [role=radio], [role=switch], [role=option], [role=combobox], [role=searchbox], [role=textbox], [role=slider], [role=treeitem], [role=gridcell][aria-selected], [aria-haspopup]';
  const clean = (s) => String(s || '').trim().replace(/\s+/g, ' ');
  const found = new Set();
  let budget = 30000;
  const walk = (node) => {
    for (const el of node.querySelectorAll('*')) {
      if (--budget < 0) return;
      if (el.matches(sel)) found.add(el);
      else if (el.parentElement && getComputedStyle(el).cursor === 'pointer' && getComputedStyle(el.parentElement).cursor !== 'pointer' && !el.closest(sel) && !el.querySelector(sel)) found.add(el); // "botones" hechos con div
      if (deep && el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(document);
  const isBox = (el) => {
    const tag = el.tagName.toLowerCase();
    return el.isContentEditable || tag === 'textarea' || ['textbox', 'searchbox'].includes(el.getAttribute('role')) || (tag === 'input' && /^(text|search|email|url|tel|number|password|)$/.test(el.getAttribute('type') || ''));
  };
  const visible = [];
  for (const el of found) {
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    if (r.width < 3 || r.height < 3 || st.visibility === 'hidden' || st.display === 'none' || (st.opacity === '0' && !isBox(el))) continue;
    if (r.bottom < -200 || r.top > innerHeight * 2.5) continue;
    visible.push({ el, r, box: isBox(el), seen: r.bottom > 0 && r.top < innerHeight });
  }
  // Si hay demasiados, se conservan las cajas de texto y lo que está a la vista (los índices siguen el orden de la página)
  const keep = new Set([...visible].sort((a, b) => (b.box - a.box) || (b.seen - a.seen)).slice(0, 220));
  const list = visible.filter((v) => keep.has(v));
  // Cuadro principal: la caja a la vista más grande (en Flow, ChatGPT, etc. es el cuadro de petición)
  let main = null;
  for (const v of list) {
    if (!v.box || !v.seen || v.el.readOnly || v.el.disabled) continue;
    const big = v.el.isContentEditable || v.el.tagName === 'TEXTAREA';
    const score = v.r.width * v.r.height * (big ? 4 : 1);
    if (!main || score > main.score) main = { v, score };
  }
  window.__nexoEls = [];
  const out = [];
  const boxes = [];
  list.forEach((v, i) => {
    const { el } = v;
    el.setAttribute('data-nexo-id', i);
    window.__nexoEls[i] = el;
    const tag = el.tagName.toLowerCase();
    const hint = el.getAttribute('placeholder') || el.getAttribute('aria-placeholder') || el.getAttribute('data-placeholder') || el.querySelector?.('[data-slate-placeholder], [data-placeholder]')?.textContent || el.querySelector?.('[data-placeholder]')?.getAttribute('data-placeholder');
    let label = clean(el.getAttribute('aria-label') || (v.box ? hint : '') || el.innerText || el.value || hint || el.getAttribute('title') || el.getAttribute('alt') || el.querySelector?.('img[alt]')?.alt || el.querySelector?.('[aria-label]')?.getAttribute('aria-label') || el.name || el.id).slice(0, 90);
    let extra = '';
    if (tag === 'input' && el.type) extra += ' type=' + el.type;
    const role = el.getAttribute('role');
    if (role) extra += ' role=' + role;
    if (tag === 'a') { const h = el.getAttribute('href') || ''; if (h && !h.startsWith('javascript')) extra += ' href=' + h.slice(0, 70); }
    if (tag === 'select') label += ' {' + [...el.options].slice(0, 12).map((o) => o.text.trim()).join('|') + '}';
    if (el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-pressed') === 'true') extra += ' ACTIVO';
    if (el.getAttribute('aria-expanded') === 'true') extra += ' ABIERTO';
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') extra += ' DESACTIVADO';
    if (v.box) {
      const cur = clean(el.value !== undefined ? el.value : el.innerText).slice(0, 40);
      extra += ' CAJA-DE-TEXTO' + (main && main.v === v ? ' PRINCIPAL' : '') + (cur ? ' valor="' + cur + '"' : ' vacia');
    }
    const line = '[' + i + '] <' + tag + extra + '> ' + label + (v.r.top >= 0 && v.r.bottom <= innerHeight ? '' : ' (fuera de vista)');
    out.push(line);
    if (v.box) boxes.push(line);
  });
  const head = boxes.length ? 'CAJAS DE TEXTO (para escribir un prompt o mensaje usa la PRINCIPAL):\n' + boxes.slice(0, 12).join('\n') + '\n\nTODOS LOS ELEMENTOS:\n' : '';
  const text = (document.body?.innerText || '').replace(/\n{3,}/g, '\n\n');
  return { url: location.href, title: document.title, text, elements: head + out.join('\n'), ...(() => { const sc = window.__nexoScroller(false); return sc ? { scrollY: Math.round(sc.scrollTop), scrollHeight: sc.scrollHeight, viewport: sc.clientHeight, inner: true } : { scrollY: Math.round(scrollY), scrollHeight: document.documentElement.scrollHeight, viewport: innerHeight }; })() };
})(deep);
window.__nexoScroll = (dir, amount) => {
  // Muchas webs (Gmail, paneles, chats) desplazan un contenedor interior, no la ventana
  const horiz = dir === 'left' || dir === 'right', sign = dir === 'up' || dir === 'left' ? -1 : 1, n = Math.max(1, Math.round(amount) || 1);
  const target = window.__nexoScroller(horiz);
  const size = target ? (horiz ? target.clientWidth : target.clientHeight) : (horiz ? innerWidth : innerHeight);
  const px = sign * (Math.abs(amount) > 20 ? Math.abs(amount) : n * 0.85 * size); // amount grande = píxeles; pequeño = pantallas
  if (target) target.scrollBy({ [horiz ? 'left' : 'top']: px, behavior: 'instant' });
  else globalThis.scrollBy({ [horiz ? 'left' : 'top']: px, behavior: 'instant' });
  return true;
};

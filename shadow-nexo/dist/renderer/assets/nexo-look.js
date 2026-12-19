/* Shadow Nexo · retoques del chat al estilo Claude (acompaña a nexo-look.css).
 * - Quita los códigos de color ANSI (ESC[32m…) de los resultados de herramientas, que se veían como basura.
 * Esc (detener) y Ctrl+K (paleta) ya los trae Nexo. */
(() => {
  if (window.__nexoLookLoaded) return;
  window.__nexoLookLoaded = true;
  const ANSI = /\u001b\[[0-9;?]*[ -\/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g;
  const clean = (root) => {
    for (const pre of root.querySelectorAll ? root.querySelectorAll('.tool-body pre') : []) {
      const w = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) if (n.nodeValue.includes('\u001b')) n.nodeValue = n.nodeValue.replace(ANSI, '');
    }
  };
  let queued = false;
  const run = () => { queued = false; const m = document.querySelector('.chat-main .messages'); if (m) clean(m); };
  const obs = new MutationObserver((muts) => {
    if (queued) return;
    for (const m of muts) {
      if (m.type === 'characterData' ? m.target.nodeValue?.includes('\u001b') : [...m.addedNodes].some(x => x.nodeType === 1 ? (x.matches?.('.tool-body, .tool-body *, .tool') || x.querySelector?.('.tool-body')) : x.nodeValue?.includes('\u001b'))) {
        queued = true; requestAnimationFrame(run); return;
      }
    }
  });
  // Clases de ancho (lt1120, lt980…) según el ancho real de cada caja, para que la CSS compacte en vez de cortar.
  // (Se hace por script y no con consultas de contenedor porque estas cambian la referencia de los menús flotantes.)
  const BOXES = [['.nx-chatbar', [1120, 980, 820, 640]], ['.nxc-panel', [430]], ['.chat-main', [720, 560]]];
  const sizeTick = () => {
    for (const [sel, steps] of BOXES) {
      const e = document.querySelector(sel); if (!e) continue;
      const w = e.getBoundingClientRect().width; if (!w) continue;
      for (const s of steps) { const on = w < s; if (e.classList.contains('lt' + s) !== on) e.classList.toggle('lt' + s, on); }
    }
  };
  const start = () => {
    obs.observe(document.body, { childList: true, subtree: true, characterData: true }); run();
    sizeTick(); setInterval(sizeTick, 400); addEventListener('resize', sizeTick);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

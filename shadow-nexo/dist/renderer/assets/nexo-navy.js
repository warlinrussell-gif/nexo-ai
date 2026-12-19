/* Shadow Nexo 1.18.3 · NAVY (chat de voz): ajustes de audio, pulsar para hablar y latencia.
 * Acompaña a nexo-navy.css. Usa lo que expone el bundle parcheado (window.__nexoVoiceUi.ptt, tts.level,
 * window.__nexoVoiceLat) y guarda en settings.voice: inputDevice, outputDevice, silenceMs, vadThreshold, pttKey. */
(() => {
  if (window.__nexoNavyLoaded) return;
  window.__nexoNavyLoaded = true;
  const $ = (s, r = document) => r.querySelector(s);
  const store = () => window.__nexoStore?.getState?.();
  const ui = () => window.__nexoVoiceUi || {};
  const call = (...a) => window.nexo.call(...a);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const V = () => store()?.settings?.voice || {};
  const save = (patch) => { const st = store(); if (st) st.saveSettings({ voice: { ...(st.settings?.voice || {}), ...patch } }); };
  const sec = (ms) => (ms / 1000).toFixed(1).replace('.', ',') + ' s';
  const SVG = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC = {
    gear: SVG('<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>'),
    hold: SVG('<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v4"/>'),
    bolt: SVG('<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>'),
  };
  const KEYS = { F8: 'F8', F9: 'F9', F10: 'F10', 'Ctrl+Space': 'Ctrl + Espacio', off: 'Desactivado' };
  const keyName = () => KEYS[V().pttKey || 'F8'] || 'F8';

  /* ---------- Pulsar para hablar ---------- */
  let held = false;
  const down = () => { if (held) return; held = true; document.body.classList.add('nx-ptt'); try { ui().ptt?.(true); } catch { } };
  const up = () => { if (!held) return; held = false; document.body.classList.remove('nx-ptt'); try { ui().ptt?.(false); } catch { } };
  const matches = (e) => {
    const k = V().pttKey || 'F8';
    if (k === 'off') return false;
    if (k === 'Ctrl+Space') return e.code === 'Space' && e.ctrlKey && !e.shiftKey && !e.altKey;
    return e.key === k && !e.ctrlKey && !e.altKey;
  };
  window.addEventListener('keydown', (e) => { if (matches(e)) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) down(); } }, true);
  window.addEventListener('keyup', (e) => {
    if (!held) return;
    const k = V().pttKey || 'F8';
    if ((k === 'Ctrl+Space' && (e.code === 'Space' || e.key === 'Control')) || e.key === k) { e.preventDefault(); up(); }
  }, true);
  window.addEventListener('blur', up);

  /* ---------- Panel «Audio» ---------- */
  let pop = null, devSig = '';
  async function devices() {
    try { return await navigator.mediaDevices.enumerateDevices(); } catch { return []; }
  }
  async function fillDevices(force) {
    if (!pop) return;
    const list = await devices();
    const sig = list.map((d) => d.kind + d.deviceId + d.label).join('|') + JSON.stringify([V().inputDevice, V().outputDevice]);
    if (!force && sig === devSig) return; devSig = sig;
    const opt = (kind, cur) => {
      const ds = list.filter((d) => d.kind === kind && d.deviceId !== 'default' && d.deviceId !== 'communications');
      const lbl = (d, i) => d.label ? d.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '') : (kind === 'audioinput' ? 'Micrófono ' : 'Altavoz ') + (i + 1);
      let h = `<option value="">Predeterminado de Windows</option>`;
      h += ds.map((d, i) => `<option value="${esc(d.deviceId)}"${d.deviceId === cur ? ' selected' : ''}>${esc(lbl(d, i))}</option>`).join('');
      if (cur && !ds.some((d) => d.deviceId === cur)) h += `<option value="${esc(cur)}" selected>(desconectado)</option>`;
      return h;
    };
    $('[data-a=in]', pop).innerHTML = opt('audioinput', V().inputDevice || '');
    $('[data-a=out]', pop).innerHTML = opt('audiooutput', V().outputDevice || '');
    const noLabels = list.some((d) => d.kind === 'audioinput' && !d.label);
    $('.nv-note', pop).textContent = noLabels ? 'Los nombres aparecen después de usar el micrófono una vez.' : '';
  }
  function latText() {
    const L = window.__nexoVoiceLat;
    if (!L) return 'Aún sin medir: habla una vez y aparecerá aquí.';
    return `Voz a texto ${sec(L.stt)} · Modelo ${sec(L.llm)} · Primera frase ${sec(L.tts)} · Total ${sec(L.total)}`;
  }
  function openPop(anchor) {
    if (pop) { closePop(); return; }
    const v = V();
    pop = document.createElement('div');
    pop.className = 'nx-vpop';
    pop.innerHTML = `<div class="hd"><b>Audio de NAVY</b><button data-a="x" title="Cerrar">×</button></div>
      <label>Micrófono</label><select data-a="in"></select>
      <label>Altavoz</label><div class="row"><select data-a="out"></select><button data-a="test" title="Probar el altavoz">Probar</button></div>
      <div class="r"><label>Pausa para enviar</label><b data-a="silv"></b></div>
      <input data-a="sil" type="range" min="400" max="2000" step="50">
      <div class="hint">Cuánto silencio espera antes de responder. Menos = más rápido; más = no te corta si piensas en voz alta.</div>
      <div class="r"><label>Sensibilidad del micrófono</label><b data-a="sensv"></b></div>
      <input data-a="sens" type="range" min="0.1" max="0.9" step="0.05">
      <div class="r"><label>Pulsar para hablar</label><select data-a="key" class="sm">${Object.entries(KEYS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div>
      <div class="hint">Mantén la tecla (o el botón «Mantén para hablar») y suelta para enviar. Funciona aunque la voz esté parada.</div>
      <div class="lat">${IC.bolt}<span data-a="lat"></span></div>
      <div class="nv-note"></div>`;
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    const w = 300, h = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px';
    pop.style.top = (r.bottom + 6 + h < innerHeight ? r.bottom + 6 : Math.max(8, r.top - h - 6)) + 'px';
    const sil = $('[data-a=sil]', pop), sens = $('[data-a=sens]', pop);
    sil.value = v.silenceMs || 700; sens.value = v.vadThreshold ?? 0.5; $('[data-a=key]', pop).value = v.pttKey || 'F8';
    const showSil = () => { $('[data-a=silv]', pop).textContent = sec(+sil.value); };
    const showSens = () => { const x = +sens.value; $('[data-a=sensv]', pop).textContent = x < 0.3 ? 'Baja' : x < 0.6 ? 'Media' : x < 0.8 ? 'Alta' : 'Muy alta'; };
    showSil(); showSens();
    sil.oninput = () => { showSil(); const m = ui().ref?.mic; if (m) m.opts.silenceMs = +sil.value; };
    sil.onchange = () => save({ silenceMs: +sil.value });
    sens.oninput = () => { showSens(); const m = ui().ref?.mic; if (m) m.opts.threshold = +sens.value; };
    sens.onchange = () => save({ vadThreshold: +sens.value });
    $('[data-a=key]', pop).onchange = (e) => { save({ pttKey: e.target.value }); syncBtns(true); };
    $('[data-a=in]', pop).onchange = (e) => {
      save({ inputDevice: e.target.value });
      const st = store();
      if (st?.voice?.mode && st.voice.mode !== 'off') st.toast?.('El micrófono nuevo se usará al volver a iniciar la voz.', 'info', 3500);
    };
    $('[data-a=out]', pop).onchange = (e) => { save({ outputDevice: e.target.value }); };
    $('[data-a=test]', pop).onclick = () => { const t = ui().tts; if (!t) return; try { t.stop(); setTimeout(() => t.speak('Así se oye NAVY por este altavoz.'), 150); } catch { } };
    $('[data-a=x]', pop).onclick = closePop;
    $('[data-a=lat]', pop).textContent = latText();
    fillDevices(true);
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  }
  const outside = (e) => { if (pop && !pop.contains(e.target) && !e.target.closest?.('[data-nv=aud]')) closePop(); };
  function closePop() { pop?.remove(); pop = null; document.removeEventListener('pointerdown', outside, true); }
  navigator.mediaDevices?.addEventListener?.('devicechange', () => fillDevices());

  /* ---------- Botones en el panel de voz del chat ---------- */
  let lastLat = 0, btnSig = '';
  function syncBtns(force) {
    const btns = $('.nx-banner .btns');
    if (!btns) return;
    let ptt = $('[data-nv=ptt]', btns), aud = $('[data-nv=aud]', btns), lat = $('.nx-latc', btns);
    if (!ptt) {
      ptt = document.createElement('button'); ptt.dataset.nv = 'ptt';
      ptt.addEventListener('pointerdown', (e) => { e.preventDefault(); ptt.setPointerCapture?.(e.pointerId); down(); });
      ptt.addEventListener('pointerup', up); ptt.addEventListener('pointercancel', up); ptt.addEventListener('lostpointercapture', up);
      aud = document.createElement('button'); aud.dataset.nv = 'aud'; aud.innerHTML = IC.gear + '<span>Audio</span>'; aud.title = 'Micrófono, altavoz, pausa para enviar y pulsar para hablar';
      aud.onclick = () => openPop(aud);
      lat = document.createElement('span'); lat.className = 'nx-latc';
      const mt = $('canvas.mt', btns);
      btns.insertBefore(ptt, mt); btns.insertBefore(aud, mt); btns.insertBefore(lat, mt);
      force = true;
    }
    const k = V().pttKey || 'F8';
    const sig = k + (held ? 1 : 0);
    if (force || sig !== btnSig) {
      btnSig = sig;
      ptt.innerHTML = IC.hold + `<span>${held ? 'Suelta para enviar' : 'Mantén para hablar'}</span>` + (k !== 'off' ? `<kbd>${esc(keyName())}</kbd>` : '');
      ptt.title = 'Mantén pulsado mientras hablas y suelta para enviar' + (k !== 'off' ? ' (o la tecla ' + keyName() + ')' : '');
      ptt.classList.toggle('on', held);
    }
    const L = window.__nexoVoiceLat;
    if (L && L.at !== lastLat) {
      lastLat = L.at;
      lat.innerHTML = IC.bolt + sec(L.total);
      lat.title = 'Última respuesta: ' + latText();
      lat.classList.toggle('slow', L.total > 4000);
      lat.classList.add('show');
      if (pop) $('[data-a=lat]', pop).textContent = latText();
    }
  }

  /* ---------- Precarga: Whisper y la voz listos antes de pulsar Iniciar ---------- */
  let preAt = 0;
  function preload() {
    const st = store();
    if (!st || (st.voice?.mode && st.voice.mode !== 'off')) return;
    const visible = $('.nx-banner') || $('.nx-orb-card');
    if (!visible || Date.now() - preAt < 10 * 60e3) return;
    preAt = Date.now();
    call('voice.preload').catch(() => { });
  }

  setInterval(() => { try { syncBtns(); preload(); } catch (e) { console.warn('navy', e); } }, 400);
})();

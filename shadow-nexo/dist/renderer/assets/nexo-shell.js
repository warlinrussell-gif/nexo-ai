/* Shadow Nexo · interfaz nueva (orbe de voz, dashboard, barra superior, banner de voz).
 * Módulo independiente del bundle principal: solo lee su estado (window.__nexoStore / window.__nexoVoiceUi),
 * llama a la API pública (window.nexo.call) y controla la voz con el evento `nexo-voice`.
 * No guarda ni borra datos propios: chats, modelos y proveedores siguen en NexoData.
 */
(() => {
  if (window.__nexoShellLoaded) return;
  window.__nexoShellLoaded = true;

  /* ---------- utilidades ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = () => window.__nexoStore?.getState?.();
  const call = (...a) => window.nexo.call(...a);
  const ui = () => window.__nexoVoiceUi || {};
  const voiceEvt = d => window.dispatchEvent(new CustomEvent('nexo-voice', { detail: d }));
  const gb = b => (b / 1073741824).toFixed(b > 10737418240 ? 0 : 1) + ' GB';
  const safe = fn => { try { return fn(); } catch (e) { console.warn('[nexo-shell]', e); } };
  const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a)).toFixed(3)})`; };

  const I = {
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
    panel: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    pen: '<svg viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5"/></svg>',
    grid: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    chat: '<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    wave: '<svg viewBox="0 0 24 24"><path d="M2 10v4M6 6v12M10 3v18M14 8v8M18 5v14M22 10v4"/></svg>',
    cloud: '<svg viewBox="0 0 24 24"><path d="M17.5 19a4.5 4.5 0 0 0 .5-8.97A6 6 0 0 0 6.3 8.6 4.5 4.5 0 0 0 6.5 19z"/></svg>',
    chip: '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/></svg>',
    mem: '<svg viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="10" rx="2"/><path d="M6 11v2M10 11v2M14 11v2M18 11v2M6 17v3M18 17v3"/></svg>',
    bot: '<svg viewBox="0 0 24 24"><rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4M9 13v2M15 13v2M2 14h2M20 14h2"/></svg>',
    key: '<svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M14 9l2 2"/></svg>',
    arrow: '<svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M12 4v12M6 11l6 6 6-6M5 20h14"/></svg>',
    mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    micx: '<svg viewBox="0 0 24 24"><path d="M9 9v2a3 3 0 0 0 5 2.2M15 9V6a3 3 0 0 0-5.7-1.3M5 11a7 7 0 0 0 11.5 5.4M19 11a7 7 0 0 1-.5 2.6M12 18v3M3 3l18 18"/></svg>',
    vol: '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>',
    volx: '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="m22 9-6 6M16 9l6 6"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M9 5v14M15 5v14"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="m7 4 13 8-13 8z"/></svg>',
    stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
    opts: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>',
    full: '<svg viewBox="0 0 24 24"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
  };

  /* ---------- estado de voz ---------- */
  const PAL = {
    idle: ['#7a6bd6', '#4a3f9a', '#c9c2ff'], listening: ['#2dd4bf', '#0f9f8f', '#b6fff1'], awake: ['#34d399', '#10b981', '#d1ffe9'],
    transcribing: ['#fbbf24', '#d97706', '#fff1c2'], thinking: ['#a78bfa', '#7c3aed', '#ebe2ff'], speaking: ['#60a5fa', '#2563eb', '#dbeafe'],
    paused: ['#8b93a7', '#565d70', '#d5d9e3'],
  };
  const TXT = {
    conversation: { listening: 'En vivo · Escuchando', transcribing: 'En vivo · Transcribiendo', thinking: 'En vivo · Pensando', speaking: 'En vivo · Hablando', awake: 'En vivo · Dime…', idle: 'En vivo' },
    jarvis: { listening: 'NAVY · Di «{w}»', transcribing: 'NAVY · Transcribiendo', thinking: 'NAVY · Pensando', speaking: 'NAVY · Hablando', awake: 'NAVY · Dime…', idle: 'NAVY' },
  };
  const HINT = { listening: 'Te escucho. Habla con naturalidad.', transcribing: 'Entendiendo lo que dijiste…', thinking: 'Pensando la respuesta…', speaking: 'Respondiendo…', awake: 'Dime, te escucho.', idle: '' };
  const S = { mode: 'off', status: 'idle', paused: false, soundOff: false, level: 0, smooth: 0, t: 0, dash: true, tab: 'local', lastView: null, lastChat: null };

  function interrupt() { const u = ui(); safe(() => { u.tts?.stop(); u.resume?.(); }); }
  function setPaused(v) {
    S.paused = !!v && S.mode !== 'off';
    const mic = ui().ref?.mic;
    if (mic && !S.paused) mic.paused = false;
  }
  function endVoice() {
    S.paused = false;
    document.body.classList.remove('nx-voice-full');
    if (S.mode === 'jarvis') voiceEvt('jarvis-toggle'); else voiceEvt('stop');
  }
  function startVoice() { if (S.mode === 'off') ensureStt().then(ok => { if (ok && S.mode === 'off') voiceEvt('conversation'); }); }
  // Whisper local es lo que entiende lo que dices: si no está, se descarga una sola vez antes de empezar.
  async function ensureStt() {
    const st = store(), v = st?.settings?.voice || {};
    if (v.stt && v.stt !== 'whisper-local') return true;
    if (S.prep) return false;
    const model = v.whisperModel || 'small-q5_1';
    const need = () => !RT?.whisper?.installed || !(RT.installedVoices?.whisper || []).includes(model);
    await loadRt();
    if (!RT || !need()) return true;
    S.prep = true;
    try {
      const m = (RT.whisperModels || []).find(x => x.id === model);
      st.toast('Preparando la voz por primera vez: descargando Whisper' + (m?.size ? ' (' + Math.round(m.size / 1e6) + ' MB)' : '') + '. Empezará sola al terminar.', 'info', 10000);
      if (!RT.whisper?.installed) await call('rt.installWhisper', false);
      if (!(RT.installedVoices?.whisper || []).includes(model)) await call('rt.whisperModel', model);
      const t0 = Date.now();
      while (Date.now() - t0 < 1200000) { await new Promise(r => setTimeout(r, 1500)); await loadRt(); if (!need()) break; }
      if (need()) throw new Error('la descarga no terminó; revisa Modelos → Descargas');
      return true;
    } catch (e) { st.toast('No se pudo preparar la voz: ' + (e?.message || e), 'error', 8000); return false; }
    finally { S.prep = false; }
  }
  function saveVoice(patch) {
    const st = store(); if (!st) return;
    safe(() => st.saveSettings({ voice: { ...(st.settings?.voice || {}), ...patch } }));
  }

  /* ---------- orbe: nebulosa + esfera por GPU (WebGL), con respaldo 2D ---------- */
  const FRAG = `
precision highp float;
uniform vec2 u_res,u_c;uniform float u_r,u_t,u_lv,u_act,u_sp,u_m;uniform vec3 u_a,u_b,u_k1,u_k2,u_k3;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
vec3 hue(float x){return .5+.5*cos(6.2832*(x+vec3(0.,.33,.67)));}
void main(){
  vec2 fc=gl_FragCoord.xy;
  vec2 uv=fc/max(u_r*3.4,1.);
  float t=u_t*.035;
  vec2 q=uv*2.1;
  vec3 k1=u_k1,k2=u_k2,k3=u_k3;
  if(u_m>5.5){k2=hue(t*.6+uv.x*.15)*.35;k3=hue(t*.6+.35+uv.y*.2);}
  vec2 w=vec2(fbm(q+vec2(t,-t*.7)),fbm(q+vec2(5.2-t*.6,1.3+t)));
  float f=fbm(q*1.2+w*1.7+vec2(-t,t*.5));
  float cl=smoothstep(.40,.86,f);
  vec3 bg;
  if(u_m>.5&&u_m<1.5){
    // Tesla: negro grafito, barridos de luz roja y líneas de velocidad blancas
    bg=mix(k1,k2,smoothstep(.25,.8,f)*.6);
    float sw=fract(uv.x*.35-u_t*.06);
    bg+=k3*exp(-pow((sw-.5)*7.,2.))*.55*(.6+.4*f);
    float ln=fbm(vec2(uv.x*.6-u_t*.25,uv.y*28.));
    bg+=vec3(1.)*smoothstep(.78,.92,ln)*.16*smoothstep(.2,.9,f);
    bg+=k3*.12*smoothstep(.55,.95,fbm(q*.7-w+u_t*.02));
  }else if(u_m>2.5&&u_m<3.5){
    // Aurora: cintas verticales ondulantes
    float y=uv.y+.25*sin(uv.x*2.2+t*6.)+.4*w.x;
    float rb=exp(-pow(fract(y*.9)-.5,2.)*26.)*(.5+.5*f);
    bg=mix(k1,k2,smoothstep(.3,.8,f)*.5)+k3*rb*.75+mix(k3,u_a,.5)*cl*.18;
  }else{
    bg=mix(k1,k2,smoothstep(.2,.72,f));
    bg=mix(bg,k3,cl*cl*.6);
    if(u_m>3.5&&u_m<4.5){bg+=k3*.25*smoothstep(.62,.9,fbm(q*2.5+w*2.+t*3.));}
    if(u_m>4.5&&u_m<5.5){float g=step(.93,fract(uv.x*9.))+step(.93,fract(uv.y*9.-t*4.));bg+=k3*g*.06*(1.-f);}
  }
  bg+=u_a*.07*smoothstep(.3,.8,fbm(q*.8-w));
  vec2 d=(fc-u_c)/u_r;float ang=atan(d.y,d.x);float r=length(d);
  float wob=1.+(sin(ang*3.+u_t*1.7*u_sp)*.5+sin(ang*5.-u_t*2.3*u_sp)*.3+sin(ang*8.+u_t*3.1*u_sp)*.2)*(.010+u_lv*.06);
  float rr=r/wob;
  vec3 col=bg*(1.-.55*exp(-max(rr-1.,0.)*1.2));
  col+=u_a*exp(-max(rr-1.,0.)*3.0)*(.5+u_lv*.55)*step(1.,rr);
  if(rr<1.){
    float z=sqrt(1.-rr*rr);vec3 nrm=vec3(d/wob,z);
    vec2 sp=nrm.xy/(1.+z)*1.6;
    float tt=u_t*.22*u_sp;
    float s1=fbm(sp*2.4+vec2(tt,-tt*.6)+fbm(sp*3.+tt)*1.25);
    float s2=fbm(sp*5.2-vec2(tt*1.3,tt*.4));
    vec3 base=mix(u_a*.22,u_a,smoothstep(.25,.75,s1));
    base=mix(base,u_b,smoothstep(.55,.92,s1*.7+s2*.5)*.75);
    float light=clamp(dot(nrm,normalize(vec3(-.45,.55,.7))),0.,1.);
    base*=.42+.8*light;
    base+=u_b*pow(1.-z,2.6)*.95;
    float spec=pow(clamp(dot(reflect(vec3(0.,0.,-1.),nrm),normalize(vec3(-.5,.6,.62))),0.,1.),26.);
    base+=spec*.5;
    base+=u_a*u_lv*.32;
    col=mix(col+u_a*.6,base,smoothstep(1.,.965,rr));
  }
  float px=1.5/u_r;
  col+=u_b*smoothstep(px*2.2,0.,abs(rr-1.14-u_lv*.05))*(.22+u_lv*.5+u_act*.2);
  float p=fract(u_t*.5);
  col+=u_a*smoothstep(px*2.5,0.,abs(rr-(1.16+p*.55)))*(1.-p)*u_act*.4;
  gl_FragColor=vec4(col,1.);
}`;
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
  // Estilos del humo de los paneles de voz: [nombre, fondo, medio, luz, color orbe A, color orbe B] (null = acento de la app)
  const ORBFX = [
    ['Humo azul', '#05080f', '#0f1f3d', '#8fabdb', null, null],
    ['Tesla', '#050505', '#17171a', '#e8212b', '#d01f28', '#ffffff'],
    ['Lava', '#0a0302', '#3a0d05', '#ff7a1a', '#ff5a12', '#ffd27a'],
    ['Aurora boreal', '#020a0a', '#06261f', '#3dffb0', '#1fd39a', '#9bfff0'],
    ['Neón', '#08020f', '#2a0a3d', '#ff3df2', '#b23dff', '#3df0ff'],
    ['Cyber', '#01070c', '#06243a', '#27d7ff', '#1aa8ff', '#b8f6ff'],
    ['Arcoíris', '#06060a', '#141428', '#ffffff', null, null],
    ['Oro', '#070502', '#2a1d07', '#ffcf6b', '#e0a33a', '#fff1c4'],
  ];
  let fxIdx = 0; try { fxIdx = (+localStorage.getItem('nexo.orbFx') || 0) % ORBFX.length; } catch {}
  function cycleFx(dir = 1) {
    fxIdx = (fxIdx + dir + ORBFX.length) % ORBFX.length;
    try { localStorage.setItem('nexo.orbFx', String(fxIdx)); } catch {}
    document.querySelectorAll('.nx-fx-btn').forEach(b => { b.dataset.n = ORBFX[fxIdx][0]; b.title = 'Estilo: ' + ORBFX[fxIdx][0] + ' (clic para cambiar)'; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); });
  }
  function addFxBtn(host) {
    if (!host || $('.nx-fx-btn', host)) return;
    const b = document.createElement('button');
    b.className = 'nx-fx-btn'; b.type = 'button'; b.dataset.n = ORBFX[fxIdx][0]; b.title = 'Estilo: ' + ORBFX[fxIdx][0] + ' (clic para cambiar)';
    b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18c1 0 1.6-.8 1.6-1.6 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.6 1.6-1.6H16a5 5 0 0 0 5-5C21 6.6 17 3 12 3Z"/><circle cx="7.5" cy="10.5" r="1"/><circle cx="10.5" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/></svg>';
    b.onclick = e => { e.stopPropagation(); cycleFx(e.shiftKey ? -1 : 1); };
    b.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); cycleFx(-1); };
    host.appendChild(b);
  }

  function mkGL(canvas, frag, names, alpha) {
    let out = null;
    safe(() => {
      const gl = canvas.getContext('webgl', { antialias: false, alpha, premultipliedAlpha: true, powerPreference: 'low-power' });
      if (!gl) return;
      const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
      const pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, frag));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const U = {}; for (const k of names) U[k] = gl.getUniformLocation(pr, k);
      out = { gl, U };
    });
    return out;
  }
  // Renderizador sobre un <canvas> que ocupa todo su contenedor. draw(cx, cy, R, pal) en px CSS desde arriba-izquierda.
  function makeOrb(canvas) {
    const G = mkGL(canvas, FRAG, ['u_res', 'u_c', 'u_r', 'u_t', 'u_lv', 'u_act', 'u_sp', 'u_a', 'u_b', 'u_m', 'u_k1', 'u_k2', 'u_k3'], false);
    let gl = G ? G.gl : null, U = G ? G.U : null;
    if (!U) gl = null;
    let c2 = null;
    if (!gl) { const nc = canvas.cloneNode(); canvas.replaceWith(nc); canvas = nc; c2 = canvas.getContext('2d'); }
    return {
      draw(cxp, cyp, R, pal) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = Math.round(canvas.clientWidth * dpr), hh = Math.round(canvas.clientHeight * dpr);
        if (!w || !hh) return;
        if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
        const live = S.mode !== 'off' && !S.paused;
        const speed = S.mode === 'off' ? 0.45 : S.status === 'thinking' ? 2.2 : 1;
        const breathe = Math.sin(S.t * (live ? 2 : 1.1)) * 0.5 + 0.5;
        const rad = R * (1 + 0.03 * breathe + 0.14 * S.smooth) * dpr;
        if (gl && U) {
          gl.viewport(0, 0, w, hh);
          gl.uniform2f(U.u_res, w, hh); gl.uniform2f(U.u_c, cxp * dpr, hh - cyp * dpr);
          gl.uniform1f(U.u_r, rad); gl.uniform1f(U.u_t, S.t); gl.uniform1f(U.u_lv, S.smooth);
          gl.uniform1f(U.u_act, live && (S.status === 'listening' || S.status === 'awake') ? 1 : 0); gl.uniform1f(U.u_sp, speed);
          const fx = ORBFX[fxIdx];
          gl.uniform3fv(U.u_a, rgb(fx[4] || pal[0])); gl.uniform3fv(U.u_b, rgb(fx[5] || pal[2]));
          gl.uniform1f(U.u_m, fxIdx); gl.uniform3fv(U.u_k1, rgb(fx[1])); gl.uniform3fv(U.u_k2, rgb(fx[2])); gl.uniform3fv(U.u_k3, rgb(fx[3]));
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        } else if (c2) {
          const x = cxp * dpr, y = cyp * dpr;
          let g = c2.createRadialGradient(w * 0.2, 0, 0, w * 0.2, 0, Math.max(w, hh));
          g.addColorStop(0, '#1b2a4a'); g.addColorStop(0.55, '#0c1222'); g.addColorStop(1, '#080b16');
          c2.fillStyle = g; c2.fillRect(0, 0, w, hh);
          g = c2.createRadialGradient(x, y, rad * 0.7, x, y, rad * 1.7);
          g.addColorStop(0, hexA(pal[0], 0.5)); g.addColorStop(1, hexA(pal[1], 0));
          c2.fillStyle = g; c2.fillRect(0, 0, w, hh);
          g = c2.createRadialGradient(x - rad * 0.25, y - rad * 0.3, rad * 0.05, x, y, rad);
          g.addColorStop(0, pal[2]); g.addColorStop(0.4, pal[0]); g.addColorStop(1, '#06131c');
          c2.fillStyle = g; c2.beginPath(); c2.arc(x, y, rad, 0, Math.PI * 2); c2.fill();
          c2.lineWidth = 1.5 * dpr; c2.strokeStyle = hexA(pal[2], 0.7); c2.stroke();
        }
      },
    };
  }
  // Centro y radio del orbe a partir de un hueco reservado dentro del contenedor.
  function drawAt(orb, host, ph, pal) {
    const a = host.getBoundingClientRect(), b = ph.getBoundingClientRect();
    if (!a.width || !b.width) return;
    orb.draw(b.left - a.left + b.width / 2, b.top - a.top + b.height / 2, Math.min(b.width, b.height) * 0.36, pal);
  }

  /* ---------- partículas del dashboard (núcleo de datos y cintas) ---------- */
  const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const STAR = ['#ffffff', '#ffffff', '#ffd9f2', '#bcd4ff', null, '#ffffff', '#ffc9a8', null];
  function drawCore(c, x, y, r, color, t, k, glass) {
    if (glass) {
      const bg = c.createRadialGradient(x, y - r * 0.2, 0, x, y, r * 1.15);
      bg.addColorStop(0, 'rgba(46,52,84,.55)'); bg.addColorStop(1, 'rgba(10,11,20,.9)');
      c.globalCompositeOperation = 'source-over'; c.fillStyle = bg; c.beginPath(); c.arc(x, y, r * 1.15, 0, 6.2832); c.fill();
      c.globalCompositeOperation = 'lighter';
    }
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.06, hexA(color, 0.7)); g.addColorStop(0.32, hexA(color, 0.16)); g.addColorStop(1, hexA(color, 0));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
    const N = Math.round(170 * Math.min(k, 2) + 90), rot = t * 0.035;
    for (let i = 0; i < N; i++) {
      const ray = i % 3 === 0;
      const life = (rnd(i) + t * (ray ? 0.05 + rnd(i + 9) * 0.07 : 0.012 + rnd(i + 9) * 0.02)) % 1;
      const ang = (ray ? Math.floor(rnd(i + 3) * 26) / 26 * 6.2832 + rnd(i + 11) * 0.05 : rnd(i + 3) * 6.2832) + rot;
      const d = r * (ray ? 0.08 + life * 1.02 : Math.pow(rnd(i + 13), 1.9) * 0.98 + 0.03 * Math.sin(t * 0.6 + i));
      const tw = 0.5 + 0.5 * Math.sin(t * (1.5 + rnd(i + 2) * 3.5) + i * 1.7);
      const a = Math.max(0, (ray ? Math.sin(life * 3.1416) : 0.35 + 0.65 * tw) * (1 - 0.55 * d / r));
      const sz = (0.45 + Math.pow(rnd(i + 7), 3) * 2.1) * k;
      const px = x + Math.cos(ang) * d, py = y + Math.sin(ang) * d;
      c.fillStyle = hexA(STAR[i % 8] || color, a);
      c.beginPath(); c.arc(px, py, sz, 0, 6.2832); c.fill();
      if (sz > 1.9 * k) { c.fillStyle = hexA(STAR[i % 8] || color, a * 0.09); c.beginPath(); c.arc(px, py, sz * 2.4, 0, 6.2832); c.fill(); }
    }
    if (glass) {
      c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1.2 * k; c.beginPath(); c.arc(x, y, r * 1.15, 0, 6.2832); c.stroke();
      c.strokeStyle = hexA(color, 0.35); c.lineWidth = 3 * k; c.beginPath(); c.arc(x, y, r * 1.15, 3.6, 5.2); c.stroke();
    } else {
      c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = k; c.setLineDash([1.5 * k, 5 * k]); c.lineDashOffset = -t * 4;
      c.beginPath(); c.arc(x, y, r * 1.12, 0, 6.2832); c.stroke(); c.setLineDash([]);
    }
  }
  const FLOW = { wires: [], core: null, color: '#34d399' };
  function fit(canvas) {
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return 0;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return dpr;
  }
  // Recorrido con esquinas redondeadas, muestreado en puntos (para trazar la cinta y mover partículas).
  function rpath(pts, rad) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], [qx, qy] = pts[i + 1];
      const d1 = Math.hypot(bx - ax, by - ay) || 1, d2 = Math.hypot(qx - bx, qy - by) || 1, r = Math.min(rad, d1 / 2, d2 / 2);
      const p1 = [bx - (bx - ax) / d1 * r, by - (by - ay) / d1 * r], p2 = [bx + (qx - bx) / d2 * r, by + (qy - by) / d2 * r];
      out.push(p1);
      for (let k = 1; k < 8; k++) { const u = k / 8, m = 1 - u; out.push([m * m * p1[0] + 2 * m * u * bx + u * u * p2[0], m * m * p1[1] + 2 * m * u * by + u * u * p2[1]]); }
      out.push(p2);
    }
    out.push(pts[pts.length - 1]);
    const L = [0]; for (let i = 1; i < out.length; i++) L.push(L[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
    return { pts: out, L };
  }
  function along(w, u) {
    const L = w.L, d = u * L[L.length - 1]; let i = 1; while (i < L.length - 1 && L[i] < d) i++;
    const s = (d - L[i - 1]) / ((L[i] - L[i - 1]) || 1), a = w.pts[i - 1], b = w.pts[i];
    return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, b[0] - a[0], b[1] - a[1]];
  }
  function drawFlow(canvas, t) {
    if (!fit(canvas)) return;
    const c = canvas.getContext('2d'), k = canvas.width / 660;
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; c.lineJoin = 'round';
    FLOW.wires.forEach((wv, wi) => {
      const P = wv.path.pts;
      c.beginPath(); c.moveTo(P[0][0] * k, P[0][1] * k); for (let i = 1; i < P.length; i++) c.lineTo(P[i][0] * k, P[i][1] * k);
      c.strokeStyle = hexA(wv.color, 0.10); c.lineWidth = 9 * k; c.stroke();
      c.strokeStyle = hexA(wv.color, 0.34); c.lineWidth = 3.2 * k; c.stroke();
      c.strokeStyle = hexA('#ffffff', 0.16); c.lineWidth = 0.8 * k; c.stroke();
      for (let i = 0; i < 150; i++) {
        const s = wi * 100 + i, u = (rnd(s) + t * (0.05 + rnd(s + 1) * 0.06)) % 1;
        const q = along(wv.path, u), dl = Math.hypot(q[2], q[3]) || 1, nx = -q[3] / dl, ny = q[2] / dl;
        const off = (rnd(s + 2) - 0.5) * 6.5 * k, wob = Math.sin(u * 40 + t * 2 + s) * 0.8 * k;
        const a = Math.min(1, Math.sin(u * 3.1416) * 3) * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 4 + s)));
        c.fillStyle = i % 4 === 0 ? hexA('#ffffff', a * 0.9) : hexA(i % 4 === 1 ? wv.c2 || wv.color : wv.color, a);
        c.beginPath(); c.arc(q[0] * k + nx * (off + wob), q[1] * k + ny * (off + wob), (0.5 + rnd(s + 3) * 1.25) * k, 0, 6.2832); c.fill();
      }
    });
    if (FLOW.core) drawCore(c, FLOW.core[0] * k, FLOW.core[1] * k, FLOW.core[2] * k, FLOW.color, t, k);
    c.globalCompositeOperation = 'source-over';
  }
  /* ---------- orbe de vidrio con líquido (uso de VRAM/RAM) por GPU ---------- */
  const LIQ = `
precision highp float;
uniform vec2 u_res;uniform float u_t,u_fill;uniform vec3 u_a;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*u_res)/(.5*u_res.y);
  float r=length(p);
  float aa=3./u_res.y;
  float z=sqrt(max(1.-r*r,0.));
  float fres=pow(1.-z,2.4);
  vec2 dir=p/max(r,1e-4);
  // cuerpo de vidrio: casi transparente en el centro, mas denso hacia el borde
  vec3 c=mix(vec3(.015,.018,.028),vec3(.07,.08,.105),smoothstep(-1.,1.,p.y));
  float a=.07*smoothstep(.8,1.,r);
  // el liquido se ve a traves de la esfera: se curva como en una lente
  vec2 q=vec2(p.x*(1.-.20*z),p.y+.05*z*(1.-p.x*p.x));
  float lvl=mix(-.86,.9,u_fill);
  float amp=.55+.45*sin(u_t*.7);
  float yb=lvl+.045+.034*sin(q.x*3.6-u_t*1.05+2.)+.016*sin(q.x*7.5+u_t*1.7);
  float yf=lvl+amp*.030*sin(q.x*4.6+u_t*1.5)+.020*sin(q.x*8.4-u_t*2.1+1.)+.010*sin(q.x*15.+u_t*3.2);
  float mb=smoothstep(yb+aa,yb-aa,q.y);
  c=mix(c,u_a*.45,mb);a=mix(a,.42,mb);
  float mf=smoothstep(yf+aa,yf-aa,q.y);
  float dep=max(yf-q.y,0.);
  vec3 liq=mix(u_a*1.18,u_a*.42,smoothstep(0.,.95,dep));
  float ca=n(vec2(q.x*5.+u_t*.5,q.y*7.-u_t*.35))*n(vec2(q.x*9.-u_t*.4,q.y*4.+u_t*.2));
  liq+=u_a*ca*.60*exp(-dep*2.2);
  liq+=mix(u_a,vec3(1.),.6)*exp(-dep*16.)*.7;
  liq*=.70+.42*z;
  c=mix(c,liq,mf);
  a=mix(a,mix(.62,.86,smoothstep(0.,.7,dep)),mf);
  // brillos (se suman encima del vidrio)
  vec3 add=vec3(0.);float ad=0.;
  float surf=smoothstep(aa*2.4,0.,abs(q.y-yf))*smoothstep(1.,.82,r);
  add+=vec3(1.)*surf*.60;ad+=surf*.6;
  add+=u_a*exp(-max(q.y-yf,0.)*4.)*.22*(1.-mf);
  // borde: reflejo de Fresnel y canto fino
  add+=vec3(.55,.62,.75)*fres*.10;ad+=fres*.18;
  float edge=smoothstep(.013,0.,abs(r-.978));
  add+=vec3(.92,.94,1.)*edge*(.18+.55*smoothstep(-.1,1.,dot(dir,normalize(vec2(-.55,.83)))));ad+=edge*.6;
  // reflejo de ventana arriba a la izquierda (media luna) y punto de luz
  float cres=smoothstep(.035,0.,abs(length(p-vec2(.05,-.05))-.83))*smoothstep(.55,.95,dot(dir,normalize(vec2(-.62,.78))));
  add+=vec3(1.)*cres*.28;ad+=cres*.22;
  vec2 h1=p-vec2(-.44,.56);float hs=exp(-dot(h1,h1)*90.);
  add+=vec3(1.)*hs*.07;ad+=hs*.08;
  vec2 h2=p-vec2(-.33,.66);float hs2=exp(-dot(h2,h2)*900.);
  add+=vec3(1.)*hs2*.75;ad+=hs2*.5;
  // luz que rebota abajo a la derecha, con el color del liquido
  float br=smoothstep(.075,0.,abs(r-.87))*smoothstep(.45,.95,dot(dir,normalize(vec2(.62,-.78))));
  add+=(u_a*.7+vec3(.1))*br*.55;ad+=br*.3;
  // sombra interior suave para dar volumen
  float sh=smoothstep(.55,1.,r)*smoothstep(.2,-1.,p.y)*(1.-mf);
  c*=1.-.35*sh;a+=.015*sh;
  a=clamp(a,0.,1.);
  float al=smoothstep(1.,1.-aa*1.5,r);
  gl_FragColor=vec4((c*a+add)*al,clamp(a+ad,0.,1.)*al);
}`;
  function makeLiquid(canvas) {
    const G = mkGL(canvas, LIQ, ['u_res', 'u_t', 'u_fill', 'u_a'], true);
    return {
      draw(fill, color, t) {
        const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(canvas.clientWidth * dpr);
        if (!w || !G) return;
        if (canvas.width !== w || canvas.height !== w) { canvas.width = w; canvas.height = w; }
        const { gl, U } = G;
        gl.viewport(0, 0, w, w); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(U.u_res, w, w); gl.uniform1f(U.u_t, t); gl.uniform1f(U.u_fill, fill); gl.uniform3fv(U.u_a, rgb(color));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  }

  /* ---------- estilos del orbe lateral y la píldora ---------- */
  const CSS = `
  .nx-orb-card{position:relative;margin:8px 10px 6px;border-radius:18px;overflow:hidden;flex:none;
    border:1px solid color-mix(in oklab,var(--nx-c1,#2dd4bf) 45%,transparent);
    background:radial-gradient(120% 90% at 20% 0%,#1b2a4a 0%,#0c1222 55%,#080b16 100%);
    box-shadow:0 0 0 1px #0006 inset,0 8px 26px -12px var(--nx-c1,#2dd4bf);transition:border-color .5s,box-shadow .5s;user-select:none;-webkit-app-region:no-drag}
  .nx-gl{position:absolute;inset:0;width:100%;height:100%;z-index:0;display:block;pointer-events:none}
  .nx-orb-card::after{content:"";position:absolute;inset:0;z-index:0;pointer-events:none;background:linear-gradient(180deg,transparent 45%,#060912cc 100%)}
  .nx-orb-stage{position:relative;z-index:1;display:grid;place-items:center;padding:12px 0 0;cursor:pointer}
  .nx-orb-ph{width:124px;height:118px}
  .nx-orb-label{position:relative;z-index:1;text-align:center;font-size:12.5px;font-weight:650;letter-spacing:.2px;
    color:color-mix(in oklab,var(--nx-c1,#2dd4bf) 70%,#fff);text-shadow:0 0 14px var(--nx-c1,#2dd4bf);padding:0 10px}
  .nx-orb-cap{position:relative;z-index:1;text-align:center;font-size:11px;color:#c9d3ea99;padding:2px 12px 0;height:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .nx-orb-ctl{position:relative;z-index:1;display:flex;justify-content:center;gap:8px;padding:8px 0 12px}
  .nx-orb-ctl button,.nx-orb-x{width:28px;height:28px;border-radius:9px;border:1px solid #ffffff1f;background:#ffffff0f;color:#dbe4f7;display:grid;place-items:center;cursor:pointer;transition:background .15s,color .15s,border-color .15s;padding:0}
  .nx-orb-ctl button:hover,.nx-orb-x:hover{background:#ffffff24}
  .nx-orb-ctl button.on{background:color-mix(in oklab,var(--nx-c1,#2dd4bf) 30%,transparent);border-color:var(--nx-c1,#2dd4bf);color:#fff}
  .nx-orb-ctl button.end:hover{background:#ef444455;border-color:#ef4444}
  .nx-orb-ctl button:disabled{opacity:.35;cursor:default}
  .nx-orb-x{position:absolute;z-index:2;top:8px;right:8px;width:24px;height:24px;border-radius:8px;opacity:.75}
  .nx-orb-j{position:absolute;z-index:2;top:8px;left:8px;height:22px;padding:0 8px;border-radius:11px;font-size:10.5px;font-weight:700;letter-spacing:.6px;border:1px solid #ffffff24;background:#ffffff0d;color:#c9d3eab3;cursor:pointer}
  .nx-orb-j.on{background:#3b82f640;border-color:#60a5fa;color:#fff}
  .nx-orb-card svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
  .nx-orb-card.mini{margin:6px auto;width:44px;border-radius:14px}
  .nx-orb-card.mini .nx-orb-stage{padding:4px 0}
  .nx-orb-card.mini .nx-orb-ph{width:40px;height:36px}
  .nx-orb-card.mini :is(.nx-orb-label,.nx-orb-cap,.nx-orb-ctl,.nx-orb-x,.nx-orb-j){display:none}
  .nx-live-pill{position:fixed;z-index:240;left:50%;bottom:16px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;height:36px;padding:0 6px 0 14px;border-radius:18px;background:#0d1322ee;
    border:1px solid color-mix(in oklab,var(--nx-c1,#2dd4bf) 50%,transparent);color:#e6edfb;font-size:12.5px;font-weight:650;box-shadow:0 10px 30px -10px #000c,0 0 22px -8px var(--nx-c1,#2dd4bf);backdrop-filter:blur(8px);animation:nx-pop .25s ease-out;-webkit-app-region:no-drag}
  .nx-live-pill i{width:8px;height:8px;border-radius:50%;background:var(--nx-c1,#2dd4bf);box-shadow:0 0 10px var(--nx-c1,#2dd4bf);animation:nx-blink 1.6s ease-in-out infinite}
  .nx-live-pill button{height:26px;padding:0 10px;border-radius:13px;border:1px solid #ffffff26;background:#ffffff12;color:#e6edfb;font-size:12px;font-weight:600;cursor:pointer;display:flex;align-items:center;gap:6px}
  .nx-live-pill button:hover{background:#ef444455;border-color:#ef4444}
  .nx-live-pill button b{width:8px;height:8px;border-radius:2px;border:1.5px solid currentColor;display:block}
  @keyframes nx-blink{50%{opacity:.35}}
  @keyframes nx-pop{from{opacity:0;transform:translate(-50%,10px)}}
  body:not(.nx-voice-full) .voice-screen{display:none!important}
  body.nx-dash-on .side-item.active:not(.nx-side-dash){background:none;border-color:transparent;font-weight:inherit;color:var(--text-2)}
  `;

  /* ---------- fondo animado (aurora + estrellas) ---------- */
  const BGFRAG = `
precision highp float;
uniform vec2 r;uniform float t,m;uniform vec3 a;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float v=0.,k=.5;for(int i=0;i<4;i++){v+=k*n(p);p=p*2.02+vec2(3.1,1.7);k*=.5;}return v;}
vec2 pt(vec2 c){return .5+.34*vec2(sin(t*.22+h(c)*6.283),cos(t*.19+h(c+3.3)*6.283));}
float tw(vec2 fc,float sz,float dens,float sp){vec2 c=floor(fc/sz);float st=h(c);return step(dens,st)*(.35+.65*sin(t*sp*(1.+st)+st*60.));}
void main(){
  vec2 fc=gl_FragCoord.xy;vec2 uv=fc/r.y;float ar=r.x/r.y;
  float tt=t*.018;vec2 p=uv*1.25;
  vec3 c=vec3(.026,.026,.038);
  vec3 teal=vec3(.04,.22,.24);
  if(m<.5){
    float w=fbm(p*1.3-vec2(tt,tt*.6));
    float f=fbm(p+vec2(tt,-tt*.8)+w*.95);
    float g=fbm(p*.85+vec2(-tt*1.3,tt)+w*.6+4.);
    c+=a*.26*smoothstep(.40,.92,f)*smoothstep(-.3,.9,uv.x/ar);
    c+=teal*.70*smoothstep(.48,.96,g)*smoothstep(1.1,.1,uv.y);
    c+=vec3(.20,.10,.30)*.36*smoothstep(.52,.95,fbm(p*.7-vec2(tt*.7,-tt)+9.))*uv.y;
    c+=tw(fc,2.,.9982,1.3)*.55;
  }else if(m<1.5){
    vec2 q=uv+vec2(sin(t*.07+uv.y*2.)*.25,cos(t*.06+uv.x*1.7)*.25);
    float f1=fbm(q*.9+tt*2.),f2=fbm(q*.8-tt*1.6+5.),f3=fbm(q*1.1+tt+11.);
    c=mix(c,a*.40,smoothstep(.30,.82,f1));
    c=mix(c,teal*1.25,smoothstep(.45,.9,f2)*.6);
    c+=vec3(.30,.07,.22)*.30*smoothstep(.5,.92,f3);
  }else if(m<2.5){
    c+=a*.13*smoothstep(.45,.95,fbm(p*.8+tt));
    c+=teal*.30*smoothstep(.5,.95,fbm(p*.6-tt+7.));
    for(int i=0;i<3;i++){float fi=float(i);c+=tw(fc+vec2(t*(1.5+fi*2.5),fi*31.),1.5+fi,.9965,.9)*(.95-fi*.27);}
  }else if(m<3.5){
    c+=a*.10*smoothstep(1.3,0.,length(uv-vec2(ar*.2,1.)));
    vec2 g=uv*6.5+vec2(t*.015,t*.008);vec2 id=floor(g),f=fract(g);
    vec2 a0=pt(id)-f;float dmin=9.;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec2 o=vec2(float(i),float(j));vec2 q=o+pt(id+o)-f;
      dmin=min(dmin,length(q));
      vec2 ba=q-a0;float l2=dot(ba,ba);
      if(l2>.0001){float hh=clamp(dot(-a0,ba)/l2,0.,1.);float ld=length(-a0-ba*hh);c+=mix(a,vec3(.5,.8,.9),.35)*.20*smoothstep(.014,0.,ld)*smoothstep(1.3,.45,sqrt(l2));}
    }
    c+=vec3(.9)*smoothstep(.05,.012,dmin)*.6+a*.35*smoothstep(.16,0.,dmin);
  }else if(m<4.5){
    c+=a*.07*smoothstep(1.,0.,uv.y);
    for(int i=0;i<5;i++){float fi=float(i);
      float y=.10+.11*fi+.055*sin(uv.x*(1.8+fi*.7)+t*(.22+.06*fi)+fi*1.7)+.02*sin(uv.x*6.5-t*.35+fi*2.3);
      float dd=uv.y-y;vec3 wc=mix(a,vec3(.10,.62,.62),fi/4.);
      c+=wc*(.085*smoothstep(0.,-.4,dd)*step(dd,0.)+.55*smoothstep(.0055,0.,abs(dd)))*(.95-.14*fi);}
  }else if(m<5.5){
    vec2 q=uv*1.9;
    vec2 w=vec2(fbm(q+vec2(tt*2.,-tt*1.4)),fbm(q+vec2(5.2-tt*1.2,1.3+tt*2.)));
    float f=fbm(q*1.2+w*1.7+vec2(-tt*2.,tt));
    float cl=smoothstep(.40,.86,f);
    c=mix(vec3(.018,.03,.07),vec3(.05,.10,.21),smoothstep(.2,.72,f));
    c=mix(c,vec3(.50,.60,.80),cl*cl*.42);
    c+=a*.10*smoothstep(.3,.8,fbm(q*.8-w));
    c+=tw(fc,2.,.9985,1.1)*.4;
  }else if(m>6.5){
    if(m<7.5){
      /* lluvia digital */
      float cw=7.;vec2 cc=floor(fc/cw);float sp=.35+h(vec2(cc.x,1.))*.9;
      float y=fract((fc.y/r.y)+t*sp*.12+h(vec2(cc.x,7.)));
      float tr=pow(y,7.);float gl=step(.42,h(cc+floor(t*3.*sp)));
      vec2 f=fract(fc/cw);float px=step(.18,f.x)*step(f.x,.82)*step(.12,f.y)*step(f.y,.88);
      c+=mix(a,vec3(.25,.95,.65),.55)*tr*gl*px*.9+vec3(.8,1.,.9)*smoothstep(.985,1.,y)*gl*px*.6;
      c+=a*.06*smoothstep(1.,0.,uv.y);
    }else if(m<8.5){
      /* túnel */
      vec2 q=uv-vec2(ar*.5,.5);float rr=length(q),an=atan(q.y,q.x);
      float z=.35/max(rr,.02)+t*.35;float u=an/6.2832*12.;
      float ln=max(smoothstep(.06,0.,abs(fract(u)-.5)-.44),smoothstep(.08,0.,abs(fract(z)-.5)-.42));
      c+=mix(a,vec3(.2,.8,.9),.5+.5*sin(z*.7))*ln*.55*smoothstep(0.,.45,rr);
      c+=a*.35*smoothstep(.25,0.,rr);
    }else if(m<9.5){
      /* plasma */
      vec2 q=uv*2.2;float v=sin(q.x*1.3+t*.25)+sin(q.y*1.7-t*.21)+sin((q.x+q.y)*1.1+t*.17)+sin(length(q-vec2(ar,1.))*2.4-t*.3);
      c=mix(vec3(.02,.02,.05),mix(a,vec3(.08,.55,.6),.5+.5*sin(v*1.4)),.32+.16*sin(v*2.1+t*.2));
    }else if(m<10.5){
      /* panal hexagonal */
      vec2 q=uv*9.;vec2 s=vec2(1.,1.732);vec2 ha=mod(q,s)-s*.5,hb=mod(q-s*.5,s)-s*.5;
      vec2 g=dot(ha,ha)<dot(hb,hb)?ha:hb;vec2 id=q-g;
      vec2 ag=abs(g);float e=.5-max(dot(ag,normalize(vec2(1.,1.732))),ag.x);
      float pulse=.5+.5*sin(t*.8+h(floor(id*2.))*6.28+length(id)*.25);
      c+=a*.10*pulse+mix(a,vec3(.3,.85,.9),.4)*smoothstep(.04,0.,e)*.45*(.35+.65*pulse);
    }else if(m<11.5){
      /* luciérnagas */
      c+=vec3(.01,.03,.03)+a*.05*smoothstep(1.2,0.,uv.y);
      for(int i=0;i<28;i++){float fi=float(i);
        vec2 pp=vec2(h(vec2(fi,1.))*ar+.12*sin(t*(.15+h(vec2(fi,2.))*.2)+fi),fract(h(vec2(fi,3.))+t*.012*(1.+h(vec2(fi,5.))))+.06*cos(t*.2+fi));
        float d=length(uv-pp);float bl=.5+.5*sin(t*(1.+h(vec2(fi,4.))*2.)+fi*3.);
        c+=mix(vec3(.9,.8,.3),a,step(.6,h(vec2(fi,6.))))*(.0009/(d*d+.0006))*bl*.18;}
    }else{
      /* galaxia en espiral */
      vec2 q=uv-vec2(ar*.5,.5);float rr=length(q),an=atan(q.y,q.x);
      float arm=sin(an*2.-log(rr+.001)*5.+t*.12);
      float d=smoothstep(.2,1.,arm)*exp(-rr*3.2);
      c+=mix(a,vec3(.6,.75,1.),.35)*d*.9+vec3(1.,.9,.8)*.45*exp(-rr*14.);
      c+=tw(fc,2.,.998,1.)*.45*(.3+d*2.);
      c+=vec3(.25,.07,.25)*.25*smoothstep(.4,.9,fbm(q*3.+an*.2+tt));
    }
  }else{
    float hz=.46;
    if(uv.y<hz){
      float z=hz/(hz-uv.y);float x=(uv.x-ar*.5)*z;
      float gx=abs(fract(x*1.1)-.5),gz=abs(fract(z*.55+t*.22)-.5);
      float lw=.012*z+.004;
      float ln=max(smoothstep(lw,0.,gx),smoothstep(lw*.8,0.,gz));
      c+=mix(a,vec3(.2,.8,.9),.25)*ln*.62*exp(-z*.16);
      c+=a*.20*exp(-(hz-uv.y)*9.);
    }else{
      c+=a*.34*exp(-(uv.y-hz)*5.5);
      c+=vec3(.30,.07,.22)*.22*exp(-(uv.y-hz)*2.2);
      c+=tw(fc,2.,.998,1.2)*.5*smoothstep(hz,hz+.25,uv.y);
    }
  }
  c*=1.-.35*length(uv-vec2(ar*.5,.5));
  gl_FragColor=vec4(c,1.);
}`;
  const BGS = [['aurora', 'Aurora'], ['fluid', 'Fluido'], ['stars', 'Estrellas'], ['constellation', 'Constelación'], ['waves', 'Olas'], ['nebula', 'Nebulosa'], ['grid', 'Rejilla'], ['matrix', 'Lluvia digital'], ['tunnel', 'Túnel'], ['plasma', 'Plasma'], ['hex', 'Panal'], ['fireflies', 'Luciérnagas'], ['galaxy', 'Galaxia'], ['none', 'Ninguno']];
  let bgMedia = null, bgMediaUrl = ''; let bgCv = null, BG = null, bgCol = [0.48, 0.29, 0.88], bgAt = 0, bgMode = -1;
  function drawBg() {
    if (!BG) return;
    if (Date.now() - bgAt > 700) {
      bgAt = Date.now();
      const de = document.documentElement, st = store();
      const m = /^#([0-9a-f]{6})$/i.exec(getComputedStyle(de).getPropertyValue('--accent').trim());
      if (m) bgCol = rgb('#' + m[1]);
      // La primera vez con la interfaz nueva se activa un fondo; después manda el ajuste "Fondo animado".
      if (st?.settings) { let first = false; try { first = !localStorage.getItem('nexo.nxBgInit'); if (first) localStorage.setItem('nexo.nxBgInit', '1'); } catch {} if (first && (st.settings.background || 'none') === 'none') safe(() => st.saveSettings({ background: 'aurora' })); }
      const id = st?.settings?.background || 'none';
      bgMode = de.dataset.theme === 'light' || de.dataset.hacker === '1' ? -1 : BGS.findIndex(b => b[0] === id && id !== 'none');
      bgCv.style.display = bgMode < 0 ? 'none' : '';
      const cu = id === 'custom' && de.dataset.hacker !== '1' ? st?.settings?.backgroundCustom : null;
      const customOn = !!(cu && cu.url);
      if (customOn) {
        if (bgMediaUrl !== cu.url) {
          bgMediaUrl = cu.url; bgMedia?.remove();
          bgMedia = document.createElement(cu.kind === 'video' ? 'video' : 'img'); bgMedia.className = 'nx-bg-media';
          if (cu.kind === 'video') { bgMedia.autoplay = true; bgMedia.loop = true; bgMedia.muted = true; bgMedia.playsInline = true; }
          bgMedia.src = cu.url; document.body.insertBefore(bgMedia, document.body.firstChild);
          if (cu.kind === 'video') bgMedia.play?.().catch(() => {});
        }
      } else if (bgMedia) { bgMedia.remove(); bgMedia = null; bgMediaUrl = ''; }
      de.classList.toggle('nx-bg-on', bgMode >= 0 || customOn);
      if (dash) { dash.querySelector('[data-bgcustom=pick]')?.classList.toggle('on', customOn); const cl = dash.querySelector('[data-bgcustom=clear]'); if (cl) cl.hidden = !customOn; }
      if (dash) dash.querySelectorAll('[data-bg]').forEach(b => b.classList.toggle('on', b.dataset.bg === id));
    }
    if (bgMode < 0) return;
    const w = Math.max(2, Math.round(innerWidth * 0.5)), hh = Math.max(2, Math.round(innerHeight * 0.5));
    if (bgCv.width !== w || bgCv.height !== hh) { bgCv.width = w; bgCv.height = hh; }
    const { gl, U } = BG;
    gl.viewport(0, 0, w, hh);
    gl.uniform2f(U.r, w, hh); gl.uniform1f(U.t, S.t); gl.uniform1f(U.m, bgMode); gl.uniform3fv(U.a, bgCol);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* ---------- piezas de la interfaz ---------- */
  let card, cv, cx, label, cap, bPause, bVol, bEnd, bJ, pill, pillTxt;
  let botsBtn, botsPage, bpTab = 'bots', recId = null, chatsBtn, dashBtn, crumb, top, tChat, tVoice, tModel, dash, banner, bcv, bcx, route, meter, hero, chatbar, chatsPanel, chatsInline; const LV = new Array(48).fill(0);

  function build() {
    document.head.appendChild(el('style', null, CSS));
    bgCv = el('canvas', 'nx-bg'); document.body.insertBefore(bgCv, document.body.firstChild);
    BG = mkGL(bgCv, BGFRAG, ['r', 't', 'm', 'a'], false);
    if (!BG) bgCv.remove();

    // Orbe de la barra lateral
    card = el('div', 'nx-orb-card', `<canvas class="nx-gl"></canvas>
      <button class="nx-orb-j" title="Modo NAVY (manos libres): responde solo cuando dices la palabra de activación">NAVY</button>
      <button class="nx-orb-x" title="Ver a pantalla completa">${I.full}</button>
      <div class="nx-orb-stage" title="Hablar con Nexo"><div class="nx-orb-ph"></div></div>
      <div class="nx-orb-label"></div><div class="nx-orb-cap"></div>
      <div class="nx-orb-ctl">
        <button data-a="vol" title="Callar la respuesta">${I.vol}</button>
        <button data-a="pause" title="Pausar el micrófono">${I.pause}</button>
        <button data-a="end" class="end" title="Terminar">${I.stop}</button>
      </div>`);
    cv = makeOrb($('canvas', card)); cx = $('.nx-orb-ph', card); addFxBtn(card);
    setTimeout(() => { const v = store()?.settings?.voice; if (v && /^jarvis$/i.test(v.wakeWord || '')) saveVoice({ wakeWord: 'Navy' }); }, 1500);
    label = $('.nx-orb-label', card); cap = $('.nx-orb-cap', card);
    bVol = $('[data-a=vol]', card); bPause = $('[data-a=pause]', card); bEnd = $('[data-a=end]', card); bJ = $('.nx-orb-j', card);
    $('.nx-orb-stage', card).onclick = () => { if (S.mode === 'off') startVoice(); else if (S.status === 'speaking') interrupt(); else if (S.paused) setPaused(false); };
    bJ.onclick = () => { setPaused(false); if (S.mode === 'jarvis') voiceEvt('jarvis-toggle'); else ensureStt().then(ok => { if (ok) voiceEvt('jarvis-toggle'); }); };
    $('.nx-orb-x', card).onclick = () => {
      if (S.mode !== 'conversation') { if (S.mode !== 'off') voiceEvt('conversation'); else startVoice(); document.body.classList.add('nx-voice-full'); }
      else document.body.classList.toggle('nx-voice-full');
    };
    bVol.onclick = interrupt; bPause.onclick = () => setPaused(!S.paused); bEnd.onclick = endVoice;

    pill = el('div', 'nx-live-pill', '<i></i><span></span><button title="Terminar la conversación por voz"><b></b>Terminar</button>');
    pillTxt = $('span', pill); $('button', pill).onclick = endVoice;

    // Entrada "Dashboard" de la barra lateral
    dashBtn = el('button', 'side-item nx-side-dash', `${I.grid}<span class="side-label">Dashboard</span>`);
    dashBtn.dataset.nxSec = 'ESPACIO';
    dashBtn.onclick = () => showDash(true);
    chatsBtn = el('button', 'side-item nx-side-dash nx-side-chats', `${I.search}<span class="side-label">Buscar chats</span>`);
    chatsBtn.onclick = () => showChats(true);
    buildChatsPage();
    botsBtn = el('button', 'side-item nx-side-dash nx-side-bots', `${I.bot}<span class="side-label">Bots</span>`);
    botsBtn.onclick = () => showBotsPage(true);
    buildBotsPage();

    // Barra superior
    crumb = el('div', 'nx-crumb no-drag', '<b>Shadow Nexo</b><span>/</span><em></em><i></i>');
    top = el('div', 'nx-top no-drag', `<button data-t="chat">${I.chat}Chat</button><button data-t="voice">${I.wave}Voz</button><button data-t="model" class="nx-model"></button>`);
    tChat = $('[data-t=chat]', top); tVoice = $('[data-t=voice]', top); tModel = $('[data-t=model]', top);
    tChat.onclick = () => { showDash(false); safe(() => store().setView('chat')); };
    tVoice.onclick = () => { if (S.mode === 'off') { showDash(false); safe(() => store().setView('chat')); startVoice(); } else endVoice(); };
    tModel.onclick = () => { showDash(false); safe(() => store().setView('models')); };

    buildDash();
    buildBanner();
    buildChat();
    route = el('div', 'nx-route', `<span class="nd">${I.user}</span><span class="ln"></span><span class="nd m"></span><span class="tx"></span><span class="sp"></span><button data-r="more" title="Mostrar u ocultar permisos, herramientas, carpeta, agente y pensamiento">${I.opts}<span>Opciones</span></button><button data-r="voice" title="Conversación por voz">${I.wave}<span></span></button>`);
    try { document.body.classList.toggle('nx-comp-more', localStorage.getItem('nexo.nxCompMore') === '1'); } catch {}
    $('[data-r=more]', route).onclick = e => { const on = document.body.classList.toggle('nx-comp-more'); e.currentTarget.classList.toggle('on', on); try { localStorage.setItem('nexo.nxCompMore', on ? '1' : '0'); } catch {} };
    $('[data-r=more]', route).classList.toggle('on', document.body.classList.contains('nx-comp-more'));
    $('[data-r=voice]', route).onclick = () => { if (S.mode === 'off') startVoice(); else endVoice(); };

    // Cualquier navegación normal de la app cierra el dashboard.
    document.addEventListener('click', e => {
      const t = e.target.closest?.('.side-item,.side-new,.chat-item,.search-trigger,.side-user');
      if (t && t !== dashBtn && t !== chatsBtn && t !== botsBtn && !t.classList.contains('side-user')) { showDash(false); showChats(false); showBotsPage(false); return; }
      // Opciones de menús emergentes (Ajustes, etc.) también navegan aunque la vista no cambie.
      const m = e.target.closest?.('[role=menu] button,[role=menuitem],[class*=menu] button,[class*=pop] button');
      if (m && !m.closest('.nx-dash,.nx-cpage,.nx-bpage,.nx-top')) { showDash(false); showChats(false); showBotsPage(false); }
    }, true);
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && (e.key === ',' || e.key === 'k')) { if (e.key === ',') { showDash(false); showChats(false); } }
    }, true);
  }

  function showDash(v) {
    if (v) showChats(false);
    S.dash = v;
    document.body.classList.toggle('nx-dash-on', v);
    if (v) { refreshDash(true); pollLive(); }
  }

  /* ---------- página "Buscar chats" ---------- */
  let chatsPage, cpSig = '';
  function showChats(v) {
    if (v && S.dash) showDash(false);
    S.cpage = !!v;
    document.body.classList.toggle('nx-cpage-on', S.cpage);
    if (v) { cpSig = ''; refreshChatsPage(); mount(); setTimeout(() => $('input', chatsPage)?.focus(), 30); }
    else mount();
  }
  function buildChatsPage() {
    chatsPage = el('div', 'nx-dash nx-cpage', `<div class="nx-dash-in">
      <div class="nx-h"><small>Todas tus conversaciones</small><h1>Buscar chats</h1></div>
      <div class="nx-card nx-cp-bar">${I.search}<input placeholder="Escribe para buscar por título o por lo que se habló…" spellcheck="false">
        <select data-cs="sort"><option value="new">Más recientes</option><option value="old">Más antiguos</option><option value="az">A → Z</option></select>
        <button data-cs="new">${I.plus}Nuevo chat</button></div>
      <div class="nx-cp-count"></div>
      <div class="nx-card"><div class="nx-list nx-cp-list"></div></div></div>`);
    const inp = $('input', chatsPage);
    inp.oninput = () => { cpSig = ''; refreshChatsPage(); };
    inp.onkeydown = e => { if (e.key === 'Escape') { if (inp.value) { inp.value = ''; cpSig = ''; refreshChatsPage(); } else showChats(false); } if (e.key === 'Enter') $('.nx-cp-list [data-chat]', chatsPage)?.click(); };
    $('select', chatsPage).onchange = () => { cpSig = ''; refreshChatsPage(); };
    chatsPage.addEventListener('click', e => {
      const st = store(); if (!st) return;
      const del = e.target.closest('[data-del]')?.dataset.del;
      if (del) {
        e.stopPropagation();
        const c = (st.chats || []).find(x => x.id === del);
        if (confirm('¿Eliminar el chat "' + (c?.title || 'sin título') + '"? No se puede deshacer.')) { safe(() => st.deleteChat(del)); cpSig = ''; setTimeout(refreshChatsPage, 150); }
        return;
      }
      if (e.target.closest('[data-cs=new]')) { showChats(false); safe(() => st.openChat(null)); return; }
      const id = e.target.closest('[data-chat]')?.dataset.chat;
      if (id) { showChats(false); safe(() => { st.setView?.('chat'); st.openChat(id); }); }
    });
  }
  // Texto de los mensajes si el chat los trae cargados (para buscar dentro de la conversación).
  function chatText(c) {
    const ms = c.messages || c.msgs || [];
    if (!Array.isArray(ms) || !ms.length) return '';
    return ms.map(m => typeof m.content === 'string' ? m.content : Array.isArray(m.content) ? m.content.map(p => p?.text || '').join(' ') : (m.text || '')).join('\n');
  }
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function refreshChatsPage() {
    const st = store(); if (!st || !chatsPage) return;
    const q = norm($('input', chatsPage).value.trim()), sort = $('select', chatsPage).value;
    const chats = st.chats || [], run = st.running instanceof Set ? [...st.running] : [];
    const sig = JSON.stringify([q, sort, chats.length, chats.slice(0, 400).map(c => [c.id, c.title, c.updatedAt || c.updated]), run]);
    if (sig === cpSig) return; cpSig = sig;
    const when = c => new Date(c.updatedAt || c.updated || c.createdAt || 0).getTime() || 0;
    const words = q.split(/\s+/).filter(Boolean);
    let list = chats.map(c => {
      if (!words.length) return { c, snip: '' };
      const ti = norm(c.title), body = chatText(c), nb = norm(body);
      if (!words.every(w => ti.includes(w) || nb.includes(w))) return null;
      let snip = '';
      if (!words.every(w => ti.includes(w)) && body) { const i = nb.indexOf(words.find(w => nb.includes(w))); snip = (i > 40 ? '…' : '') + body.slice(Math.max(0, i - 40), i + 90).replace(/\s+/g, ' ') + '…'; }
      return { c, snip };
    }).filter(Boolean);
    list.sort((x, y) => sort === 'az' ? String(x.c.title || '').localeCompare(String(y.c.title || ''), 'es') : sort === 'old' ? when(x.c) - when(y.c) : when(y.c) - when(x.c));
    const mark = s => { let h = esc(s); for (const w of words) { const rx = new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'); h = h.replace(rx, '<mark>$1</mark>'); } return h; };
    $('.nx-cp-count', chatsPage).textContent = words.length ? `${list.length} de ${chats.length} chats coinciden` : `${chats.length} chat${chats.length === 1 ? '' : 's'} guardado${chats.length === 1 ? '' : 's'}`;
    $('.nx-cp-list', chatsPage).innerHTML = list.length
      ? list.slice(0, 500).map(({ c, snip }) => `<button data-chat="${esc(c.id)}" class="${c.id === st.currentChatId ? 'on' : ''}">${I.chat}<span><b>${mark(c.title || 'Chat sin título')}</b>${snip ? `<small>${mark(snip)}</small>` : ''}</span>${run.includes(c.id) ? '<em></em>' : `<time>${ago(c.updatedAt || c.updated || c.createdAt)}</time>`}<i data-del="${esc(c.id)}" title="Eliminar">${I.trash}</i></button>`).join('')
      : `<div class="nx-empty">${words.length ? 'Nada coincide con tu búsqueda.' : 'Aún no hay conversaciones.'}</div>`;
    if (chatsInline) $('.ls', chatsInline).innerHTML = $('.ls', chatsPanel).innerHTML;
  }


  /* ---------- Bots (réplica de Grok Bot): compañeros con conversación propia, memoria, rutinas y grupos ---------- */
  // Fuentes: docs.x.ai/grok-bot/overview · docs.x.ai/grok-bot/skills-routines-and-automations · x.ai/news/introducing-grok-bot
  const BOT_ST = { idle: ['Disponible', '#a1a1aa'], working: ['Trabajando', '#22c55e'], waiting: ['Esperando tu respuesta', '#f59e0b'] };
  const RUN_ST = { running: ['En curso', '#60a5fa'], succeeded: ['Correcta', '#22c55e'], failed: ['Fallida', '#ef4444'] };
  const TRIG_TXT = { schedule: 'horario', webhook: 'webhook', message: 'mensaje', file: 'archivo nuevo', test: 'prueba', manual: 'manual' };
  const DAY_N = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
  let BOTS = [], botsAt = 0, botsBusy = false, bpSig = '', bdBot = null, bdTab = 'details', sideBots = null, botBar = null, bbSig = '', teachSeen = '';
  const toast = (t, k = 'info', ms) => safe(() => store()?.toast?.(t, k, ms));
  const errToast = e => toast(String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 'error', 7000);
  const ago2 = t => { if (!t) return ''; const s = (Date.now() - t) / 1000; return s < 60 ? 'ahora' : s < 3600 ? `hace ${Math.floor(s / 60)} min` : s < 86400 ? `hace ${Math.floor(s / 3600)} h` : new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }); };
  const pic = (b, size = 40) => {
    const p = b?.picture || {}, c = p.color || '#7a4be0';
    return p.image ? `<span class="nx-bav" style="--s:${size}px;background-image:url('${esc(p.image)}')"></span>`
      : `<span class="nx-bav" style="--s:${size}px;background:${esc(c)}">${esc(p.emoji || b?.avatar || '🤖')}</span>`;
  };
  const dot = b => { const s = BOT_ST[b?.status] || BOT_ST.idle; return `<i class="nx-bdot ${esc(b?.status || 'idle')}" style="--c:${s[1]}" title="${s[0]}"></i>`; };

  async function loadBots(force) {
    if (botsBusy || (!force && Date.now() - botsAt < 2500)) return BOTS;
    botsBusy = true;
    try { BOTS = (await call('bots.list')) || []; botsAt = Date.now(); } catch { } finally { botsBusy = false; }
    return BOTS;
  }
  const botById = id => BOTS.find(b => b.id === id);

  async function openBotChat(id) {
    try {
      const chatId = await call('bots.chat', id);
      showBotsPage(false);
      const st = store(); await st?.refreshChats?.(); await st?.openChat?.(chatId); st?.setView?.('chat');
    } catch (e) { errToast(e); }
  }
  async function openChatId(chatId) { const st = store(); showBotsPage(false); await st?.refreshChats?.(); await st?.openChat?.(chatId); st?.setView?.('chat'); }

  /* ----- formulario propio (Electron no admite prompt()) ----- */
  function nxForm({ title, sub = '', fields = [], ok = 'Aceptar', cancel = 'Cancelar', danger = false, wide = false, extra = null } = {}) {
    return new Promise(resolve => {
      const ov = el('div', 'nx-modal-ov');
      const f = el('form', 'nx-modal' + (wide ? ' wide' : ''));
      f.innerHTML = `<h3>${esc(title || '')}</h3>${sub ? `<p class="sub">${sub}</p>` : ''}<div class="nx-mf"></div><div class="nx-mbtns">${extra ? `<button type="button" data-x="extra" class="ghost">${esc(extra.label)}</button><span style="flex:1"></span>` : ''}${cancel ? `<button type="button" data-x="cancel" class="ghost">${esc(cancel)}</button>` : ''}<button type="submit" class="${danger ? 'danger' : 'primary'}">${esc(ok)}</button></div>`;
      const box = $('.nx-mf', f);
      for (const fd of fields) {
        const w = el('label', 'nx-fld' + (fd.type === 'checkbox' ? ' chk' : '') + (fd.cls ? ' ' + fd.cls : ''));
        if (fd.showIf) w.dataset.showIf = fd.showIf;
        const id = 'f_' + fd.name;
        let inp = '';
        if (fd.type === 'textarea') inp = `<textarea name="${fd.name}" rows="${fd.rows || 4}" placeholder="${esc(fd.placeholder || '')}" ${fd.required ? 'required' : ''}>${esc(fd.value ?? '')}</textarea>`;
        else if (fd.type === 'select') inp = `<select name="${fd.name}">${(fd.options || []).map(o => `<option value="${esc(o[0])}" ${String(o[0]) === String(fd.value ?? '') ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
        else if (fd.type === 'checkbox') inp = `<input type="checkbox" name="${fd.name}" ${fd.value ? 'checked' : ''}>`;
        else if (fd.type === 'html') inp = fd.html || '';
        else if (fd.type === 'checks') inp = `<div class="nx-gpick">${(fd.options || []).map(o => `<label><input type="checkbox" name="${fd.name}" value="${esc(o[0])}" ${(fd.value || []).includes(o[0]) ? 'checked' : ''}>${o[1]}</label>`).join('')}</div>`;
        else if (fd.type === 'days') inp = `<span class="nx-days">${DAY_N.map((d, i) => `<label><input type="checkbox" name="${fd.name}" value="${i}" ${(fd.value || []).includes(i) ? 'checked' : ''}><b>${d}</b></label>`).join('')}</span>`;
        else if (fd.type === 'picker') inp = `<span class="nx-pick" data-name="${fd.name}">${(fd.options || []).map(o => `<button type="button" data-v="${esc(o)}" class="${o === fd.value ? 'on' : ''}" ${fd.color ? `style="background:${esc(o)}"` : ''}>${fd.color ? '' : esc(o)}</button>`).join('')}<input type="hidden" name="${fd.name}" value="${esc(fd.value || '')}"></span>`;
        else inp = `<input type="${fd.type || 'text'}" name="${fd.name}" value="${esc(fd.value ?? '')}" placeholder="${esc(fd.placeholder || '')}" ${fd.required ? 'required' : ''} ${fd.min !== undefined ? `min="${fd.min}"` : ''} autocomplete="off" spellcheck="false">`;
        w.innerHTML = fd.type === 'checkbox' ? `${inp}<span>${esc(fd.label || '')}${fd.hint ? `<small>${fd.hint}</small>` : ''}</span>` : `${fd.label ? `<span class="lb">${esc(fd.label)}</span>` : ''}${inp}${fd.hint ? `<small>${fd.hint}</small>` : ''}`;
        w.htmlFor = id;
        box.appendChild(w);
      }
      const values = () => {
        const o = {};
        for (const fd of fields) {
          if (fd.type === 'html') continue;
          if (fd.type === 'checkbox') o[fd.name] = !!f.elements[fd.name]?.checked;
          else if (fd.type === 'days') o[fd.name] = [...f.querySelectorAll(`input[name="${fd.name}"]:checked`)].map(x => +x.value);
          else if (fd.type === 'checks') o[fd.name] = [...f.querySelectorAll(`input[name="${fd.name}"]:checked`)].map(x => x.value);
          else o[fd.name] = f.elements[fd.name]?.value ?? '';
        }
        return o;
      };
      const vis = () => { const v = values(); for (const w of f.querySelectorAll('[data-show-if]')) { const [k, vals] = w.dataset.showIf.split('='); w.hidden = !vals.split('|').includes(String(v[k])); } };
      f.addEventListener('change', vis); f.addEventListener('input', e => { if (e.target.tagName === 'SELECT') vis(); });
      f.addEventListener('click', e => {
        const pb = e.target.closest('.nx-pick button');
        if (pb) { const p = pb.parentElement; $('.on', p)?.classList.remove('on'); pb.classList.add('on'); $('input', p).value = pb.dataset.v; f.dispatchEvent(new Event('change')); }
      });
      const close = v => { ov.remove(); document.removeEventListener('keydown', key, true); resolve(v); };
      const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(null); } };
      document.addEventListener('keydown', key, true);
      f.onsubmit = e => { e.preventDefault(); for (const fd of fields) if (fd.required && !String(values()[fd.name] ?? '').trim() && !(f.querySelector(`[name="${fd.name}"]`)?.closest('[hidden]'))) { f.querySelector(`[name="${fd.name}"]`)?.focus(); return; } close(values()); };
      $('[data-x=cancel]', f)?.addEventListener('click', () => close(null));
      $('[data-x=extra]', f)?.addEventListener('click', () => { const r = extra.onClick?.(values(), f); if (r !== false) close({ ...values(), _extra: true }); });
      ov.addEventListener('mousedown', e => { if (e.target === ov) close(null); });
      ov.appendChild(f); document.body.appendChild(ov); vis();
      setTimeout(() => f.querySelector('input:not([type=hidden]):not([type=checkbox]),textarea,select')?.focus(), 30);
    });
  }
  const nxConfirm = (title, sub, ok = 'Eliminar') => nxForm({ title, sub, ok, danger: true }).then(v => !!v);

  /* ----- página Bots ----- */
  function showBotsPage(v) {
    if (v) { showDash(false); showChats(false); }
    S.bpage = !!v;
    document.body.classList.toggle('nx-bpage-on', S.bpage);
    if (v) { bpSig = ''; refreshBotsPage(true); }
    mount();
  }

  function buildBotsPage() {
    botsPage = el('div', 'nx-dash nx-bpage', `<div class="nx-dash-in">
      <div class="nx-h nx-bp-h"><div><small>Compañeros de trabajo con su propia conversación, memoria y rutinas</small><h1>Bots</h1></div>
        <div class="nx-bp-acts"><button data-a="import" class="ghost" title="Importar una plantilla de bot (.json)">${I.down}Importar</button><button data-a="group" class="ghost">${I.chat}Nuevo chat de grupo</button><button data-a="new" class="primary">${I.plus}Nuevo Bot</button></div></div>
      <div class="nx-bp-tabs"><button class="nx-bp-tab on" data-tab="bots">${I.bot}Bots</button><button class="nx-bp-tab" data-tab="messaging">${I.chat}Mensajería</button></div>
      <div class="nx-bp-content"></div></div>`);
    botsPage.addEventListener('click', onBotsClick);
    botsPage.addEventListener('change', async e => {
      const t = e.target.closest('[data-rt-toggle]');
      if (t) { try { await call('routines.setEnabled', t.dataset.rtToggle, t.checked); bpSig = ''; refreshBotsPage(true); } catch (err) { errToast(err); } }
    });
  }

  async function onBotsClick(e) {
    const q = s => e.target.closest(s);
    const tab = q('.nx-bp-tab');
    if (tab) { $('.nx-bp-tab.on', botsPage)?.classList.remove('on'); tab.classList.add('on'); bpTab = tab.dataset.tab; bpSig = ''; refreshBotsPage(true); return; }
    if (q('[data-a=new]')) return newBot();
    if (q('[data-a=group]')) return newGroup();
    if (q('[data-a=import]')) { try { const r = await call('bots.import'); if (r) { toast(`Bot «${r.bot.name}» importado${r.routines ? ` con ${r.routines} rutinas (en pausa)` : ''}.`, 'success'); bpSig = ''; refreshBotsPage(true); } } catch (err) { errToast(err); } return; }
    if (q('[data-a=add-channel]')) return channelForm();
    const d = q('[data-details]'); if (d) { e.stopPropagation(); return openDetails(d.dataset.details); }
    const g = q('[data-group]'); if (g) return openChatId(g.dataset.group);
    const ch = q('[data-ch-edit]'); if (ch) return channelForm(ch.dataset.chEdit);
    const tg = q('[data-ch-toggle]'); if (tg) { try { const on = tg.dataset.on === '1'; await call(on ? 'messaging.stop' : 'messaging.start', tg.dataset.chToggle); toast(on ? 'Canal detenido' : 'Canal iniciado', on ? 'info' : 'success'); } catch (err) { errToast(err); } bpSig = ''; refreshBotsPage(true); return; }
    const dc = q('[data-ch-del]'); if (dc) { if (await nxConfirm('¿Eliminar este canal?', 'Dejará de recibir mensajes. Los chats que ya tuvo se conservan.')) { await call('messaging.delete', dc.dataset.chDel).catch(errToast); bpSig = ''; refreshBotsPage(true); } return; }
    const cp = q('[data-copy]'); if (cp) { navigator.clipboard?.writeText(cp.dataset.copy); toast('Copiado', 'success', 1500); return; }
    const card = q('[data-bot]'); if (card) return openBotChat(card.dataset.bot);
  }

  async function newBot() {
    const pics = await call('bots.pictures').catch(() => ({ colors: ['#7a4be0'], emojis: ['🤖'] }));
    const n = BOTS.length;
    const v = await nxForm({
      title: 'Nuevo Bot', sub: 'Solo hace falta el nombre. Después explícale su trabajo en su chat: lo recordará.',
      fields: [
        { name: 'name', label: 'Nombre', required: true, placeholder: 'p. ej. Lucía' },
        { name: 'emoji', label: 'Foto', type: 'picker', options: pics.emojis, value: pics.emojis[n % pics.emojis.length] },
        { name: 'color', label: 'Color', type: 'picker', color: true, options: pics.colors, value: pics.colors[n % pics.colors.length] },
        { name: 'label', label: 'Etiqueta (opcional)', placeholder: 'p. ej. Investigación, Ventas…' },
        { name: 'job', label: 'Su trabajo (opcional)', type: 'textarea', rows: 3, placeholder: 'p. ej. Cada mañana revisa las noticias de IA y me deja un resumen de 5 puntos.' }
      ], ok: 'Crear y abrir chat'
    });
    if (!v) return;
    try {
      const b = await call('bots.create', { name: v.name, picture: { emoji: v.emoji, color: v.color }, label: v.label, instructions: v.job });
      toast(`Bot «${b.name}» creado`, 'success');
      botsAt = 0; await openBotChat(b.id);
    } catch (err) { errToast(err); }
  }

  async function newGroup(pre = []) {
    await loadBots(true);
    if (BOTS.length < 2) { toast('Necesitas al menos 2 bots para un chat de grupo.', 'info'); return; }
    const v = await nxForm({
      title: 'Nuevo chat de grupo', sub: 'Elige de 2 a 6 bots. En el grupo responde el bot al que le toca, o los que menciones con @nombre (o @todos).',
      fields: [{ name: 'title', label: 'Nombre del grupo (opcional)', placeholder: 'p. ej. Equipo de lanzamiento' },
        { name: 'bots', label: 'Bots', type: 'checks', value: pre, options: BOTS.map(b => [b.id, `${pic(b, 26)}<b>${esc(b.name)}</b>`]) }],
      ok: 'Crear grupo'
    });
    if (!v) return;
    try { const g = await call('bots.group', { botIds: v.bots, title: v.title }); await openChatId(g.id); } catch (err) { errToast(err); }
  }

  async function refreshBotsPage(force) {
    if (!botsPage || !S.bpage) return;
    await loadBots(force);
    const cnt = $('.nx-bp-content', botsPage);
    if (bpTab === 'messaging') return refreshMessaging(cnt, force);
    const groups = (await call('bots.groups').catch(() => [])) || [];
    const sig = JSON.stringify([BOTS.map(b => [b.id, b.name, b.status, b.activity, b.picture, b.label, b.primary, b.pinned, b.hidden, b.routinesActive, b.routinesCount, b.memoryCount, b.job]), groups.map(g => [g.id, g.title, g.updatedAt])]);
    if (sig === bpSig) return; bpSig = sig;
    const vis = BOTS.filter(b => !b.hidden), hid = BOTS.filter(b => b.hidden);
    const cardH = b => `<div class="nx-bcard" data-bot="${esc(b.id)}" title="Abrir el chat de ${esc(b.name)}">
        <div class="top">${pic(b, 46)}<div class="nm"><b>${esc(b.name)}${b.primary ? ' <em title="Bot principal">★</em>' : ''}${b.pinned ? ' <em title="Fijado">📌</em>' : ''}</b>
          <span>${dot(b)}${esc(b.status === 'idle' ? (BOT_ST.idle[0]) : (b.activity || BOT_ST[b.status]?.[0] || ''))}</span></div>
          <button class="ghost sm" data-details="${esc(b.id)}" title="Rutinas, memoria y ajustes">Detalles</button></div>
        ${b.label ? `<i class="nx-blabel">${esc(b.label)}</i>` : ''}
        <p>${esc(b.job === 'todavía sin trabajo definido' ? 'Sin trabajo definido: explícaselo en su chat.' : b.job)}</p>
        <div class="ft"><span>${I.arrow}${b.routinesActive}/${b.routinesCount} rutinas activas</span><span>${I.mem}${b.memoryCount} recuerdos</span><span>${ago2(b.lastActiveAt) || 'sin actividad'}</span></div></div>`;
    $('.nx-bp-content', botsPage).innerHTML = (BOTS.length ? `<div class="nx-bgrid">${vis.map(cardH).join('')}<button class="nx-bcard add" data-a="new">${I.plus}<b>Nuevo Bot</b><span>Nombre y foto; su trabajo se lo explicas en su chat</span></button></div>`
      : `<div class="nx-card nx-bempty"><div class="big">🤖</div><h3>Aún no tienes bots</h3><p>Un Bot es un compañero de trabajo duradero: tiene su propia conversación y memoria, puede trabajar solo con rutinas (horario, webhook, mensajes o archivos nuevos) y aprender tareas que le enseñes.</p><button class="primary" data-a="new">${I.plus}Crear mi primer Bot</button></div>`)
      + (hid.length ? `<div class="nx-bsec">Ocultos</div><div class="nx-bgrid hid">${hid.map(cardH).join('')}</div>` : '')
      + (groups.length ? `<div class="nx-bsec">Chats de grupo</div><div class="nx-card nx-list">${groups.map(g => `<button data-group="${esc(g.id)}">${I.chat}<span><b>${esc(g.title)}</b><small>${(g.botIds || []).map(id => esc(botById(id)?.name || '¿bot borrado?')).join(' · ')}</small></span><time>${ago2(g.updatedAt)}</time></button>`).join('')}</div>` : '');
  }

  /* ----- panel Detalles de un bot: Detalles (rutinas + historial) · Memoria · Ajustes ----- */
  let detPanel = null;
  async function openDetails(id, tab) {
    bdBot = id; if (tab) bdTab = tab;
    if (!detPanel) {
      detPanel = el('div', 'nx-bdet-ov');
      detPanel.innerHTML = '<aside class="nx-bdet"></aside>';
      detPanel.addEventListener('mousedown', e => { if (e.target === detPanel) closeDetails(); });
      detPanel.addEventListener('click', onDetailsClick);
      detPanel.addEventListener('change', async e => {
        const t = e.target.closest('[data-rt-toggle]');
        if (t) { try { await call('routines.setEnabled', t.dataset.rtToggle, t.checked); renderDetails(); } catch (err) { errToast(err); } }
      });
    }
    if (!detPanel.parentElement) document.body.appendChild(detPanel);
    await renderDetails();
  }
  function closeDetails() { detPanel?.remove(); bdBot = null; }

  async function renderDetails() {
    if (!bdBot || !detPanel?.parentElement) return;
    const b = await call('bots.get', bdBot).catch(() => null);
    if (!b) { closeDetails(); return; }
    const box = $('.nx-bdet', detPanel);
    const head = `<div class="hd">${pic(b, 52)}<div class="nm"><b>${esc(b.name)}</b><span>${dot(b)}${esc(b.status === 'idle' ? 'Disponible' : (b.activity || BOT_ST[b.status]?.[0] || ''))}</span></div>
      <button class="ghost sm" data-d="chat">${I.chat}Chat</button><button class="ghost icon" data-d="close" title="Cerrar">${I.x}</button></div>
      <div class="tabs">${[['details', 'Detalles'], ['memory', 'Memoria'], ['settings', 'Ajustes']].map(t => `<button data-dtab="${t[0]}" class="${bdTab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>`;
    let body = '';
    if (bdTab === 'details') {
      const rts = (await call('routines.list', { botId: b.id }).catch(() => [])) || [];
      const runsBy = {};
      await Promise.all(rts.map(async r => { runsBy[r.id] = (await call('routines.runs', r.id).catch(() => [])) || []; }));
      body = `<div class="sec"><div class="st"><b>Rutinas</b><button class="ghost sm" data-d="new-rt">${I.plus}Nueva rutina</button><button class="ghost sm" data-d="teach" title="Graba la pantalla mientras haces la tarea una vez y el bot redacta una skill">⏺ Enseñar una tarea</button></div>
        ${rts.length ? rts.map(r => {
          const runs = runsBy[r.id] || [];
          return `<div class="nx-rt ${r.enabled ? '' : 'paused'}"><div class="rh"><label class="nx-sw" title="${r.enabled ? 'Activa (pulsa para pausar)' : 'En pausa (pulsa para reanudar)'}"><input type="checkbox" data-rt-toggle="${esc(r.id)}" ${r.enabled ? 'checked' : ''}><i></i></label>
            <div class="rn"><b>${esc(r.name)}</b><small>${esc(r.when)}${r.enabled ? '' : ' · <em>En pausa</em>'}${r.next ? ` · próxima: ${new Date(r.next).toLocaleString('es-ES', { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : ''}</small></div>
            <button class="ghost sm" data-rt-test="${esc(r.id)}" ${runs[0]?.status === 'running' ? 'disabled' : ''}>${runs[0]?.status === 'running' ? 'Ejecutando…' : '▶ Probar'}</button><button class="ghost icon" data-rt-edit="${esc(r.id)}" title="Editar">${I.pen}</button><button class="ghost icon" data-rt-del="${esc(r.id)}" title="Eliminar rutina">${I.trash}</button></div>
            <div class="ri">${esc(r.instruction)}</div>
            ${r.webhook ? `<div class="wh"><span>POST</span><code>${esc(r.webhook.url)}</code><button class="ghost sm" data-copy="${esc(r.webhook.example)}">Copiar curl</button><button class="ghost sm" data-copy="${esc(r.webhook.key)}">Copiar clave</button><button class="ghost sm" data-rt-key="${esc(r.id)}">Nueva clave</button></div>` : ''}
            ${runs.length ? `<div class="runs">${runs.slice(0, 6).map(x => { const s = RUN_ST[x.status] || RUN_ST.failed; return `<div class="run" ${x.chatId ? `data-run-chat="${esc(x.chatId)}"` : ''} title="${esc(x.summary || x.reason || '')}"><i style="--c:${s[1]}"></i><b>${s[0]}</b><span>${esc(TRIG_TXT[x.trigger] || x.trigger)} · ${new Date(x.at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${x.endedAt ? ` · ${Math.max(1, Math.round((x.endedAt - x.at) / 1000))} s` : ''}</span><small>${esc(x.status === 'failed' ? (x.reason || 'Sin motivo') : (x.summary || '').slice(0, 140))}</small></div>`; }).join('')}${runs.length > 6 ? `<small class="more">y ${runs.length - 6} ejecuciones más (se guardan las 20 últimas)</small>` : ''}</div>` : '<div class="runs none">Aún no se ha ejecutado.</div>'}</div>`;
        }).join('') : `<div class="nx-empty">Sin rutinas. Pídele en el chat que cree una (p. ej. «cada día laborable a las 8:30 resúmeme mis correos»), o crea una con «Nueva rutina».</div>`}</div>`;
    } else if (bdTab === 'memory') {
      const mem = b.memory || [];
      body = `<div class="sec"><div class="st"><b>Memoria de ${esc(b.name)}</b><button class="ghost sm" data-d="add-mem">${I.plus}Añadir</button></div>
        <p class="hint">Reglas y datos duraderos que el bot recuerda en todas sus conversaciones. También puedes pedírselo hablando («recuerda que…», «olvida lo de…»).</p>
        ${mem.length ? mem.slice().reverse().map(m => `<div class="nx-mem"><span>${esc(m.text)}</span><small>${ago2(m.createdAt)}</small><button class="ghost icon" data-mem-edit="${esc(m.id)}" title="Editar">${I.pen}</button><button class="ghost icon" data-mem-del="${esc(m.id)}" title="Borrar">${I.trash}</button></div>`).join('') : '<div class="nx-empty">No recuerda nada todavía.</div>'}</div>`;
    } else {
      const agents = (store()?.agents || []).map(a => [a.id, a.name]);
      body = `<div class="sec"><div class="st"><b>Ajustes</b></div>
        <div class="nx-set"><button data-d="edit-profile">${I.pen}<span><b>Nombre, foto, etiqueta y trabajo</b><small>${esc(b.label || 'Sin etiqueta')} · ${esc(b.job)}</small></span></button>
        <button data-d="edit-model">${I.chip}<span><b>Modelo y agente base</b><small>${esc(b.model ? b.model.split(/[\\/:]/).pop() : 'Modelo predeterminado')} · agente ${esc((agents.find(a => a[0] === b.agentId) || [0, b.agentId])[1])}</small></span></button>
        <label class="row"><span><b>Notificaciones</b><small>Avisar cuando termine una rutina</small></span><input type="checkbox" data-set="notifications" ${b.notifications !== false ? 'checked' : ''}></label>
        <label class="row"><span><b>Bot principal</b><small>Aparece primero y es el que atiende por defecto</small></span><input type="checkbox" data-set="primary" ${b.primary ? 'checked' : ''}></label>
        <label class="row"><span><b>Fijar en la barra lateral</b></span><input type="checkbox" data-set="pinned" ${b.pinned ? 'checked' : ''}></label>
        <label class="row"><span><b>Ocultar</b><small>Sigue funcionando (rutinas incluidas), pero no sale en la lista</small></span><input type="checkbox" data-set="hidden" ${b.hidden ? 'checked' : ''}></label>
        <button data-d="teach">⏺<span><b>Enseñar una tarea</b><small>Haz la tarea una vez mientras se graba la pantalla (máx. 10 min, sin audio) y el bot redacta la skill</small></span></button>
        <button data-d="duplicate">⧉<span><b>Duplicar</b><small>Copia perfil, trabajo y rutinas (en pausa); no copia el historial ni la memoria</small></span></button>
        <button data-d="export">${I.down}<span><b>Exportar plantilla</b><small>Archivo .json para compartir el bot (sin historial)</small></span></button>
        <button data-d="reset">↺<span><b>Reiniciar conversación</b><small>Borra los mensajes del chat; conserva memoria, rutinas y skills</small></span></button>
        <button data-d="delete" class="danger">${I.trash}<span><b>Eliminar bot</b><small>Borra el bot, su chat, su memoria y sus rutinas (no toca tus archivos)</small></span></button></div></div>`;
    }
    box.innerHTML = head + `<div class="bd">${body}</div>`;
  }

  async function onDetailsClick(e) {
    const q = s => e.target.closest(s);
    const id = bdBot; if (!id) return;
    const re = () => { botsAt = 0; bpSig = ''; renderDetails(); refreshBotsPage(true); };
    const tb = q('[data-dtab]'); if (tb) { bdTab = tb.dataset.dtab; return renderDetails(); }
    const cp = q('[data-copy]'); if (cp) { navigator.clipboard?.writeText(cp.dataset.copy); toast('Copiado', 'success', 1500); return; }
    const rc = q('[data-run-chat]'); if (rc) { closeDetails(); return openChatId(rc.dataset.runChat); }
    const t = q('[data-rt-test]'); if (t) { try { t.disabled = true; t.textContent = 'Ejecutando…'; await call('routines.test', t.dataset.rtTest); toast('Rutina en marcha: el bot la ejecuta en su chat.', 'info'); setTimeout(renderDetails, 400); } catch (err) { errToast(err); renderDetails(); } return; }
    const ed = q('[data-rt-edit]'); if (ed) return routineForm(id, ed.dataset.rtEdit);
    const dl = q('[data-rt-del]'); if (dl) { if (await nxConfirm('¿Eliminar esta rutina?', 'Se borra también su historial de ejecuciones.')) { await call('routines.delete', dl.dataset.rtDel).catch(errToast); re(); } return; }
    const rk = q('[data-rt-key]'); if (rk) { if (await nxConfirm('¿Generar una clave nueva?', 'La clave actual dejará de funcionar.', 'Generar')) { await call('routines.rotateKey', rk.dataset.rtKey).catch(errToast); renderDetails(); } return; }
    const me = q('[data-mem-edit]'); if (me) { const b = await call('bots.get', id); const m = (b.memory || []).find(x => x.id === me.dataset.memEdit); const v = await nxForm({ title: 'Editar recuerdo', fields: [{ name: 't', type: 'textarea', rows: 3, value: m?.text, required: true }], ok: 'Guardar' }); if (v) { await call('bots.updateMemory', id, me.dataset.memEdit, v.t).catch(errToast); re(); } return; }
    const md = q('[data-mem-del]'); if (md) { await call('bots.deleteMemory', id, md.dataset.memDel).catch(errToast); re(); return; }
    const d = q('[data-d]')?.dataset.d;
    if (!d) return;
    if (d === 'close') return closeDetails();
    if (d === 'chat') { closeDetails(); return openBotChat(id); }
    if (d === 'new-rt') return routineForm(id);
    if (d === 'teach') return startTeach(id);
    if (d === 'add-mem') { const v = await nxForm({ title: 'Añadir a la memoria', sub: 'Una regla o dato duradero, en una frase.', fields: [{ name: 't', type: 'textarea', rows: 3, required: true, placeholder: 'p. ej. Los informes, siempre en PDF y en español.' }], ok: 'Guardar' }); if (v) { await call('bots.addMemory', id, v.t).catch(errToast); re(); } return; }
    if (d === 'edit-profile') {
      const b = await call('bots.get', id), pics = await call('bots.pictures');
      const v = await nxForm({ title: 'Perfil del bot', fields: [
        { name: 'name', label: 'Nombre', value: b.name, required: true },
        { name: 'emoji', label: 'Foto', type: 'picker', options: [...new Set([b.picture?.emoji, ...pics.emojis].filter(Boolean))], value: b.picture?.emoji },
        { name: 'color', label: 'Color', type: 'picker', color: true, options: [...new Set([b.picture?.color, ...pics.colors].filter(Boolean))], value: b.picture?.color },
        { name: 'label', label: 'Etiqueta', value: b.label },
        { name: 'instructions', label: 'Trabajo e instrucciones', type: 'textarea', rows: 5, value: b.instructions }
      ], ok: 'Guardar', extra: { label: b.picture?.image ? 'Quitar foto subida' : 'Subir foto…' } });
      if (!v) return;
      try {
        const patch = { name: v.name, label: v.label, instructions: v.instructions, picture: { emoji: v.emoji, color: v.color } };
        if (v._extra) { if (b.picture?.image) patch.picture.image = null; else { const img = await call('bots.pickPicture'); if (img) patch.picture.image = img; } }
        await call('bots.update', id, patch); re();
      } catch (err) { errToast(err); }
      return;
    }
    if (d === 'edit-model') {
      const b = await call('bots.get', id), st = store();
      const locals = (st?.localModels || []).map(m => ['local:' + m.id, (m.name || m.id) + ' · local']);
      const apis = (st?.providers || []).filter(p => p.enabled).flatMap(p => [...(p.customModels || []), ...(p.models || []).map(m => m.id)].slice(0, 30).map(m => [`${p.id}:${m}`, `${m} · ${p.name}`]));
      const v = await nxForm({ title: 'Modelo y agente base', sub: 'El agente base define las herramientas del bot (el «ordenador» que comparten todos los bots es tu PC).', fields: [
        { name: 'model', label: 'Modelo', type: 'select', value: b.model || '', options: [['', 'Predeterminado de Nexo'], ...locals, ...apis] },
        { name: 'agentId', label: 'Agente base', type: 'select', value: b.agentId, options: (st?.agents || []).map(a => [a.id, a.name]) }
      ], ok: 'Guardar' });
      if (v) { await call('bots.update', id, { model: v.model || null, agentId: v.agentId }).catch(errToast); re(); }
      return;
    }
    if (d === 'duplicate') { try { const c = await call('bots.duplicate', id); toast(`Creado «${c.name}»`, 'success'); bdBot = c.id; re(); } catch (err) { errToast(err); } return; }
    if (d === 'export') { const v = await nxForm({ title: 'Exportar plantilla', fields: [{ name: 'mem', type: 'checkbox', label: 'Incluir la memoria del bot', hint: 'Revisa antes que no tenga datos privados.' }], ok: 'Exportar…' }); if (v) { try { const p = await call('bots.export', id, { includeMemory: v.mem }); if (p) toast('Plantilla guardada en ' + p, 'success'); } catch (err) { errToast(err); } } return; }
    if (d === 'reset') { if (await nxConfirm('¿Reiniciar la conversación?', 'Se borran los mensajes de su chat. La memoria, las rutinas y las skills se conservan.', 'Reiniciar')) { try { const chatId = await call('bots.resetChat', id); const st = store(); if (st?.currentChatId === chatId) await st.openChat(chatId); toast('Conversación reiniciada', 'success'); } catch (err) { errToast(err); } } return; }
    if (d === 'delete') { const b = await call('bots.get', id); if (await nxConfirm(`¿Eliminar a «${b.name}»?`, 'Se borran el bot, su chat, su memoria y sus rutinas. Tus archivos no se tocan. No se puede deshacer.')) { await call('bots.delete', id).catch(errToast); closeDetails(); botsAt = 0; bpSig = ''; refreshBotsPage(true); safe(() => store()?.refreshChats?.()); } return; }
  }
  detailsSetHandler();
  function detailsSetHandler() {
    document.addEventListener('change', async e => {
      const s = e.target.closest?.('.nx-bdet [data-set]');
      if (!s || !bdBot) return;
      try { await call('bots.update', bdBot, { [s.dataset.set]: s.checked }); botsAt = 0; bpSig = ''; renderDetails(); refreshBotsPage(true); } catch (err) { errToast(err); }
    }, true);
  }

  /* ----- diálogo de rutina: nombre, instrucción y «Cuándo se ejecuta» ----- */
  async function routineForm(botId, rid) {
    const r = rid ? await call('routines.get', rid).catch(() => null) : null;
    const chans = (await call('messaging.list').catch(() => [])) || [];
    const t = r?.trigger || { type: 'schedule', schedule: { kind: 'daily', time: '09:00', days: [] } };
    const sc = t.schedule || {};
    const kind = t.type === 'schedule' ? sc.kind : t.type;
    const atVal = sc.at ? new Date(sc.at - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
    const v = await nxForm({
      title: r ? 'Editar rutina' : 'Nueva rutina', wide: true,
      sub: 'El bot ejecuta la instrucción en su chat cuando llega el momento o pasa algo. Escríbela completa: qué hacer, con qué fuentes, qué entregar y qué necesita tu aprobación.',
      fields: [
        { name: 'name', label: 'Nombre', value: r?.name || '', placeholder: 'p. ej. Resumen de correos', required: true },
        { name: 'instruction', label: 'Instrucción', type: 'textarea', rows: 5, value: r?.instruction || '', required: true, placeholder: 'p. ej. Revisa mis correos sin leer de las últimas 24 h y hazme un resumen con lo urgente primero. No respondas a nadie sin preguntarme.' },
        { name: 'when', label: 'Cuándo se ejecuta', type: 'select', value: kind || 'daily', options: [['daily', 'Horario · cada día o ciertos días'], ['interval', 'Horario · cada N minutos'], ['once', 'Horario · una sola vez'], ['monthly', 'Horario · cada mes'], ['webhook', 'Webhook (petición HTTP)'], ['message', 'Mensaje de Telegram/Discord'], ['file', 'Archivo nuevo en una carpeta'], ['manual', 'Solo manual (con «Probar»)']] },
        { name: 'time', label: 'Hora', type: 'time', value: sc.time || '09:00', showIf: 'when=daily|monthly' },
        { name: 'days', label: 'Días (ninguno marcado = todos)', type: 'days', value: sc.days || [], showIf: 'when=daily' },
        { name: 'minutes', label: 'Cada cuántos minutos (mínimo 5)', type: 'number', min: 5, value: sc.minutes || 60, showIf: 'when=interval' },
        { name: 'at', label: 'Fecha y hora', type: 'datetime-local', value: atVal, showIf: 'when=once' },
        { name: 'day', label: 'Día del mes', type: 'number', min: 1, value: sc.day || 1, showIf: 'when=monthly' },
        { name: 'channelId', label: 'Canal', type: 'select', value: t.channelId || '', options: [['', 'Cualquier canal'], ...chans.map(c => [c.id, `${c.name} (${c.type})`])], showIf: 'when=message' },
        { name: 'phrase', label: 'El mensaje debe contener (opcional)', value: t.phrase || '', placeholder: 'p. ej. informe', showIf: 'when=message' },
        { name: 'folder', label: 'Carpeta a vigilar', value: t.folder || '', placeholder: 'C:\\Users\\…\\Downloads', showIf: 'when=file' },
        { name: 'pattern', label: 'Patrón del nombre', value: t.pattern || '*', placeholder: '*.pdf', showIf: 'when=file' },
        { name: '_wh', type: 'html', showIf: 'when=webhook', html: `<small class="nxwh">${r?.webhook ? `URL: <code>${esc(r.webhook.url)}</code><br>Cabecera: <code>${esc(r.webhook.header)}</code><br>Ejemplo: <code>${esc(r.webhook.example)}</code>` : 'Al guardar se crean la URL y la clave secreta (las verás en Detalles). La petición debe llevar la cabecera Authorization: Bearer &lt;clave&gt;; responde 200 cuando la rutina arranca.'}</small>` },
        { name: 'enabled', type: 'checkbox', label: 'Activa', value: r ? r.enabled : true }
      ], ok: r ? 'Guardar' : 'Crear rutina'
    });
    if (!v) return;
    let trigger;
    if (['daily', 'interval', 'once', 'monthly'].includes(v.when)) trigger = { type: 'schedule', schedule: { kind: v.when, time: v.time, days: v.days, minutes: +v.minutes, at: v.at ? new Date(v.at).getTime() : null, day: +v.day } };
    else if (v.when === 'message') trigger = { type: 'message', channelId: v.channelId || null, channelName: chans.find(c => c.id === v.channelId)?.name || '', phrase: v.phrase };
    else if (v.when === 'file') trigger = { type: 'file', folder: v.folder, pattern: v.pattern };
    else trigger = { type: v.when };
    try {
      if (r) await call('routines.update', r.id, { name: v.name, instruction: v.instruction, trigger, enabled: v.enabled });
      else await call('routines.create', { botId, name: v.name, instruction: v.instruction, trigger, enabled: v.enabled });
      toast(r ? 'Rutina guardada' : 'Rutina creada', 'success');
      botsAt = 0; bpSig = ''; renderDetails(); refreshBotsPage(true);
    } catch (err) { errToast(err); setTimeout(() => routineForm(botId, rid), 50); }
  }

  /* ----- «Enseñar una tarea» ----- */
  async function startTeach(botId) {
    const v = await nxForm({ title: 'Enseñar una tarea', sub: 'Describe el resultado que quieres. Al empezar, Nexo se minimiza y graba la pantalla mientras haces la tarea UNA vez (máx. 10 min, sin audio). Pulsa «Detener» en la barrita al terminar y el bot redactará una skill para revisarla.',
      fields: [{ name: 'goal', label: '¿Qué resultado quieres conseguir?', type: 'textarea', rows: 3, required: true, placeholder: 'p. ej. Descargar la factura del mes de la web de la luz y guardarla en Documentos\\Facturas.' }], ok: '⏺ Empezar a grabar' });
    if (!v) return;
    try { closeDetails(); await call('teach.start', { botId, goal: v.goal }); } catch (err) { errToast(err); }
  }
  async function onTeach(t) {
    if (!t) return;
    const sig = t.status + '|' + (t.draft?.name || '') + '|' + (t.error || '');
    if (sig === teachSeen) return; teachSeen = sig;
    if (t.status === 'drafting') toast(`Grabación terminada (${t.frames} capturas). El bot está redactando la skill…`, 'info', 9000);
    if (t.status === 'error') { toast('Enseñar una tarea: ' + t.error, 'error', 9000); call('teach.cancel').catch(() => { }); }
    if (t.status === 'ready' && t.draft) {
      const d = t.draft;
      const v = await nxForm({ title: 'Borrador de la skill', wide: true, sub: `Redactado por el bot a partir de ${d.used || 0} de ${d.frames} capturas${d.vision ? '' : ' (el modelo no tiene visión: revisa los pasos marcados [COMPROBAR])'}. Revísalo y corrige lo que haga falta antes de guardarlo.`,
        fields: [{ name: 'name', label: 'Nombre', value: d.name, required: true }, { name: 'description', label: 'Cuándo usarla (descripción)', value: d.description }, { name: 'body', label: 'Skill', type: 'textarea', rows: 16, value: d.body, required: true, cls: 'mono' },
          { name: 'test', type: 'checkbox', label: 'Probarla ahora con un ejemplo seguro', value: !!t.botId }],
        ok: 'Guardar skill', cancel: 'Descartar' });
      if (!v) { call('teach.cancel').catch(() => { }); toast('Borrador descartado', 'info'); return; }
      try {
        const sk = await call('teach.save', { name: v.name, description: v.description, body: v.body });
        toast(`Skill «${sk.name}» guardada en la biblioteca (la pueden usar todos los bots).`, 'success', 6000);
        if (v.test && t.botId) { const r = await call('teach.test', { botId: t.botId, skillId: sk.id }); await openChatId(r.chatId); }
      } catch (err) { errToast(err); }
    }
  }

  /* ----- Mensajería: Telegram / Discord / Webhook, con usuarios autorizados ----- */
  let msgSig = '';
  async function refreshMessaging(cnt, force) {
    const [chans, stat] = await Promise.all([call('messaging.list').catch(() => []), call('messaging.status').catch(() => [])]);
    const sig = JSON.stringify([chans, stat.map(s => [s.id, s.status, s.connected, s.lastError, s.lastBlocked?.at, s.stats])]);
    if (!force && sig === msgSig && cnt.dataset.v === 'm') return; msgSig = sig; cnt.dataset.v = 'm';
    cnt.innerHTML = `<div class="nx-bp-bar"><span>Habla con tus bots desde el móvil. Solo responden a los usuarios autorizados.</span><button class="primary" data-a="add-channel">${I.plus}Conectar canal</button></div>
      ${chans.length ? chans.map(c => {
        const s = stat.find(x => x.id === c.id) || {}, on = !!s.connected, bot = botById(c.botId);
        return `<div class="nx-card nx-chan"><div class="ch"><b>${esc(c.name)}</b><i class="tp">${esc(c.type)}</i><i class="nx-pill" style="--c:${on ? '#22c55e' : s.status === 'error' ? '#ef4444' : '#a1a1aa'}">${on ? 'Conectado' : s.status === 'error' ? 'Error' : 'Detenido'}</i>
          <span style="flex:1"></span><button class="ghost sm" data-ch-toggle="${esc(c.id)}" data-on="${on ? 1 : 0}">${on ? 'Detener' : 'Iniciar'}</button><button class="ghost icon" data-ch-edit="${esc(c.id)}" title="Editar">${I.pen}</button><button class="ghost icon" data-ch-del="${esc(c.id)}" title="Eliminar">${I.trash}</button></div>
          <small>${s.botUser ? `@${esc(s.botUser)} · ` : ''}Responde: ${bot ? `${esc(bot.name)} (en su chat)` : `agente ${esc(c.agentId)}`} · ${s.stats?.received || 0} recibidos · ${s.stats?.sent || 0} enviados${s.lastError ? ` · <em class="err">${esc(s.lastError)}</em>` : ''}</small>
          ${c.type !== 'webhook' && !(c.allowedUsers || []).length ? `<div class="warn">🔒 Sin usuarios autorizados: el canal no hace nada. Edítalo y añade tu usuario (o tu ID numérico).${s.lastBlocked ? ` Último intento: <b>${esc(s.lastBlocked.user)}</b>${s.lastBlocked.id ? ` (ID ${esc(s.lastBlocked.id)})` : ''}.` : ''}</div>` : c.type !== 'webhook' ? `<small>Autorizados: ${(c.allowedUsers || []).map(esc).join(', ')}${s.lastBlocked ? ` · bloqueado recientemente: ${esc(s.lastBlocked.user)}${s.lastBlocked.id ? ` (ID ${esc(s.lastBlocked.id)})` : ''}` : ''}</small>` : ''}
          ${c.type === 'webhook' ? `<div class="wh"><span>POST</span><code>http://127.0.0.1:${esc(c.port || 3820)}/</code><button class="ghost sm" data-copy="${esc(`curl -X POST http://127.0.0.1:${c.port || 3820}/ -H "Authorization: Bearer ${c.key || ''}" -H "Content-Type: application/json" -d "{\\"text\\":\\"hola\\"}"`)}">Copiar curl</button><button class="ghost sm" data-copy="${esc(c.key || '')}">Copiar clave</button></div>` : ''}</div>`;
      }).join('') : '<div class="nx-card nx-empty">Sin canales. Conecta un bot de Telegram (crea uno con @BotFather y pega su token) o de Discord, o un webhook local.</div>'}`;
  }

  async function channelForm(id) {
    await loadBots();
    const c = id ? await call('messaging.get', id).catch(() => null) : null;
    const v = await nxForm({ title: c ? 'Editar canal' : 'Conectar canal', wide: true, fields: [
      { name: 'type', label: 'Tipo', type: 'select', value: c?.type || 'telegram', options: [['telegram', 'Telegram'], ['discord', 'Discord'], ['webhook', 'Webhook local (HTTP)']] },
      { name: 'name', label: 'Nombre', value: c?.name || '', required: true, placeholder: 'p. ej. Mi Telegram' },
      { name: 'token', label: 'Token del bot', type: 'password', value: c?.hasToken ? '••••••••' : '', placeholder: 'Telegram: @BotFather → /newbot · Discord: Developer Portal → Bot → Token', showIf: 'type=telegram|discord' },
      { name: 'allowed', label: 'Usuarios autorizados (obligatorio)', value: (c?.allowedUsers || []).join(', '), placeholder: 'tu_usuario o tu ID numérico, separados por comas', showIf: 'type=telegram|discord', hint: 'Solo ellos pueden dar órdenes. Si no sabes tu usuario o ID, escribe al bot: te lo dirá.' },
      { name: 'port', label: 'Puerto', type: 'number', value: c?.port || 3820, showIf: 'type=webhook', hint: 'Escucha solo en 127.0.0.1 y exige la cabecera Authorization: Bearer &lt;clave&gt; (la verás al guardar).' },
      { name: 'botId', label: 'Responde', type: 'select', value: c?.botId || '', options: [['', 'El agente predeterminado (chat propio por usuario)'], ...BOTS.map(b => [b.id, `${b.name} (en su chat)`])] },
      { name: 'enabled', type: 'checkbox', label: 'Activo', value: c ? c.enabled : true }
    ], ok: c ? 'Guardar' : 'Conectar' });
    if (!v) return;
    const allowed = v.allowed.split(/[\s,;]+/).map(x => x.trim().replace(/^@/, '')).filter(Boolean);
    if (v.type !== 'webhook' && !allowed.length) { toast('Añade al menos un usuario autorizado: sin él, el canal no responderá a nadie.', 'info', 8000); }
    try {
      const r = await call('messaging.upsert', { id: c?.id, type: v.type, name: v.name, token: v.token && v.token !== '••••••••' ? v.token : undefined, allowedUsers: allowed, port: +v.port || 3820, botId: v.botId || null, enabled: v.enabled });
      if (v.enabled) await call('messaging.start', r.id).catch(err => errToast(err));
      toast('Canal guardado', 'success'); msgSig = ''; refreshBotsPage(true);
    } catch (err) { errToast(err); }
  }

  /* ----- bots en la barra lateral y barra superior del chat de un bot o grupo ----- */
  function mountBots(main) {
    const nav = botsBtn?.parentElement;
    if (nav) {
      if (!sideBots) { sideBots = el('div', 'nx-side-botlist'); sideBots.addEventListener('click', e => { const b = e.target.closest('[data-sb]'); if (b) { showDash(false); showChats(false); openBotChat(b.dataset.sb); } }); }
      if (botsBtn.nextElementSibling !== sideBots) botsBtn.after(sideBots);
      const st = store(), cur = st?.chatCache?.[st?.currentChatId];
      const list = BOTS.filter(b => !b.hidden).slice(0, 8);
      const sig = JSON.stringify(list.map(b => [b.id, b.name, b.status, b.picture?.emoji, b.picture?.color, !!b.picture?.image, b.pinned])) + (cur?.botId || '');
      if (sideBots.dataset.sig !== sig) { sideBots.dataset.sig = sig; sideBots.innerHTML = list.map(b => `<button class="nx-sb ${cur?.botId === b.id && !S.bpage ? 'on' : ''}" data-sb="${esc(b.id)}" title="${esc(b.name)}${b.label ? ' · ' + esc(b.label) : ''}">${pic(b, 20)}<span>${esc(b.name)}</span>${dot(b)}</button>`).join(''); }
    }
    const st = store();
    const chat = !S.dash && !S.bpage && !S.cpage && st?.view === 'chat' ? st?.chatCache?.[st.currentChatId] : null;
    const cm = chat && main ? $('.chat-main', main) : null;
    const isBot = !!(chat && (chat.botId || chat.botIds?.length > 1));
    if (!cm || !isBot) { if (botBar?.parentElement) botBar.remove(); return; }
    if (!botBar) {
      botBar = el('div', 'nx-botbar');
      botBar.addEventListener('click', e => {
        const d = e.target.closest('[data-bb]'); if (!d) return;
        if (d.dataset.bb === 'details') openDetails(d.dataset.id);
        if (d.dataset.bb === 'teach') startTeach(d.dataset.id);
        if (d.dataset.bb === 'open') openBotChat(d.dataset.id);
      });
    }
    const anchor = chatsInline?.parentElement === cm ? chatsInline : banner?.parentElement === cm ? banner : null;
    if (anchor) { if (anchor.nextElementSibling !== botBar) anchor.after(botBar); }
    else if (cm.firstElementChild !== botBar) cm.insertBefore(botBar, cm.firstElementChild);
    let html;
    if (chat.botIds?.length > 1) {
      const ms = chat.botIds.map(botById).filter(Boolean);
      html = `<span class="stack">${ms.map(b => pic(b, 28)).join('')}</span><div class="nm"><b>${esc(chat.title)}</b><span>Chat de grupo · ${ms.map(b => `${dot(b)}${esc(b.name)}`).join(' ')} · usa @nombre o @todos</span></div>${ms.map(b => `<button class="ghost sm" data-bb="open" data-id="${esc(b.id)}" title="Abrir el chat propio de ${esc(b.name)}">${esc(b.name)}</button>`).join('')}`;
    } else {
      const b = botById(chat.botId);
      if (!b) { if (botBar.parentElement) botBar.remove(); return; }
      html = `${pic(b, 34)}<div class="nm"><b>${esc(b.name)}${b.label ? ` <i class="nx-blabel">${esc(b.label)}</i>` : ''}</b><span>${dot(b)}${esc(b.status === 'idle' ? 'Disponible' : (b.activity || BOT_ST[b.status]?.[0]))} · ${b.routinesActive} rutinas activas · ${b.memoryCount} recuerdos</span></div>
        <button class="ghost sm" data-bb="teach" data-id="${esc(b.id)}" title="Graba la pantalla mientras haces la tarea una vez">⏺ Enseñar una tarea</button><button class="ghost sm" data-bb="details" data-id="${esc(b.id)}">Detalles</button>`;
    }
    if (bbSig !== html) { bbSig = html; botBar.innerHTML = html; }
  }

  // Eventos del proceso principal y refresco del estado de los bots (trabajando / esperando / disponible)
  safe(() => {
    window.nexo.on('bots-changed', () => { botsAt = 0; bpSig = ''; loadBots(true).then(() => { if (S.bpage) refreshBotsPage(true); mount(); }); });
    window.nexo.on('routines-changed', () => { botsAt = 0; bpSig = ''; if (S.bpage) refreshBotsPage(true); if (bdBot && bdTab === 'details') renderDetails(); });
    window.nexo.on('open-chat', p => { if (p?.chatId) openChatId(p.chatId); });
    window.nexo.on('teach', t => onTeach(t));
    window.nexo.on('run-end', () => { botsAt = 0; });
  });
  setInterval(async () => {
    if (document.hidden) return;
    await loadBots();
    if (S.bpage) refreshBotsPage();
    if (bdBot && bdTab === 'details' && detPanel?.parentElement) renderDetails();
    mount();
  }, 3000);
  loadBots(true).then(() => safe(mount));
  call('teach.status').then(t => { if (t?.status === 'ready' || t?.status === 'error') onTeach(t); }).catch(() => { });


  /* ---------- dashboard ---------- */
  function coreSvg(cxp, cyp, r, color, id) {
    let dots = '';
    for (let i = 0; i < 46; i++) {
      const a = i * 2.39996, d = r * (0.18 + ((i * 37) % 100) / 100 * 0.95);
      dots += `<circle cx="${(cxp + Math.cos(a) * d).toFixed(1)}" cy="${(cyp + Math.sin(a) * d).toFixed(1)}" r="${(0.7 + (i % 4) * 0.45).toFixed(2)}" fill="${i % 5 ? '#fff' : color}" opacity="${(0.25 + (i % 6) * 0.13).toFixed(2)}"/>`;
    }
    return `<defs><radialGradient id="${id}"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".12" stop-color="${color}" stop-opacity=".8"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>
      <circle cx="${cxp}" cy="${cyp}" r="${r * 1.12}" fill="none" stroke="#ffffff30" stroke-dasharray="1.5 5"/>
      <circle cx="${cxp}" cy="${cyp}" r="${r * 0.75}" fill="url(#${id})"/>
      <g>${dots}<animateTransform attributeName="transform" type="rotate" from="0 ${cxp} ${cyp}" to="360 ${cxp} ${cyp}" dur="70s" repeatCount="indefinite"/></g>`;
  }

  function buildDash() {
    dash = el('div', 'nx-dash', `<div class="nx-dash-in">
      <div class="nx-row a">
        <div class="nx-card"><div class="nx-usage">
          <div class="nx-u" data-u="vram"><div class="nx-glass" style="--lc:#f0885a"><canvas class="lq"></canvas><div class="ic">${I.chip}</div></div><div><div class="n">–<small>%</small></div><div class="l">VRAM en uso</div><div class="s"></div></div></div>
          <div class="nx-u" data-u="ram"><div class="nx-glass" style="--lc:#6d8bff"><canvas class="lq"></canvas><div class="ic">${I.mem}</div></div><div><div class="n">–<small>%</small></div><div class="l">RAM en uso</div><div class="s"></div></div></div>
        </div></div>
        <div class="nx-card nx-ai">
          <div class="nx-k">Modelos de IA</div>
          <h2></h2><div class="meta"></div>
          <canvas class="aicore"></canvas>
          <div class="nx-seg" data-seg="ai"><button data-v="cloud">${I.cloud}Nube</button><button data-v="local">${I.chip}Local</button></div>
        </div>
      </div>
      <div class="nx-card"><div class="nx-flow">
        <div class="ctl">
          <div class="nx-k">Modelos de IA</div>
          <div class="box"><span>Modelos</span><div class="nx-seg" data-seg="flow"><button data-v="cloud">${I.cloud}Nube</button><button data-v="local">${I.chip}Local</button></div>
            <span>Conectores</span><div class="nx-seg"><button data-go="mcp" class="on" style="--nx-sc:#34d399"></button></div></div>
          <p class="flowtxt"></p>
        </div>
        <div class="nx-map"><canvas></canvas><svg class="map" viewBox="0 0 660 270" preserveAspectRatio="none"></svg></div>
      </div></div>
      <div class="nx-h"><small>Tu espacio, en foco</small><h1></h1><div class="nx-bgs"><span>Fondo</span>${BGS.map(b => `<button data-bg="${b[0]}">${b[1]}</button>`).join('')}<button data-bgcustom="pick" title="Cargar una imagen, GIF o vídeo como fondo">Mi fondo…</button><button data-bgcustom="clear" hidden title="Quitar el fondo personalizado">Quitar</button></div></div>
      <div class="nx-row c">
        <div class="nx-card nx-stat" data-go="chat" style="--sc:#7a4be0"><div class="t">${I.chat}Conversaciones</div><div class="v" data-s="chats">0</div><div class="d" data-d="chats"></div><div class="go"><span>Abrir chats</span>${I.arrow}</div></div>
        <div class="nx-card nx-stat" data-go="models" style="--sc:#2dd4bf"><div class="t">${I.chip}Modelos locales</div><div class="v" data-s="local">0</div><div class="d" data-d="local"></div><div class="go"><span>Gestionar modelos</span>${I.arrow}</div></div>
        <div class="nx-card nx-stat" data-go="providers" style="--sc:#e0a043"><div class="t">${I.key}APIs conectadas</div><div class="v" data-s="apis">0</div><div class="d" data-d="apis"></div><div class="go"><span>Ver proveedores</span>${I.arrow}</div></div>
        <div class="nx-card nx-stat" data-go="agents" style="--sc:#5b8def"><div class="t">${I.bot}Agentes</div><div class="v" data-s="agents">0</div><div class="d" data-d="agents"></div><div class="go"><span>Ver agentes</span>${I.arrow}</div></div>
      </div>
      <div class="nx-row d">
        <div class="nx-card"><div class="nx-k">Recientes</div><div class="nx-list" data-l="recent"></div></div>
        <div class="nx-card"><div class="nx-k">Acciones rápidas</div><div class="nx-quick">
          <button data-q="new">${I.plus}Nuevo chat</button><button data-q="voice">${I.wave}Hablar con Nexo</button>
          <button data-q="dl">${I.down}Descargar modelo</button><button data-q="api">${I.key}Añadir API</button>
        </div></div>
      </div></div>`);

    mapCv = $('.nx-map canvas', dash); aiCv = $('canvas.aicore', dash);
    for (const k of ['vram', 'ram']) { const u = $('[data-u=' + k + ']', dash); USE.push({ k, n: $('.n', u), cur: 0, to: 0, shown: -1, ok: false, col: k === 'vram' ? '#f0885a' : '#6d8bff', gl: makeLiquid($('canvas.lq', u)) }); }
    dash.addEventListener('click', e => {
      const st = store(); if (!st) return;
      const bgc = e.target.closest('.nx-bgs [data-bgcustom]');
      if (bgc) {
        (async () => {
          try {
            if (bgc.dataset.bgcustom === 'clear') { safe(() => st.saveSettings({ background: 'none', backgroundCustom: null })); bgAt = 0; return; }
            const r = await call('bg.import');
            if (r && r.url) { safe(() => st.saveSettings({ background: 'custom', backgroundCustom: r })); bgAt = 0; st.toast?.('Fondo personalizado aplicado: ' + (r.name || ''), 'info', 3000); }
          } catch (err) { st.toast?.('No se pudo cargar el fondo: ' + err.message, 'error', 5000); }
        })();
        return;
      }
      const bgb = e.target.closest('.nx-bgs [data-bg]');
      if (bgb) { safe(() => st.saveSettings({ background: bgb.dataset.bg })); bgAt = 0; return; }
      const seg = e.target.closest('[data-seg] button');
      if (seg) { S.tab = seg.dataset.v; refreshDash(true); return; }
      const chip = e.target.closest('[data-ref]');
      if (chip) { safe(() => st.saveSettings({ defaultModel: chip.dataset.ref })); st.toast?.('Modelo predeterminado: ' + chip.dataset.name, 'success'); setTimeout(() => refreshDash(true), 150); return; }
      const chat = e.target.closest('[data-chat]');
      if (chat) { showDash(false); safe(() => st.openChat(chat.dataset.chat)); return; }
      const q = e.target.closest('[data-q]')?.dataset.q;
      if (q) {
        showDash(false);
        if (q === 'new') safe(() => st.openChat(null));
        else if (q === 'voice') { safe(() => st.setView('chat')); startVoice(); }
        else if (q === 'dl') safe(() => st.setView('models', { modelsTab: 'discover' }));
        else if (q === 'api') safe(() => st.setView('settings', { settingsTab: 'providers' }));
        return;
      }
      const go = e.target.closest('[data-go]')?.dataset.go;
      if (go) {
        showDash(false);
        if (go === 'chat') safe(() => st.openChat(null));
        else if (go === 'providers') safe(() => st.setView('settings', { settingsTab: 'providers' }));
        else safe(() => st.setView(go));
      }
    });
  }

  const CX0 = 120, CY0 = 135;
  function modelGroups(st) {
    const local = (st.localModels || []).map(m => ({ ref: 'local:' + m.id, name: m.name || m.id, size: m.size || 0 }));
    const cloud = [];
    for (const p of st.providers || []) {
      if (!p.enabled) continue;
      const ids = [...new Set([...(p.customModels || []), ...(p.models || []).map(m => m.id)])].filter(x => !(p.hiddenModels || []).includes(x));
      const list = ids.length ? ids : (p.hasKey && st.providerTypes?.[p.type]?.suggested) || [];
      cloud.push({ id: p.id, name: p.name, count: list.length, first: list[0] ? p.id + ':' + list[0] : null, models: list });
    }
    return { local, cloud };
  }
  function modelLabel(st, ref) {
    if (!ref) return null;
    const i = ref.indexOf(':'), pid = ref.slice(0, i), id = ref.slice(i + 1);
    if (pid === 'local') { const m = (st.localModels || []).find(m => m.id === id); return { local: true, name: m?.name || id }; }
    const p = (st.providers || []).find(p => p.id === pid);
    return { local: false, name: id, prov: p?.name || pid };
  }
  const short = (s, n) => (s = String(s), s.length > n ? s.slice(0, n - 1) + '…' : s);
  function ago(ts) {
    const d = (Date.now() - new Date(ts).getTime()) / 1000;
    if (!isFinite(d)) return '';
    if (d < 60) return 'ahora'; if (d < 3600) return Math.floor(d / 60) + ' min'; if (d < 86400) return Math.floor(d / 3600) + ' h';
    return Math.floor(d / 86400) + ' d';
  }

  // Logos de los mosaicos del mapa (simple-icons, CC0) y genéricos propios. [color, ruta SVG 24x24]
  const LOGO = {"anthropic":["#f5f5f7","M17.3041 3.541h-3.6718l6.696 16.918H24Zm-10.6082 0L0 20.459h3.7442l1.3693-3.5527h7.0052l1.3693 3.5528h3.7442L10.5363 3.5409Zm-.3712 10.2232 2.2914-5.9456 2.2914 5.9456Z"],"claude":["#D97757","m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z"],"googlegemini":["#8E75B2","M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81"],"google":["#4285F4","M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"],"deepseek":["#5786FE","M23.748 4.651c-.254-.124-.364.113-.512.233-.051.04-.094.09-.137.137-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.155-.708-.311-.955-.65-.172-.24-.219-.509-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.094.172.187.129.323-.082.28-.18.553-.266.833-.055.179-.137.218-.328.14a5.5 5.5 0 0 1-1.737-1.179c-.857-.828-1.631-1.743-2.597-2.46a12 12 0 0 0-.689-.47c-.985-.957.13-1.743.387-1.836.27-.098.094-.433-.778-.428-.872.003-1.67.295-2.687.685a3 3 0 0 1-.465.136 9.6 9.6 0 0 0-2.883-.101c-1.885.21-3.39 1.1-4.497 2.622C.082 8.776-.231 10.854.152 13.02c.403 2.284 1.568 4.175 3.36 5.653 1.857 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.132-.284 4.994-1.86.47.234.962.328 1.78.398.629.058 1.235-.031 1.705-.129.735-.155.684-.836.418-.961-2.155-1.004-1.682-.595-2.112-.926 1.095-1.295 2.768-3.598 3.284-6.733.05-.346.115-.834.108-1.114-.004-.171.035-.238.23-.257a4.2 4.2 0 0 0 1.545-.475c1.397-.763 1.96-2.016 2.093-3.517.02-.23-.004-.467-.247-.588M11.58 18.168c-2.088-1.642-3.101-2.183-3.52-2.16-.39.024-.32.472-.234.763.09.288.207.487.371.74.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.168-1.361-.801-2.5-1.86-3.301-3.306-.775-1.393-1.225-2.888-1.299-4.482-.02-.385.094-.522.477-.592a4.7 4.7 0 0 1 1.53-.038c2.131.311 3.946 1.264 5.467 2.774.868.86 1.525 1.887 2.202 2.89.72 1.066 1.494 2.082 2.48 2.915.348.291.626.513.892.677-.802.09-2.14.109-3.055-.615zm1.001-6.44a.306.306 0 0 1 .415-.287.3.3 0 0 1 .113.074.3.3 0 0 1 .086.214c0 .17-.136.307-.308.307a.303.303 0 0 1-.306-.307m3.11 1.596c-.2.081-.4.151-.591.16a1.25 1.25 0 0 1-.798-.254c-.274-.23-.47-.358-.551-.758a1.7 1.7 0 0 1 .015-.588c.07-.327-.007-.537-.238-.727-.188-.156-.426-.199-.689-.199a.6.6 0 0 1-.254-.078.253.253 0 0 1-.114-.358 1 1 0 0 1 .192-.21c.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.392.451.462.576.685.915.176.264.336.536.446.848.066.194-.02.353-.25.45"],"qwen":["#6950EF","M23.919 14.545 20.817 9.17l1.47-2.544a.56.56 0 0 0 0-.566l-1.633-2.83a.57.57 0 0 0-.49-.283h-6.207L12.487.402a.57.57 0 0 0-.49-.284H8.732a.56.56 0 0 0-.49.284L5.139 5.775h-2.94a.56.56 0 0 0-.49.284L.077 8.887a.56.56 0 0 0 0 .567L3.18 14.83l-1.47 2.545a.56.56 0 0 0 0 .566l1.634 2.83a.57.57 0 0 0 .49.283h6.205l1.47 2.545a.57.57 0 0 0 .49.284h3.266a.57.57 0 0 0 .49-.284l3.104-5.375h2.94a.57.57 0 0 0 .49-.283l1.634-2.828a.55.55 0 0 0-.004-.568M8.733.686l1.634 2.828-1.634 2.828H21.8L20.164 9.17H7.425L5.63 6.06Zm1.306 19.801-6.205-.002 1.634-2.83h3.265L2.201 6.344h3.267q3.182 5.517 6.367 11.032zm10.124-5.66L18.53 12l-6.532 11.315-1.634-2.83c2.129-3.673 4.25-7.351 6.373-11.028h3.592l3.102 5.374z"],"ollama":["#f5f5f7","M16.361 10.26a.894.894 0 0 0-.558.47l-.072.148.001.207c0 .193.004.217.059.353.076.193.152.312.291.448.24.238.51.3.872.205a.86.86 0 0 0 .517-.436.752.752 0 0 0 .08-.498c-.064-.453-.33-.782-.724-.897a1.06 1.06 0 0 0-.466 0zm-9.203.005c-.305.096-.533.32-.65.639a1.187 1.187 0 0 0-.06.52c.057.309.31.59.598.667.362.095.632.033.872-.205.14-.136.215-.255.291-.448.055-.136.059-.16.059-.353l.001-.207-.072-.148a.894.894 0 0 0-.565-.472 1.02 1.02 0 0 0-.474.007Zm4.184 2c-.131.071-.223.25-.195.383.031.143.157.288.353.407.105.063.112.072.117.136.004.038-.01.146-.029.243-.02.094-.036.194-.036.222.002.074.07.195.143.253.064.052.076.054.255.059.164.005.198.001.264-.03.169-.082.212-.234.15-.525-.052-.243-.042-.28.087-.355.137-.08.281-.219.324-.314a.365.365 0 0 0-.175-.48.394.394 0 0 0-.181-.033c-.126 0-.207.03-.355.124l-.085.053-.053-.032c-.219-.13-.259-.145-.391-.143a.396.396 0 0 0-.193.032zm.39-2.195c-.373.036-.475.05-.654.086-.291.06-.68.195-.951.328-.94.46-1.589 1.226-1.787 2.114-.04.176-.045.234-.045.53 0 .294.005.357.043.524.264 1.16 1.332 2.017 2.714 2.173.3.033 1.596.033 1.896 0 1.11-.125 2.064-.727 2.493-1.571.114-.226.169-.372.22-.602.039-.167.044-.23.044-.523 0-.297-.005-.355-.045-.531-.288-1.29-1.539-2.304-3.072-2.497a6.873 6.873 0 0 0-.855-.031zm.645.937a3.283 3.283 0 0 1 1.44.514c.223.148.537.458.671.662.166.251.26.508.303.82.02.143.01.251-.043.482-.08.345-.332.705-.672.957a3.115 3.115 0 0 1-.689.348c-.382.122-.632.144-1.525.138-.582-.006-.686-.01-.853-.042-.57-.107-1.022-.334-1.35-.68-.264-.28-.385-.535-.45-.946-.03-.192.025-.509.137-.776.136-.326.488-.73.836-.963.403-.269.934-.46 1.422-.512.187-.02.586-.02.773-.002zm-5.503-11a1.653 1.653 0 0 0-.683.298C5.617.74 5.173 1.666 4.985 2.819c-.07.436-.119 1.04-.119 1.503 0 .544.064 1.24.155 1.721.02.107.031.202.023.208a8.12 8.12 0 0 1-.187.152 5.324 5.324 0 0 0-.949 1.02 5.49 5.49 0 0 0-.94 2.339 6.625 6.625 0 0 0-.023 1.357c.091.78.325 1.438.727 2.04l.13.195-.037.064c-.269.452-.498 1.105-.605 1.732-.084.496-.095.629-.095 1.294 0 .67.009.803.088 1.266.095.555.288 1.143.503 1.534.071.128.243.393.264.407.007.003-.014.067-.046.141a7.405 7.405 0 0 0-.548 1.873c-.062.417-.071.552-.071.991 0 .56.031.832.148 1.279L3.42 24h1.478l-.05-.091c-.297-.552-.325-1.575-.068-2.597.117-.472.25-.819.498-1.296l.148-.29v-.177c0-.165-.003-.184-.057-.293a.915.915 0 0 0-.194-.25 1.74 1.74 0 0 1-.385-.543c-.424-.92-.506-2.286-.208-3.451.124-.486.329-.918.544-1.154a.787.787 0 0 0 .223-.531c0-.195-.07-.355-.224-.522a3.136 3.136 0 0 1-.817-1.729c-.14-.96.114-2.005.69-2.834.563-.814 1.353-1.336 2.237-1.475.199-.033.57-.028.776.01.226.04.367.028.512-.041.179-.085.268-.19.374-.431.093-.215.165-.333.36-.576.234-.29.46-.489.822-.729.413-.27.884-.467 1.352-.561.17-.035.25-.04.569-.04.319 0 .398.005.569.04a4.07 4.07 0 0 1 1.914.997c.117.109.398.457.488.602.034.057.095.177.132.267.105.241.195.346.374.43.14.068.286.082.503.045.343-.058.607-.053.943.016 1.144.23 2.14 1.173 2.581 2.437.385 1.108.276 2.267-.296 3.153-.097.15-.193.27-.333.419-.301.322-.301.722-.001 1.053.493.539.801 1.866.708 3.036-.062.772-.26 1.463-.533 1.854a2.096 2.096 0 0 1-.224.258.916.916 0 0 0-.194.25c-.054.109-.057.128-.057.293v.178l.148.29c.248.476.38.823.498 1.295.253 1.008.231 2.01-.059 2.581a.845.845 0 0 0-.044.098c0 .006.329.009.732.009h.73l.02-.074.036-.134c.019-.076.057-.3.088-.516.029-.217.029-1.016 0-1.258-.11-.875-.295-1.57-.597-2.226-.032-.074-.053-.138-.046-.141.008-.005.057-.074.108-.152.376-.569.607-1.284.724-2.228.031-.26.031-1.378 0-1.628-.083-.645-.182-1.082-.348-1.525a6.083 6.083 0 0 0-.329-.7l-.038-.064.131-.194c.402-.604.636-1.262.727-2.04a6.625 6.625 0 0 0-.024-1.358 5.512 5.512 0 0 0-.939-2.339 5.325 5.325 0 0 0-.95-1.02 8.097 8.097 0 0 1-.186-.152.692.692 0 0 1 .023-.208c.208-1.087.201-2.443-.017-3.503-.19-.924-.535-1.658-.98-2.082-.354-.338-.716-.482-1.15-.455-.996.059-1.8 1.205-2.116 3.01a6.805 6.805 0 0 0-.097.726c0 .036-.007.066-.015.066a.96.96 0 0 1-.149-.078A4.857 4.857 0 0 0 12 3.03c-.832 0-1.687.243-2.456.698a.958.958 0 0 1-.148.078c-.008 0-.015-.03-.015-.066a6.71 6.71 0 0 0-.097-.725C8.997 1.392 8.337.319 7.46.048a2.096 2.096 0 0 0-.585-.041Zm.293 1.402c.248.197.523.759.682 1.388.03.113.06.244.069.292.007.047.026.152.041.233.067.365.098.76.102 1.24l.002.475-.12.175-.118.178h-.278c-.324 0-.646.041-.954.124l-.238.06c-.033.007-.038-.003-.057-.144a8.438 8.438 0 0 1 .016-2.323c.124-.788.413-1.501.696-1.711.067-.05.079-.049.157.013zm9.825-.012c.17.126.358.46.498.888.28.854.36 2.028.212 3.145-.019.14-.024.151-.057.144l-.238-.06a3.693 3.693 0 0 0-.954-.124h-.278l-.119-.178-.119-.175.002-.474c.004-.669.066-1.19.214-1.772.157-.623.434-1.185.68-1.382.078-.062.09-.063.159-.012z"],"openrouter":["#94A3B8","M16.778 1.844v1.919q-.569-.026-1.138-.032-.708-.008-1.415.037c-1.93.126-4.023.728-6.149 2.237-2.911 2.066-2.731 1.95-4.14 2.75-.396.223-1.342.574-2.185.798-.841.225-1.753.333-1.751.333v4.229s.768.108 1.61.333c.842.224 1.789.575 2.185.799 1.41.798 1.228.683 4.14 2.75 2.126 1.509 4.22 2.11 6.148 2.236.88.058 1.716.041 2.555.005v1.918l7.222-4.168-7.222-4.17v2.176c-.86.038-1.611.065-2.278.021-1.364-.09-2.417-.357-3.979-1.465-2.244-1.593-2.866-2.027-3.68-2.508.889-.518 1.449-.906 3.822-2.59 1.56-1.109 2.614-1.377 3.978-1.466.667-.044 1.418-.017 2.278.02v2.176L24 6.014Z"],"mistralai":["#FA520F","M17.143 3.429v3.428h-3.429v3.429h-3.428V6.857H6.857V3.43H3.43v13.714H0v3.428h10.286v-3.428H6.857v-3.429h3.429v3.429h3.429v-3.429h3.428v3.429h-3.428v3.428H24v-3.428h-3.43V3.429z"],"x":["#f5f5f7","M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z"],"github":["#f5f5f7","M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"],"git":["#F03C2E","M13.09 23.549a1.54 1.54 0 0 1-2.18 0L.451 13.089a1.54 1.54 0 0 1 0-2.179l7.191-7.19 2.733 2.733a1.85 1.85 0 0 0 .964 2.326v6.66a1.849 1.849 0 1 0 1.54 0V8.957l2.508 2.508a1.85 1.85 0 1 0 1.09-1.09l-2.634-2.634a1.85 1.85 0 0 0-2.378-2.377L8.73 2.63 10.91.451a1.54 1.54 0 0 1 2.179 0l10.459 10.46a1.54 1.54 0 0 1 0 2.179z"],"brave":["#FB542B","M15.68 0l2.096 2.38s1.84-.512 2.709.358c.868.87 1.584 1.638 1.584 1.638l-.562 1.381.715 2.047s-2.104 7.98-2.35 8.955c-.486 1.919-.818 2.66-2.198 3.633-1.38.972-3.884 2.66-4.293 2.916-.409.256-.92.692-1.38.692-.46 0-.97-.436-1.38-.692a185.796 185.796 0 01-4.293-2.916c-1.38-.973-1.712-1.714-2.197-3.633-.247-.975-2.351-8.955-2.351-8.955l.715-2.047-.562-1.381s.716-.768 1.585-1.638c.868-.87 2.708-.358 2.708-.358L8.321 0h7.36zm-3.679 14.936c-.14 0-1.038.317-1.758.69-.72.373-1.242.637-1.409.742-.167.104-.065.301.087.409.152.107 2.194 1.69 2.393 1.866.198.175.489.464.687.464.198 0 .49-.29.688-.464.198-.175 2.24-1.759 2.392-1.866.152-.108.254-.305.087-.41-.167-.104-.689-.368-1.41-.741-.72-.373-1.617-.69-1.757-.69zm0-11.278s-.409.001-1.022.206-1.278.46-1.584.46c-.307 0-2.581-.434-2.581-.434S4.119 7.152 4.119 7.849c0 .697.339.881.68 1.243l2.02 2.149c.192.203.59.511.356 1.066-.235.555-.58 1.26-.196 1.977.384.716 1.042 1.194 1.464 1.115.421-.08 1.412-.598 1.776-.834.364-.237 1.518-1.19 1.518-1.554 0-.365-1.193-1.02-1.413-1.168-.22-.15-1.226-.725-1.247-.95-.02-.227-.012-.293.284-.851.297-.559.831-1.304.742-1.8-.089-.495-.95-.753-1.565-.986-.615-.232-1.799-.671-1.947-.74-.148-.068-.11-.133.339-.175.448-.043 1.719-.212 2.292-.052.573.16 1.552.403 1.632.532.079.13.149.134.067.579-.081.445-.5 2.581-.541 2.96-.04.38-.12.63.288.724.409.094 1.097.256 1.333.256s.924-.162 1.333-.256c.408-.093.329-.344.288-.723-.04-.38-.46-2.516-.541-2.961-.082-.445-.012-.45.067-.579.08-.129 1.059-.372 1.632-.532.573-.16 1.845.009 2.292.052.449.042.487.107.339.175-.148.069-1.332.508-1.947.74-.615.233-1.476.49-1.565.986-.09.496.445 1.241.742 1.8.297.558.304.624.284.85-.02.226-1.026.802-1.247.95-.22.15-1.413.804-1.413 1.169 0 .364 1.154 1.317 1.518 1.554.364.236 1.355.755 1.776.834.422.079 1.08-.4 1.464-1.115.384-.716.039-1.422-.195-1.977-.235-.555.163-.863.355-1.066l2.02-2.149c.341-.362.68-.546.68-1.243 0-.697-2.695-3.96-2.695-3.96s-2.274.436-2.58.436c-.307 0-.972-.256-1.585-.461-.613-.205-1.022-.206-1.022-.206z"],"blender":["#E87D0D","M12.51 13.214c.046-.8.438-1.506 1.03-2.006a3.424 3.424 0 0 1 2.212-.79c.85 0 1.631.3 2.211.79.592.5.983 1.206 1.028 2.005.045.823-.285 1.586-.865 2.153a3.389 3.389 0 0 1-2.374.938 3.393 3.393 0 0 1-2.376-.938c-.58-.567-.91-1.33-.865-2.152M7.35 14.831c.006.314.106.922.256 1.398a7.372 7.372 0 0 0 1.593 2.757 8.227 8.227 0 0 0 2.787 2.001 8.947 8.947 0 0 0 3.66.76 8.964 8.964 0 0 0 3.657-.772 8.285 8.285 0 0 0 2.785-2.01 7.428 7.428 0 0 0 1.592-2.762 6.964 6.964 0 0 0 .25-3.074 7.123 7.123 0 0 0-1.016-2.779 7.764 7.764 0 0 0-1.852-2.043h.002L13.566 2.55l-.02-.015c-.492-.378-1.319-.376-1.86.002-.547.382-.609 1.015-.123 1.415l-.001.001 3.126 2.543-9.53.01h-.013c-.788.001-1.545.518-1.695 1.172-.154.665.38 1.217 1.2 1.22V8.9l4.83-.01-8.62 6.617-.034.025c-.813.622-1.075 1.658-.563 2.313.52.667 1.625.668 2.447.004L7.414 14s-.069.52-.063.831zm12.09 1.741c-.97.988-2.326 1.548-3.795 1.55-1.47.004-2.827-.552-3.797-1.538a4.51 4.51 0 0 1-1.036-1.622 4.282 4.282 0 0 1 .282-3.519 4.702 4.702 0 0 1 1.153-1.371c.942-.768 2.141-1.183 3.396-1.185 1.256-.002 2.455.41 3.398 1.175.48.391.87.854 1.152 1.367a4.28 4.28 0 0 1 .522 1.706 4.236 4.236 0 0 1-.239 1.811 4.54 4.54 0 0 1-1.035 1.626"],"huggingface":["#FFD21E","M12.025 1.13c-5.77 0-10.449 4.647-10.449 10.378 0 1.112.178 2.181.503 3.185.064-.222.203-.444.416-.577a.96.96 0 0 1 .524-.15c.293 0 .584.124.84.284.278.173.48.408.71.694.226.282.458.611.684.951v-.014c.017-.324.106-.622.264-.874s.403-.487.762-.543c.3-.047.596.06.787.203s.31.313.4.467c.15.257.212.468.233.542.01.026.653 1.552 1.657 2.54.616.605 1.01 1.223 1.082 1.912.055.537-.096 1.059-.38 1.572.637.121 1.294.187 1.967.187.657 0 1.298-.063 1.921-.178-.287-.517-.44-1.041-.384-1.581.07-.69.465-1.307 1.081-1.913 1.004-.987 1.647-2.513 1.657-2.539.021-.074.083-.285.233-.542.09-.154.208-.323.4-.467a1.08 1.08 0 0 1 .787-.203c.359.056.604.29.762.543s.247.55.265.874v.015c.225-.34.457-.67.683-.952.23-.286.432-.52.71-.694.257-.16.547-.284.84-.285a.97.97 0 0 1 .524.151c.228.143.373.388.43.625l.006.04a10.3 10.3 0 0 0 .534-3.273c0-5.731-4.678-10.378-10.449-10.378M8.327 6.583a1.5 1.5 0 0 1 .713.174 1.487 1.487 0 0 1 .617 2.013c-.183.343-.762-.214-1.102-.094-.38.134-.532.914-.917.71a1.487 1.487 0 0 1 .69-2.803m7.486 0a1.487 1.487 0 0 1 .689 2.803c-.385.204-.536-.576-.916-.71-.34-.12-.92.437-1.103.094a1.487 1.487 0 0 1 .617-2.013 1.5 1.5 0 0 1 .713-.174m-10.68 1.55a.96.96 0 1 1 0 1.921.96.96 0 0 1 0-1.92m13.838 0a.96.96 0 1 1 0 1.92.96.96 0 0 1 0-1.92M8.489 11.458c.588.01 1.965 1.157 3.572 1.164 1.607-.007 2.984-1.155 3.572-1.164.196-.003.305.12.305.454 0 .886-.424 2.328-1.563 3.202-.22-.756-1.396-1.366-1.63-1.32q-.011.001-.02.006l-.044.026-.01.008-.03.024q-.018.017-.035.036l-.032.04a1 1 0 0 0-.058.09l-.014.025q-.049.088-.11.19a1 1 0 0 1-.083.116 1.2 1.2 0 0 1-.173.18q-.035.029-.075.058a1.3 1.3 0 0 1-.251-.243 1 1 0 0 1-.076-.107c-.124-.193-.177-.363-.337-.444-.034-.016-.104-.008-.2.022q-.094.03-.216.087-.06.028-.125.063l-.13.074q-.067.04-.136.086a3 3 0 0 0-.135.096 3 3 0 0 0-.26.219 2 2 0 0 0-.12.121 2 2 0 0 0-.106.128l-.002.002a2 2 0 0 0-.09.132l-.001.001a1.2 1.2 0 0 0-.105.212q-.013.036-.024.073c-1.139-.875-1.563-2.317-1.563-3.203 0-.334.109-.457.305-.454m.836 10.354c.824-1.19.766-2.082-.365-3.194-1.13-1.112-1.789-2.738-1.789-2.738s-.246-.945-.806-.858-.97 1.499.202 2.362c1.173.864-.233 1.45-.685.64-.45-.812-1.683-2.896-2.322-3.295s-1.089-.175-.938.647 2.822 2.813 2.562 3.244-1.176-.506-1.176-.506-2.866-2.567-3.49-1.898.473 1.23 2.037 2.16c1.564.932 1.686 1.178 1.464 1.53s-3.675-2.511-4-1.297c-.323 1.214 3.524 1.567 3.287 2.405-.238.839-2.71-1.587-3.216-.642-.506.946 3.49 2.056 3.522 2.064 1.29.33 4.568 1.028 5.713-.624m5.349 0c-.824-1.19-.766-2.082.365-3.194 1.13-1.112 1.789-2.738 1.789-2.738s.246-.945.806-.858.97 1.499-.202 2.362c-1.173.864.233 1.45.685.64.451-.812 1.683-2.896 2.322-3.295s1.089-.175.938.647-2.822 2.813-2.562 3.244 1.176-.506 1.176-.506 2.866-2.567 3.49-1.898-.473 1.23-2.037 2.16c-1.564.932-1.686 1.178-1.464 1.53s3.675-2.511 4-1.297c.323 1.214-3.524 1.567-3.287 2.405.238.839 2.71-1.587 3.216-.642.506.946-3.49 2.056-3.522 2.064-1.29.33-4.568 1.028-5.713-.624"],"nvidia":["#76B900","M8.948 8.798v-1.43a6.7 6.7 0 0 1 .424-.018c3.922-.124 6.493 3.374 6.493 3.374s-2.774 3.851-5.75 3.851c-.398 0-.787-.062-1.158-.185v-4.346c1.528.185 1.837.857 2.747 2.385l2.04-1.714s-1.492-1.952-4-1.952a6.016 6.016 0 0 0-.796.035m0-4.735v2.138l.424-.027c5.45-.185 9.01 4.47 9.01 4.47s-4.08 4.964-8.33 4.964c-.37 0-.733-.035-1.095-.097v1.325c.3.035.61.062.91.062 3.957 0 6.82-2.023 9.593-4.408.459.371 2.34 1.263 2.73 1.652-2.633 2.208-8.772 3.984-12.253 3.984-.335 0-.653-.018-.971-.053v1.864H24V4.063zm0 10.326v1.131c-3.657-.654-4.673-4.46-4.673-4.46s1.758-1.944 4.673-2.262v1.237H8.94c-1.528-.186-2.73 1.245-2.73 1.245s.68 2.412 2.739 3.11M2.456 10.9s2.164-3.197 6.5-3.533V6.201C4.153 6.59 0 10.653 0 10.653s2.35 6.802 8.948 7.42v-1.237c-4.84-.6-6.492-5.936-6.492-5.936z"],"perplexity":["#1FB8CD","M22.3977 7.0896h-2.3106V.0676l-7.5094 6.3542V.1577h-1.1554v6.1966L4.4904 0v7.0896H1.6023v10.3976h2.8882V24l6.932-6.3591v6.2005h1.1554v-6.0469l6.9318 6.1807v-6.4879h2.8882V7.0896zm-3.4657-4.531v4.531h-5.355l5.355-4.531zm-13.2862.0676 4.8691 4.4634H5.6458V2.6262zM2.7576 16.332V8.245h7.8476l-6.1149 6.1147v1.9723H2.7576zm2.8882 5.0404v-3.8852h.0001v-2.6488l5.7763-5.7764v7.0111l-5.7764 5.2993zm12.7086.0248-5.7766-5.1509V9.0618l5.7766 5.7766v6.5588zm2.8882-5.0652h-1.733v-1.9723L13.3948 8.245h7.8478v8.087z"],"meta":["#0467DF","M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z"],"sqlite":["#f5f5f7","M21.678.521c-1.032-.92-2.28-.55-3.513.544a8.71 8.71 0 0 0-.547.535c-2.109 2.237-4.066 6.38-4.674 9.544.237.48.422 1.093.544 1.561a13.044 13.044 0 0 1 .164.703s-.019-.071-.096-.296l-.05-.146a1.689 1.689 0 0 0-.033-.08c-.138-.32-.518-.995-.686-1.289-.143.423-.27.818-.376 1.176.484.884.778 2.4.778 2.4s-.025-.099-.147-.442c-.107-.303-.644-1.244-.772-1.464-.217.804-.304 1.346-.226 1.478.152.256.296.698.422 1.186.286 1.1.485 2.44.485 2.44l.017.224a22.41 22.41 0 0 0 .056 2.748c.095 1.146.273 2.13.5 2.657l.155-.084c-.334-1.038-.47-2.399-.41-3.967.09-2.398.642-5.29 1.661-8.304 1.723-4.55 4.113-8.201 6.3-9.945-1.993 1.8-4.692 7.63-5.5 9.788-.904 2.416-1.545 4.684-1.931 6.857.666-2.037 2.821-2.912 2.821-2.912s1.057-1.304 2.292-3.166c-.74.169-1.955.458-2.362.629-.6.251-.762.337-.762.337s1.945-1.184 3.613-1.72C21.695 7.9 24.195 2.767 21.678.521m-18.573.543A1.842 1.842 0 0 0 1.27 2.9v16.608a1.84 1.84 0 0 0 1.835 1.834h9.418a22.953 22.953 0 0 1-.052-2.707c-.006-.062-.011-.141-.016-.2a27.01 27.01 0 0 0-.473-2.378c-.121-.47-.275-.898-.369-1.057-.116-.197-.098-.31-.097-.432 0-.12.015-.245.037-.386a9.98 9.98 0 0 1 .234-1.045l.217-.028c-.017-.035-.014-.065-.031-.097l-.041-.381a32.8 32.8 0 0 1 .382-1.194l.2-.019c-.008-.016-.01-.038-.018-.053l-.043-.316c.63-3.28 2.587-7.443 4.8-9.791.066-.069.133-.128.198-.194Z"],"modelcontextprotocol":["#f5f5f7","M13.85 0a4.16 4.16 0 0 0-2.95 1.217L1.456 10.66a.835.835 0 0 0 0 1.18.835.835 0 0 0 1.18 0l9.442-9.442a2.49 2.49 0 0 1 3.541 0 2.49 2.49 0 0 1 0 3.541L8.59 12.97l-.1.1a.835.835 0 0 0 0 1.18.835.835 0 0 0 1.18 0l.1-.098 7.03-7.034a2.49 2.49 0 0 1 3.542 0l.049.05a2.49 2.49 0 0 1 0 3.54l-8.54 8.54a1.96 1.96 0 0 0 0 2.755l1.753 1.753a.835.835 0 0 0 1.18 0 .835.835 0 0 0 0-1.18l-1.753-1.753a.266.266 0 0 1 0-.394l8.54-8.54a4.185 4.185 0 0 0 0-5.9l-.05-.05a4.16 4.16 0 0 0-2.95-1.218c-.2 0-.401.02-.6.048a4.17 4.17 0 0 0-1.17-3.552A4.16 4.16 0 0 0 13.85 0m0 3.333a.84.84 0 0 0-.59.245L6.275 10.56a4.186 4.186 0 0 0 0 5.902 4.186 4.186 0 0 0 5.902 0L19.16 9.48a.835.835 0 0 0 0-1.18.835.835 0 0 0-1.18 0l-6.985 6.984a2.49 2.49 0 0 1-3.54 0 2.49 2.49 0 0 1 0-3.54l6.983-6.985a.835.835 0 0 0 0-1.18.84.84 0 0 0-.59-.245"],"lmstudio":["#f5f5f7","M14.025 0c3.492 0 5.237 0 6.571.68a6.24 6.24 0 0 1 2.725 2.724C24 4.738 24 6.484 24 9.975v4.05c0 3.492 0 5.237-.68 6.571a6.24 6.24 0 0 1-2.724 2.725c-1.334.679-3.08.679-6.571.679h-4.05c-3.492 0-5.237 0-6.571-.68A6.24 6.24 0 0 1 .68 20.597C0 19.262 0 17.516 0 14.025v-4.05c0-3.492 0-5.237.68-6.571A6.23 6.23 0 0 1 3.404.68C4.738 0 6.484 0 9.975 0zM7.688 16.313a1.313 1.313 0 0 0 0 2.625h11.625a1.313 1.313 0 0 0 0-2.625zm-3-3.75a1.313 1.313 0 0 0 0 2.624h11.625a1.313 1.313 0 0 0 0-2.624zm3-3.75a1.313 1.313 0 0 0 0 2.624h11.625a1.313 1.313 0 0 0 0-2.624zm-3-3.75a1.313 1.313 0 0 0 0 2.625h11.625a1.313 1.313 0 0 0 0-2.625z"],"_folder":["","M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"],"_brain":["","M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 0V7a3 3 0 0 0-3-3zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 0"],"_globe":["","M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z"],"_clock":["","M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2"],"_chip":["","M7 7h10v10H7zM10 2v3M14 2v3M10 19v3M14 19v3M2 10h3M2 14h3M19 10h3M19 14h3M10 10h4v4h-4z"],"_steps":["","M4 18h4v-4h4v-4h4V6h4"],"_play":["","M4 5h16v11H4zM9 20h6M10 8.5v4l3.5-2z"]};
  const LOGO_RX = [[/claude/, 'claude'], [/anthropic/, 'anthropic'], [/gemini/, 'googlegemini'], [/gemma|google/, 'google'], [/deepseek/, 'deepseek'], [/qwen|alibaba|huihui/, 'qwen'], [/ollama/, 'ollama'], [/openrouter/, 'openrouter'], [/mistral|mixtral|codestral/, 'mistralai'], [/grok|xai/, 'x'], [/github/, 'github'], [/\bgit\b/, 'git'], [/brave/, 'brave'], [/blender/, 'blender'], [/hugging/, 'huggingface'], [/nvidia|nemotron/, 'nvidia'], [/perplexity|sonar/, 'perplexity'], [/llama|meta/, 'meta'], [/sqlite/, 'sqlite'], [/lm ?studio/, 'lmstudio'],
    [/archivo|filesystem|files/, '_folder'], [/memoria|memory/, '_brain'], [/fetch|web|search|context7/, '_globe'], [/hora|time/, '_clock'], [/pensamiento|thinking/, '_steps'], [/playwright|navegador|browser/, '_play']];
  const logoFor = it => { const n = String(it.name || '').toLowerCase() + ' ' + String(it.ref || '').toLowerCase(); for (const [rx, id] of LOGO_RX) if (rx.test(n)) return id; return it.ref && String(it.ref).startsWith('local:') ? '_chip' : it.go === 'mcp' ? 'modelcontextprotocol' : null; };
  let dashSig = '', mapCv, aiCv; const USE = [];
  function refreshDash(force) {
    const st = store(); if (!st || !dash) return;
    const { local, cloud } = modelGroups(st);
    const cur = st.settings?.defaultModel || null;
    const sig = JSON.stringify([S.tab, cur, local.map(l => l.ref), cloud.map(c => [c.id, c.count]), (st.chats || []).slice(0, 6).map(c => [c.id, c.title]), (st.chats || []).length, (st.agents || []).length, (st.mcp || []).length]);
    if (!force && sig === dashSig) return;
    dashSig = sig;
    const isLocal = S.tab === 'local';
    const mc = isLocal ? '#34d399' : '#e0a043';
    dash.style.setProperty('--nx-mc', mc);
    dash.querySelectorAll('[data-seg] button').forEach(b => { b.classList.toggle('on', b.dataset.v === S.tab); b.style.setProperty('--nx-sc', mc); });

    const lab = modelLabel(st, cur);
    $('.nx-ai h2', dash).textContent = isLocal ? 'Local' : 'Nube';
    const nApi = cloud.reduce((a, c) => a + c.count, 0);
    $('.nx-ai .meta', dash).innerHTML = isLocal
      ? `<b>${local.length}</b> modelo${local.length === 1 ? '' : 's'} en este equipo${lab?.local ? `<br>Activo: <b>${esc(short(lab.name, 26))}</b>` : ''}`
      : `<b>${cloud.length}</b> proveedor${cloud.length === 1 ? '' : 'es'} · <b>${nApi}</b> modelos${lab && !lab.local ? `<br>Activo: <b>${esc(short(lab.name, 26))}</b>` : ''}`;
    FLOW.color = mc; FLOW.core = [CX0, CY0, 74]; FLOW.wires = [];

    const mcpOn = (st.mcp || []).filter(m => m.enabled !== false).length;
    $('[data-go=mcp]', dash).innerHTML = `<span style="width:6px;height:6px;border-radius:50%;background:#34d399;display:block"></span>${mcpOn} MCP`;
    $('.flowtxt', dash).textContent = isLocal
      ? `Tus datos se quedan en este equipo. Tienes ${local.length} modelo${local.length === 1 ? '' : 's'} local${local.length === 1 ? '' : 'es'}; toca uno para dejarlo como predeterminado.`
      : `Tus chats se guardan aquí. Las peticiones pueden ir a ${cloud.length} proveedor${cloud.length === 1 ? '' : 'es'} de API; toca uno para usar su modelo como predeterminado.`;

    // Mapa: núcleo "Tus datos" → modelos (arriba) y conectores/otros (abajo)
    let topItems = (isLocal ? local.map(l => ({ ref: l.ref, name: l.name })) : cloud.filter(c => c.first).map(c => ({ ref: c.first, name: c.name, prov: c.id })));
    const totalTop = topItems.length; if (totalTop > 4) topItems = [...topItems.slice(0, 3), { go: isLocal ? 'models' : 'providers', name: '+' + (totalTop - 3) + ' más' }];
    let botItems = [
      ...(isLocal ? cloud.map(c => ({ go: 'providers', name: c.name })) : local.map(l => ({ ref: l.ref, name: l.name }))).slice(0, 4),
      ...(st.mcp || []).map(m => ({ go: 'mcp', name: m.name || m.id })),
    ];
    const totalBot = botItems.length; if (totalBot > 6) botItems = [...botItems.slice(0, 5), { go: 'mcp', name: '+' + (totalBot - 5) + ' más' }];
    const warm = ['#f0885a', '#e0a043', '#d9649b', '#f5c26b', '#ef6f6c'], cool = ['#8b7bff', '#5b8def', '#3fa79a', '#a78bfa', '#3aa6c0'];
    const CX = CX0, CY = CY0;
    const mono = it => /^\+\d/.test(it.name) ? it.name.split(' ')[0] : (String(it.name).replace(/[^A-Za-z0-9]/g, '')[0] || '?').toUpperCase();
    const tile = (it, x, y, col, ly) => {
      const isDef = it.ref && cur && (it.ref === cur || (it.prov && cur.startsWith(it.prov + ':')));
      return `<g class="nx-chip nx-tile${isDef ? ' def' : ''}" ${it.ref ? `data-ref="${esc(it.ref)}" data-name="${esc(it.name)}"` : `data-go="${it.go}"`}><title>${esc(it.name)}</title>
        <rect x="${x - 17}" y="${y - 17}" width="34" height="34" rx="10"/><rect class="gl" x="${x - 17}" y="${y - 17}" width="34" height="34" rx="10" fill="${col}" opacity=".16" stroke="none"/>
        ${(() => { const id = /^\+\d/.test(it.name) ? null : logoFor(it), L = id && LOGO[id]; if (!L) return `<text class="mono" x="${x}" y="${y + 5}" text-anchor="middle" style="fill:${col}">${esc(mono(it))}</text>`; const tr = `transform="translate(${x - 9.5} ${y - 9.5}) scale(.79)"`; return id[0] === "_" ? `<path d="${L[1]}" ${tr} fill="none" stroke="${col}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>` : `<path d="${L[1]}" ${tr} fill="${L[0]}"/>`; })()}
        <text class="lb" x="${x}" y="${ly}" text-anchor="middle">${esc(short(String(it.name).replace(/\s*\(.*\)$/, ""), ly > 100 ? 9 : 11))}</text></g>`;
    };
    const nT = topItems.length, nB = botItems.length, TY = 70, BY = 208;
    const tx = j => nT > 1 ? 430 + j * (190 / (nT - 1)) : 525, bx = j => nB > 1 ? 318 + j * (302 / (nB - 1)) : 470;
    const topCols = isLocal ? cool : warm, botCols = isLocal ? warm : cool;
    let tiles = '';
    for (let i = 0; i < nT; i++) {            // la hebra de arriba va al mosaico más lejano
      const j = nT - 1 - i, y0 = CY - 6 - (nT - 1 - i) * 3.2, xv = 262 + i * 3.2, yh = 34 + i * 3.2;
      FLOW.wires.push({ path: rpath([[CX + 30, y0], [xv, y0], [xv, yh], [tx(j), yh], [tx(j), TY - 17]], 16), color: topCols[j % 5], c2: topCols[(j + 2) % 5] });
      tiles += tile(topItems[j], tx(j), TY, topCols[j % 5], 16);
    }
    for (let i = 0; i < nB; i++) {            // la hebra de abajo va al mosaico más cercano
      const j = nB - 1 - i, y0 = CY + 6 + i * 3.2;
      FLOW.wires.push({ path: rpath([[CX + 30, y0], [bx(j), y0], [bx(j), BY - 17]], 16), color: botCols[j % 5], c2: botCols[(j + 2) % 5] });
      tiles += tile(botItems[j], bx(j), BY, botCols[j % 5], BY + 34);
    }
    const emptyTop = !nT ? `<g class="nx-chip" data-go="${isLocal ? 'models' : 'providers'}"><rect x="390" y="54" width="240" height="30" rx="10"/><text x="406" y="73">${isLocal ? 'Aún no hay modelos locales · Descargar' : 'Aún no hay APIs · Añadir proveedor'}</text></g>` : '';
    const head = 'fill="#8e8e9c" font-size="8.5" font-weight="700" letter-spacing="1.8" font-family="var(--font)" text-anchor="end"';
    $('svg.map', dash).innerHTML = `
      <text x="${(nT ? tx(0) : 390) - 30}" y="${TY + 3}" ${head}>${isLocal ? 'MODELOS' : 'PROVEEDORES'}</text>
      ${nB ? `<text x="${bx(0) - 30}" y="${BY + 3}" ${head}>${isLocal ? 'APIS' : 'LOCALES'}</text>` : ''}
      ${tiles}${emptyTop}
      <rect x="${CX - 52}" y="${CY - 12}" width="104" height="24" rx="12" fill="#0a0a0ecc" stroke="#ffffff30"/>
      <text x="${CX}" y="${CY + 4}" text-anchor="middle" fill="#f5f5f7" font-size="11" font-weight="700" font-family="var(--font)">Tus datos · ${(st.chats || []).length}</text>`;

    const h = new Date().getHours();
    const name = $('.side-user .ellipsis')?.textContent?.trim() || '';
    $('.nx-h h1', dash).textContent = (h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches') + (name ? ', ' + name : '') + '.';

    const set = (k, v, d) => { $(`[data-s=${k}]`, dash).textContent = v; $(`[data-d=${k}]`, dash).textContent = d; };
    const chats = st.chats || [];
    set('chats', chats.length, chats[0] ? 'Última: hace ' + ago(chats[0].updatedAt || chats[0].updated || chats[0].createdAt) : 'Empieza tu primera conversación');
    set('local', local.length, local.length ? gb(local.reduce((a, l) => a + l.size, 0)) + ' en disco' : 'Descarga uno recomendado para tu equipo');
    set('apis', cloud.length, cloud.length ? nApi + ' modelos disponibles' : 'Conecta OpenAI, Claude, OpenRouter…');
    set('agents', (st.agents || []).length, mcpOn + ' servidores MCP');
    $('[data-l=recent]', dash).innerHTML = chats.length
      ? chats.slice(0, 6).map(c => `<button data-chat="${esc(c.id)}">${I.chat}<span>${esc(c.title || 'Chat sin título')}</span><time>${ago(c.updatedAt || c.updated || c.createdAt)}</time></button>`).join('')
      : '<div class="nx-empty">Aún no hay conversaciones.</div>';
  }

  let liveBusy = false, liveAt = 0;
  async function pollLive() {
    if (liveBusy || !dash?.isConnected || !S.dash) return;
    liveBusy = true; liveAt = Date.now();
    try {
      const st = store(), hw = st?.hw;
      let live = null;
      try { live = await call('hw.live'); } catch {}
      const g = (live?.gpus || hw?.gpus || [])[0], g0 = (hw?.gpus || [])[0];
      const ram = live?.ram || hw?.ram;
      const put = (k, used, total, sub) => {
        const u = $(`[data-u=${k}]`, dash); if (!u) return;
        const ok = total > 0, p = ok ? Math.round(used / total * 100) : 0;
        const U0 = USE.find(x => x.k === k); if (U0) { U0.to = p; U0.ok = ok; if (!ok) { U0.shown = -1; U0.n.firstChild.nodeValue = '–'; } }
        $('.s', u).textContent = ok ? `${gb(used)} de ${gb(total)}${sub ? ' · ' + sub : ''}` : 'Sin datos';
      };
      const vt = g?.vram || g0?.vram || 0, vu = g?.used ?? (vt && g?.free != null ? vt - g.free : 0);
      put('vram', vu, vt, short((g0?.name || '').replace(/NVIDIA GeForce |AMD Radeon /, ''), 16));
      const rt = ram?.total || hw?.ram?.total || 0, ru = ram?.used ?? (rt && ram?.free != null ? rt - ram.free : 0);
      put('ram', ru, rt, hw?.ram?.type || '');
    } finally { liveBusy = false; }
  }

  /* ---------- chat: barra de pestañas, panel de chats y portada ---------- */
  function buildChat() {
    try { S.chatsOpen = localStorage.getItem('nexo.nxChatsOpen') !== '0'; } catch { S.chatsOpen = true; }
    hero = el('div', 'nx-hero', '<div class="tile"><span class="logo-mark lg"></span></div><h1>Pregunta lo que quieras.</h1><p>Chatea con tus modelos locales o en la nube. Trae tus archivos, tu memoria y tus herramientas a la conversación.</p>');
    chatbar = el('div', 'nx-chatbar', `<button data-cb="panel" class="ic" title="Mostrar u ocultar tus chats">${I.panel}</button><div class="ags"></div>
      <button data-cb="new" class="pill">${I.plus}Nuevo chat</button><button data-cb="voice" class="pill v">${I.wave}<span>Voz</span></button>
      <span class="sp"></span>
      <div class="ctx" title="Contexto: deja que Nexo use tus servicios conectados cuando se lo pidas"><span>Contexto</span><button data-cb="ctx" class="sw" role="switch"><i></i></button></div>
      <div class="ctx" title="Pensar: si lo apagas, los modelos locales responden directo, sin razonar antes (más rápido)"><span>Pensar</span><button data-cb="think" class="sw" role="switch"><i></i></button></div>
      <div class="cons"></div>
      <button data-cb="quick" class="pill q" title="Chat rápido: empieza a escribir ya">${I.chat}<span>Chat rápido</span></button><button data-cb="new" class="pill n2">${I.plus}<span>Nuevo chat</span></button>`);
    call('connectors.list').then(r => { if (r?.items) { CON.items = r.items; CON.context = r.context; CON.on = r.on; chatSig = ''; } }).catch(() => {});
    chatbar.addEventListener('click', e => {
      const st = store(); if (!st) return;
      const ag = e.target.closest('[data-ag]')?.dataset.ag;
      if (ag) {
        const chat = st.currentChatId && st.chatCache?.[st.currentChatId];
        if (chat) safe(() => st.updateChat(chat.id, { agentId: ag })); else safe(() => st.saveSettings({ defaultAgent: ag }));
        chatSig = ''; return;
      }
      const con = e.target.closest('[data-con]')?.dataset.con;
      if (con) {
        const on = CON.on.includes(con) ? CON.on.filter(x => x !== con) : [...CON.on, con];
        const it = CON.items.find(x => x.id === con);
        saveCon({ on, ...(on.length > CON.on.length ? { context: true } : {}) });
        st.toast?.(on.includes(con) ? it.name + ' activado: Nexo lo abrirá con tu sesión cuando se lo pidas.' : it.name + ' desactivado.', on.includes(con) ? 'success' : 'info', 3500);
        return;
      }
      const cb = e.target.closest('[data-cb]')?.dataset.cb;
      if (cb === 'ctx') saveCon({ context: !CON.context });
      else if (cb === 'think') {
        const chat = st.currentChatId && st.chatCache?.[st.currentChatId];
        const cur = chat?.reasoningEffort || st.settings?.reasoningEffort || 'auto';
        const next = cur === 'none' ? 'auto' : 'none';
        safe(() => st.saveSettings({ reasoningEffort: next }));
        if (chat) safe(() => st.updateChat(chat.id, { reasoningEffort: next }));
        st.toast?.(next === 'none' ? 'Pensar desactivado: los modelos responden directo.' : 'Pensar activado.', 'info', 3000);
        chatSig = '';
      }
      else if (cb === 'quick') { safe(() => st.openChat(null)); setTimeout(() => $('.composer textarea')?.focus(), 200); }
      else if (cb === 'panel') { S.chatsOpen = !S.chatsOpen; try { localStorage.setItem('nexo.nxChatsOpen', S.chatsOpen ? '1' : '0'); } catch {} mount(); }
      else if (cb === 'new') safe(() => st.openChat(null));
      else if (cb === 'voice') { if (S.mode === 'off') startVoice(); else endVoice(); }
      else if (cb === 'mcp') safe(() => st.setView('mcp'));
    });
    chatsPanel = el('div', 'nx-chats', `<div class="hd"><span>Tus chats</span><button data-cp="close" title="Ocultar">${I.x}</button></div>
      <button class="new" data-cp="new">${I.plus}Nuevo chat</button><input placeholder="Buscar en tus chats…" spellcheck="false"><div class="ls"></div>`);
    $('input', chatsPanel).oninput = () => { chatSig = ''; refreshChatUi(); };
    const onChatsClick = e => {
      const st = store(); if (!st) return;
      const del = e.target.closest('[data-del]')?.dataset.del;
      if (del) {
        e.stopPropagation();
        const c = (st.chats || []).find(x => x.id === del);
        if (confirm('¿Eliminar el chat "' + (c?.title || 'sin título') + '"? No se puede deshacer.')) { safe(() => st.deleteChat(del)); chatSig = ''; }
        return;
      }
      const ren = e.target.closest('[data-ren]')?.dataset.ren;
      if (ren) {
        e.stopPropagation();
        const sp = e.target.closest('button').querySelector('span'), old = sp.textContent;
        sp.contentEditable = 'plaintext-only'; sp.classList.add('ed'); sp.focus();
        const r = document.createRange(); r.selectNodeContents(sp); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
        editing = true;
        const done = (save) => {
          if (!editing) return; editing = false;
          const t = sp.textContent.replace(/\s+/g, ' ').trim();
          sp.contentEditable = 'false'; sp.classList.remove('ed');
          if (save && t && t !== old) safe(() => st.updateChat(ren, { title: t })); else sp.textContent = old;
          chatSig = '';
        };
        sp.onkeydown = (k) => { k.stopPropagation(); if (k.key === 'Enter') { k.preventDefault(); done(true); } else if (k.key === 'Escape') done(false); };
        sp.onblur = () => done(true);
        return;
      }
      if (editing) return;
      const id = e.target.closest('[data-chat]')?.dataset.chat;
      if (id) { safe(() => st.openChat(id)); return; }
      const cp = e.target.closest('[data-cp]')?.dataset.cp;
      if (cp === 'new') safe(() => st.openChat(null));
      else if (cp === 'close') { S.chatsOpen = false; try { localStorage.setItem('nexo.nxChatsOpen', '0'); } catch {} mount(); }
    };
    chatsPanel.addEventListener('click', onChatsClick);
    chatsInline = el('div', 'nx-chats-inline', '<div class="hd"><span>Tus chats</span></div><div class="ls"></div>');
    chatsInline.addEventListener('click', onChatsClick);
  }
  let chatSig = '', editing = false;
  // Conectores de contexto (Gmail, Calendar…): el catálogo y el estado viven en los ajustes de la app.
  const CON = { items: [], context: true, on: [] };
  const CI = {
    gmail: '<svg viewBox="0 0 24 24"><path d="M2.5 6.2v11.6h3.6V11l5.9 4.3 5.9-4.3v6.8h3.6V6.2L12 13z" fill="#ea4335"/><path d="M2.5 6.2v11.6h3.6V8.8z" fill="#4285f4"/><path d="M21.500 6.2v11.6h-3.6V8.8z" fill="#34a853"/></svg>',
    gcal: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3.5" fill="#4285f4"/><rect x="6.5" y="6.5" width="11" height="11" rx="1" fill="#fff"/><text x="12" y="15.3" font-size="7.5" font-weight="800" text-anchor="middle" fill="#4285f4" font-family="Arial">31</text></svg>',
    gdrive: '<svg viewBox="0 0 24 24"><path d="M8.6 3.5h6.8l6.1 10.4h-6.8z" fill="#fbbc04"/><path d="M8.600 3.5 2.5 13.900l3.400 5.900 6.100-10.400z" fill="#34a853"/><path d="M5.9 19.800h12.200l3.400-5.900H9.300z" fill="#4285f4"/></svg>',
    outlook: '<svg viewBox="0 0 24 24"><rect x="9" y="5" width="12.500" height="14" rx="2" fill="#28a8ea"/><rect x="2.500" y="6.500" width="11" height="11" rx="2" fill="#0f6cbd"/><circle cx="8" cy="12" r="2.700" fill="none" stroke="#fff" stroke-width="1.700"/></svg>',
    notion: '<svg viewBox="0 0 24 24"><rect x="3.500" y="3.500" width="17" height="17" rx="3" fill="#fff"/><path d="M9 16.500v-9l6 9v-9" fill="none" stroke="#111" stroke-width="1.900" stroke-linejoin="round" stroke-linecap="round"/></svg>',
    slack: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="3" height="8.500" rx="1.500" fill="#36c5f0"/><rect x="12.500" y="9" width="8.500" height="3" rx="1.500" fill="#2eb67d"/><rect x="12" y="12.500" width="3" height="8.500" rx="1.500" fill="#ecb22e"/><rect x="3" y="12" width="8.500" height="3" rx="1.500" fill="#e01e5a"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 0 0-7.700 13.600L3 21l4.600-1.200A9 9 0 1 0 12 3z" fill="#25d366"/><path d="M9 8.200c.500 2.800 2.300 4.900 5.600 6.300l1.300-1.400-1.900-1-.800.800c-1.100-.500-1.900-1.300-2.400-2.400l.800-.800-.900-1.900z" fill="#fff"/></svg>',
    github: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.500" fill="#f5f5f7"/><path d="M9.800 19.500v-2.200c-2.500.600-3.100-1.100-3.100-1.100-.400-1-1-1.300-1-1.300M14.200 19.500v-3c0-.900-.300-1.400-.700-1.700 2.200-.300 3.700-1.200 3.700-4 0-.800-.300-1.500-.800-2.100.100-.500.200-1.300-.200-2.100 0 0-.800-.200-2.300.900a7.500 7.500 0 0 0-3.800 0c-1.500-1.100-2.300-.900-2.300-.900-.400.800-.300 1.600-.200 2.100-.500.600-.800 1.300-.800 2.100 0 2.800 1.500 3.700 3.700 4-.3.300-.6.800-.700 1.500" fill="none" stroke="#111" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    plug: '<svg viewBox="0 0 24 24"><path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };
  function saveCon(patch) {
    const st = store(); if (!st) return;
    Object.assign(CON, patch); chatSig = '';
    safe(() => st.saveSettings({ connectors: { context: CON.context, on: CON.on } }));
    refreshChatUi();
  }
  function refreshChatUi() {
    const st = store(); if (!st || !chatbar?.isConnected || editing) return;
    const chat = st.currentChatId && st.chatCache?.[st.currentChatId];
    const agId = chat?.agentId || st.settings?.defaultAgent;
    const q = ($('input', chatsPanel).value || '').toLowerCase().trim();
    const all = st.agents || [], act = all.find(a => a.id === agId);
    let ags = all.slice(0, 2); if (act && !ags.includes(act)) ags = [all[0], act];
    const chats = st.chats || [], run = st.running instanceof Set ? [...st.running] : [];
    const mcpOn = (st.mcp || []).filter(m => m.enabled !== false).length;
    const thinkOn = (chat?.reasoningEffort || st.settings?.reasoningEffort || 'auto') !== 'none';
    const sig = JSON.stringify([thinkOn, agId, ags.map(a => [a.id, a.name, a.color, a.model]), q, st.currentChatId, chats.slice(0, 120).map(c => [c.id, c.title]), mcpOn, S.mode !== 'off', run, CON.context, CON.on, CON.items.length]);
    if (sig === chatSig) return;
    chatSig = sig;
    $('.ags', chatbar).innerHTML = ags.map(a => { const sub = a.model ? modelLabel(st, a.model)?.name : ''; return `<button class="ag${a.id === agId ? ' on' : ''}" data-ag="${esc(a.id)}" title="${esc(a.description || a.name)}"><i style="background:${esc(a.color || '#7a4be0')}">${esc((a.name || '?')[0])}</i><span>${esc(a.name)}${sub ? `<small>${esc(short(sub.split('/').pop(), 18))}</small>` : ''}</span></button>`; }).join('');
    const vb = $('[data-cb=voice]', chatbar); vb.classList.toggle('on', S.mode !== 'off'); vb.lastChild.textContent = S.mode !== 'off' ? 'Terminar voz' : 'Voz';
    const tw = $('[data-cb=think]', chatbar); tw.classList.toggle('on', thinkOn); tw.setAttribute('aria-checked', thinkOn);
    const sw = $('[data-cb=ctx]', chatbar); sw.classList.toggle('on', CON.context); sw.setAttribute('aria-checked', CON.context);
    const cons = $('.cons', chatbar); cons.classList.toggle('off', !CON.context);
    cons.innerHTML = CON.items.map(c => { const on = CON.on.includes(c.id); return `<button class="con${on ? ' on' : ''}" data-con="${esc(c.id)}" title="${esc(c.name)} · ${on ? 'activo (clic para desactivar)' : 'clic para activar'}">${CI[c.id] || esc(c.name[0])}</button>`; }).join('') +
      `<button class="con mcp${mcpOn ? ' on' : ''}" data-cb="mcp" title="${mcpOn} servidor${mcpOn === 1 ? '' : 'es'} MCP · abrir conectores MCP">${CI.plug}${mcpOn ? `<b>${mcpOn}</b>` : ''}</button>`;
    const list = chats.filter(c => !q || String(c.title || '').toLowerCase().includes(q)).slice(0, 120);
    $('.ls', chatsPanel).innerHTML = list.length
      ? list.map(c => `<button data-chat="${esc(c.id)}" class="${c.id === st.currentChatId ? 'on' : ''}" title="${esc(c.title || '')}"><span>${esc(c.title || 'Chat sin título')}</span>${run.includes(c.id) ? '<em></em>' : `<time>${ago(c.updatedAt || c.updated || c.createdAt)}</time>`}<i data-ren="${esc(c.id)}" title="Renombrar">${I.pen}</i><i data-del="${esc(c.id)}" title="Eliminar">${I.trash}</i></button>`).join('')
      : `<div class="nx-empty">${q ? 'Nada coincide con tu búsqueda.' : 'Aún no hay conversaciones.'}</div>`;
  }

  /* ---------- banner de voz en el chat ---------- */
  function buildBanner() {
    banner = el('div', 'nx-banner', `<canvas class="nx-gl"></canvas>
      <div class="orbph" title="Toca para interrumpir"></div>
      <div class="tx"><div class="st"></div><div class="big"></div>
        <div class="btns"><button data-b="end">${I.stop}Terminar</button><button data-b="mic"></button><button data-b="snd"></button><canvas class="mt"></canvas></div></div>
      <div class="opt"><div class="r"><span>Voz</span><div class="vrow"><select data-o="voice"></select><button data-o="play" title="Escuchar esta voz">${I.play}</button></div></div><div class="r"><span>Velocidad</span><b data-o="ratev"></b></div><input data-o="rate" type="range" min="0.7" max="1.6" step="0.05"><div class="r"><span>Humor</span><b data-o="humorv"></b></div><input data-o="humor" type="range" min="0" max="1" step="0.05"><a data-o="rules">Ver reglas de Navy</a></div>`);
    $('[data-o=humor]', banner).oninput = e => { pct(e.target); $('[data-o=humorv]', banner).textContent = humorName(+e.target.value); };
    $('[data-o=humor]', banner).onchange = e => saveVoice({ humor: +e.target.value });
    $('[data-o=rules]', banner).onclick = () => safe(() => store().setView('agents'));
    // Selector del modelo de NAVY: local (RAM) o cualquiera de tus modelos por API
    {
      const rules = $('[data-o=rules]', banner);
      const row = el('div', 'r', '<span>Modelo de NAVY</span>');
      const nsel = document.createElement('select'); nsel.dataset.o = 'nmodel'; nsel.title = 'Modelo que habla contigo en modo voz (local en RAM o por API)'; nsel.style.cssText = 'width:100%;margin:4px 0 8px';
      rules.parentNode.insertBefore(row, rules); rules.parentNode.insertBefore(nsel, rules);
      nsel.onchange = e => {
        saveVoice({ jarvisModel: e.target.value });
        try { localStorage.removeItem('nexo.jarvisChat'); } catch { }
        const st = store(); const lb = modelLabel(st, e.target.value);
        st?.toast?.('NAVY usará ' + (lb ? lb.name + (lb.local ? ' (local)' : ' (' + lb.prov + ')') : 'el modelo predeterminado') + ' en su próxima conversación.', 'info', 3500);
      };
      const syncNavyModel = () => {
        const st = store(); if (!st || !nsel.isConnected) return;
        const cur = st.settings?.voice?.jarvisModel || '';
        const sig = JSON.stringify([cur, (st.localModels || []).length, (st.providers || []).map(p => [p.id, (p.models || []).length, p.enabled])]);
        if (sig === nsel.dataset.sig) return; nsel.dataset.sig = sig;
        const opt = (v, t) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`;
        let h = opt('', 'Predeterminado de Nexo');
        const locals = st.localModels || [];
        if (locals.length) h += '<optgroup label="Local (este equipo)">' + locals.map(m => opt('local:' + m.id, m.name || m.id)).join('') + '</optgroup>';
        for (const p of st.providers || []) {
          if (p.enabled === false || !(p.models || []).length) continue;
          h += `<optgroup label="${esc((p.name || p.id) + ' (API)')}">` + p.models.slice(0, 800).map(m => opt(p.id + ':' + m.id, m.name || m.id)).join('') + '</optgroup>';
        }
        nsel.innerHTML = h;
      };
      setInterval(syncNavyModel, 2000); setTimeout(syncNavyModel, 500);
    }
    bcv = makeOrb($('canvas', banner)); bcx = $('.orbph', banner); addFxBtn(banner); meter = $('canvas.mt', banner);
    bcx.onclick = () => { if (S.mode === 'off') startVoice(); else if (S.status === 'speaking') interrupt(); else if (S.paused) setPaused(false); };
    $('[data-b=end]', banner).onclick = () => { if (S.mode === 'off') startVoice(); else endVoice(); };
    $('[data-b=mic]', banner).onclick = () => { if (S.mode === 'off') startVoice(); else setPaused(!S.paused); };
    $('[data-b=snd]', banner).onclick = () => { S.soundOff = !S.soundOff; if (S.soundOff) interrupt(); };
    $('[data-o=rate]', banner).onchange = e => saveVoice({ rate: +e.target.value });
    $('[data-o=rate]', banner).oninput = e => { pct(e.target); $('[data-o=ratev]', banner).textContent = (+e.target.value).toFixed(2) + '×'; };
    $('[data-o=voice]', banner).onchange = e => {
      const v = e.target.value; voiceSig = '';
      if (v.startsWith('sys:')) { saveVoice({ tts: 'system', systemVoice: v.slice(4) }); setTimeout(sample, 400); }
      else if (v.startsWith('piper:')) usePiper(v.slice(6));
    };
    $('[data-o=play]', banner).onclick = sample;
  }
  let voiceSig = '', RT = null, rtAt = 0, piperBusy = '';
  const pct = x => x.style.setProperty('--p', ((x.value - x.min) / (x.max - x.min) * 100).toFixed(1) + '%');
  const humorName = v => v < 0.2 ? 'Serio' : v < 0.45 ? 'Sobrio' : v < 0.7 ? 'Ingenioso' : v < 0.9 ? 'Bromista' : 'Sarcástico';
  async function loadRt() { rtAt = Date.now(); try { RT = await call('rt.get'); } catch {} }
  // Di una frase de muestra con la voz elegida y devuelve el micrófono al terminar.
  function sample() {
    const u = ui(); if (!u.tts) return;
    safe(() => { u.tts.stop(); u.tts.speak('Hola, soy Nexo. Así suena esta voz.'); });
    const iv = setInterval(() => { if (!u.tts.playing) { clearInterval(iv); if (S.mode !== 'off') safe(() => u.resume?.()); } }, 300);
  }
  // Instala el motor Piper y la voz si faltan (descargas propias de la app) y la deja activa.
  async function usePiper(id) {
    if (piperBusy) return;
    piperBusy = id;
    const st = store(), has = () => RT?.piper?.installed && (RT.installedVoices?.piper || []).includes(id);
    try {
      await loadRt();
      if (!has()) {
        const v = (RT?.piperVoices || []).find(x => x.id === id);
        st.toast('Descargando ' + (RT?.piper?.installed ? '' : 'el motor Piper (21 MB) y ') + 'la voz' + (v?.mb ? ' (' + v.mb + ' MB)' : '') + '…', 'info', 9000);
        if (!RT?.piper?.installed) await call('rt.installPiper');
        if (!(RT?.installedVoices?.piper || []).includes(id)) await call('rt.piperVoice', id);
        const t0 = Date.now();
        while (Date.now() - t0 < 900000) { await new Promise(r => setTimeout(r, 1500)); await loadRt(); if (has()) break; }
        if (!has()) throw new Error('la descarga no terminó; revisa Modelos → Descargas');
      }
      await st.saveSettings({ voice: { ...(store().settings?.voice || {}), tts: 'piper', piperVoice: id } });
      st.toast('Voz lista', 'success');
      setTimeout(sample, 300);
    } catch (e) { st.toast('No se pudo instalar la voz: ' + (e?.message || e), 'error', 8000); }
    finally { piperBusy = ''; voiceSig = ''; }
  }
  function fillVoices() {
    const v = store()?.settings?.voice || {};
    const sel = $('[data-o=voice]', banner);
    if (Date.now() - rtAt > 5000) loadRt();
    let voices = []; try { voices = speechSynthesis.getVoices(); } catch {}
    const lang = (v.language || 'es').slice(0, 2);
    voices = [...voices.filter(x => x.lang?.startsWith(lang)), ...voices.filter(x => !x.lang?.startsWith(lang))].slice(0, 30);
    const pv = RT?.piperVoices || [], inst = new Set(RT?.installedVoices?.piper || []);
    const sig = [v.tts, v.systemVoice, v.piperVoice, voices.length, pv.length, [...inst].join(','), piperBusy].join('|');
    if (sig !== voiceSig && document.activeElement !== sel) {
      voiceSig = sig;
      const other = { openai: 'OpenAI · ' + (v.openaiVoice || ''), elevenlabs: 'ElevenLabs', eleven: 'ElevenLabs' }[v.tts];
      const sysCur = v.tts === 'system' || !v.tts;
      sel.innerHTML = (other ? `<option value="keep" selected>${esc(other)}</option>` : '') +
        (pv.length ? '<optgroup label="Piper · natural, sin internet">' + pv.map(x => `<option value="piper:${esc(x.id)}" ${(v.tts === 'piper' && x.id === v.piperVoice) || piperBusy === x.id ? 'selected' : ''}>${piperBusy === x.id ? '⏳ ' : inst.has(x.id) ? '✓ ' : '↓ '}${esc(x.label.replace('Español', 'Esp.').replace('Inglés', 'Ing.'))}${inst.has(x.id) || !x.mb ? '' : ' · ' + x.mb + ' MB'}</option>`).join('') + '</optgroup>' : '') +
        '<optgroup label="Voces de Windows">' + voices.map((x, i) => `<option value="sys:${esc(x.name)}" ${sysCur && !piperBusy && (x.name === v.systemVoice || (!v.systemVoice && i === 0)) ? 'selected' : ''}>${esc(x.name.replace(/^Microsoft /, '').replace(/ - .*/, ''))}</option>`).join('') + '</optgroup>';
      sel.disabled = !!piperBusy;
    }
    const r = $('[data-o=rate]', banner);
    if (document.activeElement !== r) { r.value = v.rate || 1; $('[data-o=ratev]', banner).textContent = (+(v.rate || 1)).toFixed(2) + '×'; }
    for (const x of banner.querySelectorAll('.opt input[type=range]')) pct(x);
    const hu = $('[data-o=humor]', banner), hv = v.humor ?? 0.5;
    if (document.activeElement !== hu) { hu.value = hv; $('[data-o=humorv]', banner).textContent = humorName(hv); pct(hu); }
  }

  /* ---------- montaje (se repone si React quita algo) ---------- */
  function mount() {
    const foot = $('.side-foot');
    if (foot?.parentElement) {
      const host = foot.parentElement;
      if (card.parentElement !== host || card.nextElementSibling !== foot) host.insertBefore(card, foot);
      card.classList.toggle('mini', host.getBoundingClientRect().width < 150);
    }
    const nav = $('.side-nav');
    if (nav) {
      if (nav.firstElementChild !== dashBtn) nav.insertBefore(dashBtn, nav.firstElementChild);
      if (dashBtn.nextElementSibling !== chatsBtn) nav.insertBefore(chatsBtn, dashBtn.nextElementSibling);
      if (chatsBtn.nextElementSibling !== botsBtn) nav.insertBefore(botsBtn, chatsBtn.nextElementSibling);
      for (const b of nav.children) {
        if (b === dashBtn || b === chatsBtn || b.dataset.nxSec) continue;
        if ($('.side-label', b)?.textContent.trim() === 'Modelos') b.dataset.nxSec = 'HERRAMIENTAS';
      }
    }
    dashBtn.classList.toggle('active', S.dash);
    chatsBtn.classList.toggle('active', !!S.cpage);
    botsBtn.classList.toggle('active', !!S.bpage);
    const tb = $('.titlebar');
    if (tb) {
      if (tb.firstElementChild !== crumb) tb.insertBefore(crumb, tb.firstElementChild);
      const meters = $('.nexo-clock', tb) || $('.titlebar-meters', tb) || $('.win-controls-space', tb);
      if (meters && top.nextElementSibling !== meters) tb.insertBefore(top, meters);
    }
    const main = $('main.main');
    if (main) {
      if (S.dash && dash.parentElement !== main) main.appendChild(dash);
      if (!S.dash && dash.parentElement) dash.remove();
      if (S.cpage && chatsPage.parentElement !== main) main.appendChild(chatsPage);
      if (!S.cpage && chatsPage.parentElement) chatsPage.remove();
      if (S.cpage) refreshChatsPage();
      if (S.bpage && botsPage.parentElement !== main) main.appendChild(botsPage);
      if (!S.bpage && botsPage.parentElement) botsPage.remove();
      const inChat = !S.dash && store()?.view === 'chat';
      const cm = inChat ? $('.chat-main', main) : null, cl = inChat ? $('.chat-layout', main) : null, wel = inChat ? $('.welcome', main) : null;
      // La barra va a todo el ancho, por encima del panel "Tus chats" y de la conversación.
      if (cl?.parentElement) { if (cl.previousElementSibling !== chatbar) cl.parentElement.insertBefore(chatbar, cl); } else if (chatbar.parentElement) chatbar.remove();
      if (wel) { if (wel.firstElementChild !== hero) wel.insertBefore(hero, wel.firstElementChild); } else if (hero.parentElement) hero.remove();
      if (cl && S.chatsOpen) { if (cl.firstElementChild !== chatsPanel) cl.insertBefore(chatsPanel, cl.firstElementChild); } else if (chatsPanel.parentElement) chatsPanel.remove();
      document.body.classList.toggle('nx-chats-on', !!chatsPanel.parentElement);
      const wantBanner = !!cm; // el panel de voz está siempre en el chat, como en la referencia
      if (wantBanner) { if (cm.firstElementChild !== banner) { cm.insertBefore(banner, cm.firstElementChild); fillVoices(); } }
      else if (banner.parentElement) banner.remove();
      if (cm) {
        if (banner.nextElementSibling !== chatsInline) { banner.after(chatsInline); chatSig = ''; }
        const stI = store(), chI = stI?.currentChatId && stI.chatCache?.[stI.currentChatId];
        chatsInline.classList.toggle('empty', !(chI?.messages?.length));
      } else if (chatsInline.parentElement) chatsInline.remove();
      if (chatbar.parentElement) refreshChatUi();
      const comp = !S.dash && store()?.view === 'chat' ? $('.composer', main) : null;
      if (comp?.parentElement) { if (route.nextElementSibling !== comp) comp.parentElement.insertBefore(route, comp); }
      else if (route.parentElement) route.remove();
      const ta = comp && $('textarea', comp); if (ta && ta.placeholder.startsWith('¿En qué')) ta.placeholder = 'Pregunta lo que quieras…';
      safe(() => mountBots(main));
    }
  }

  /* ---------- sincronización por fotograma ---------- */
  function sync() {
    const st = store();
    const v = st?.voice;
    if (v) { S.mode = v.mode; S.status = v.status; }
    if (S.mode === 'off') { S.paused = false; S.soundOff = false; document.body.classList.remove('nx-voice-full'); }
    const u = ui();
    if (S.paused && u.ref?.mic) u.ref.mic.paused = true;
    if (S.soundOff && u.tts?.playing) interrupt();
    S.level = S.mode !== 'off' && !S.paused ? Math.min(1, +u.level || 0) : 0;

    // Si la app cambia de vista o de chat por su cuenta (paleta, atajos, agente), se cierra el dashboard.
    if (st) {
      if (S.lastView !== null && (st.view !== S.lastView || st.currentChatId !== S.lastChat)) { if (S.dash) showDash(false); if (S.cpage) showChats(false); }
      S.lastView = st.view; S.lastChat = st.currentChatId;
    }

    const key = S.mode === 'off' ? 'idle' : S.paused ? 'paused' : (PAL[S.status] ? S.status : 'listening');
    const pal = PAL[key];
    for (const n of [card, pill, banner]) n.style.setProperty('--nx-c1', pal[0]);

    const wake = st?.settings?.voice?.wakeWord || 'Navy';
    let text = S.prep ? 'Preparando la voz…' : 'Hablar con Nexo';
    if (S.mode !== 'off') text = S.paused ? 'En pausa' : ((TXT[S.mode] || TXT.conversation)[S.status] || 'En vivo').replace('{w}', wake);
    if (label.textContent !== text) label.textContent = text;
    const c = S.mode === 'off' ? 'Toca el orbe y habla' : (S.status === 'speaking' || S.status === 'thinking' ? (u.bot || u.user) : u.user) || '';
    const cs = String(c).replace(/\s+/g, ' ');
    const csShort = cs.slice(-70);
    if (cap.textContent !== csShort) cap.textContent = csShort;

    const live = S.mode !== 'off';
    bVol.disabled = S.status !== 'speaking'; bPause.disabled = !live; bEnd.disabled = !live;
    bPause.classList.toggle('on', S.paused);
    if (bPause.dataset.i !== String(+S.paused)) { bPause.innerHTML = S.paused ? I.play : I.pause; bPause.dataset.i = String(+S.paused); bPause.title = S.paused ? 'Reanudar el micrófono' : 'Pausar el micrófono'; }
    bJ.classList.toggle('on', S.mode === 'jarvis');

    const showPill = live && !document.body.classList.contains('nx-voice-full');
    if (showPill && !pill.parentElement) document.body.appendChild(pill);
    if (!showPill && pill.parentElement) pill.remove();
    if (showPill && pillTxt.textContent !== text) pillTxt.textContent = text;

    // Barra superior
    tVoice.classList.toggle('on', live);
    tChat.classList.toggle('on', !S.dash && st?.view === 'chat');
    if (st) {
      const chat = st.currentChatId && st.chatCache?.[st.currentChatId];
      const lab = modelLabel(st, (!S.dash && chat?.model) || st.settings?.defaultModel);
      const html = lab ? `${lab.local ? I.chip : I.cloud}<b>${lab.local ? 'Local' : 'Nube'}</b><span>${esc(short(lab.name, 24))}</span>` : `${I.chip}<span>Elegir modelo</span>`;
      if (tModel.dataset.h !== html) { tModel.innerHTML = html; tModel.dataset.h = html; tModel.style.setProperty('--nx-mc', lab ? (lab.local ? '#34d399' : '#e0a043') : '#8e8e9c'); tModel.title = lab ? (lab.local ? 'Modelo local: ' : 'Modelo en la nube: ') + lab.name : 'Elegir modelo'; }
      if (route.parentElement) {
        const rc = lab ? (lab.local ? '#34d399' : '#e0a043') : '#8e8e9c';
        const rh = lab ? (lab.local ? '<b>Local</b>: se queda en este equipo · ' + esc(short(lab.name, 34)) : '<b>Nube</b>: se envía a ' + esc(lab.prov || 'la API') + ' · ' + esc(short(lab.name, 30))) : 'Elige un modelo para empezar';
        if (route.dataset.h !== rh) { route.dataset.h = rh; $('.tx', route).innerHTML = rh; $('.nd.m', route).innerHTML = lab && !lab.local ? I.cloud : I.chip; route.style.setProperty('--rc', rc); }
        const vb = $('[data-r=voice]', route), vt = live ? 'Terminar voz' : 'Hablar';
        if (vb.lastChild.textContent !== vt) vb.lastChild.textContent = vt;
        vb.classList.toggle('on', live);
      }
      document.body.classList.toggle('nx-live', live);
      if (tick % 30 === 0 && document.documentElement.dataset.nxUnc) {
        const ch = st.currentChatId && st.chatCache?.[st.currentChatId];
        const ag = (st.agents || []).find(a => a.id === ch?.agentId);
        let refs = [...(ch?.compareModels || []), ch?.model].filter(Boolean);
        if (!refs.length) refs = [ag?.model || st.settings?.defaultModel].filter(Boolean);
        const unc = !!ch && refs.some(r => { const p = (st.providers || []).find(x => x.id === String(r).split(':')[0]); return /uncensor/i.test(r) || /uncensor/i.test((p?.name || '') + ' ' + (p?.id || '')); });
        if (!unc || S.dash) delete document.documentElement.dataset.nxUnc;
      }
    const where = S.dash ? 'dashboard' : ({ chat: 'chat', models: 'modelos', agents: 'agentes', skills: 'skills', mcp: 'mcp', settings: 'ajustes' }[st.view] || st.view || '');
      const em = $('em', crumb); if (em.textContent !== where) em.textContent = where;
      crumb.style.setProperty('--nx-live', live ? pal[0] : '#34d399');
    }

    // Banner
    if (banner.parentElement) {
      const stEl = $('.st', banner), big = $('.big', banner);
      const t1 = live ? text.toUpperCase() : (S.prep ? 'VOZ · PREPARANDO' : 'VOZ · LISTA');
      if (stEl.textContent !== t1) stEl.textContent = t1;
      const t2 = !live ? (S.prep ? 'Descargando lo necesario…' : 'Pulsa Iniciar y habla.') : S.paused ? 'Micrófono en pausa.' : (cs && S.status !== 'listening' ? cs.slice(-90) : HINT[S.status] || '');
      if (big.textContent !== t2) big.textContent = t2;
      banner.classList.toggle('idle', !live);
      const be = $('[data-b=end]', banner), he = live ? I.stop + 'Terminar' : I.play + 'Iniciar';
      if (be.dataset.h !== he) { be.innerHTML = he; be.dataset.h = he; be.classList.toggle('go', !live); }
      const bm = $('[data-b=mic]', banner), bs = $('[data-b=snd]', banner);
      const hm = (S.paused ? I.micx + 'Mic en pausa' : I.mic + (live ? 'Mic activo' : 'Mic listo')), hs = (S.soundOff ? I.volx + 'Sonido apagado' : I.vol + 'Sonido activo');
      if (bm.dataset.h !== hm) { bm.innerHTML = hm; bm.dataset.h = hm; bm.classList.toggle('off', S.paused); }
      if (bs.dataset.h !== hs) { bs.innerHTML = hs; bs.dataset.h = hs; bs.classList.toggle('off', S.soundOff); }
    }
    return pal;
  }

  let last = 0, tick = 0;
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000 || 0.016);
    last = now;
    safe(() => {
      if (tick % 15 === 0) mount();
      const pal = sync();
      if (!document.hidden) {
        S.t += dt;
        let target = S.level;
        if (S.mode !== 'off' && !S.paused) {
          if (S.status === 'speaking') { const tl = ui().tts?.level; target = typeof tl === 'number' && ui().tts?.src ? 0.12 + Math.min(1, tl * 1.5) * 0.8 : 0.35 + 0.3 * Math.abs(Math.sin(S.t * 7.3) * Math.sin(S.t * 3.1 + 1)); }
          else if (S.status === 'thinking' || S.status === 'transcribing') target = 0.18 + 0.1 * Math.sin(S.t * 4);
        }
        S.smooth += (target - S.smooth) * Math.min(1, dt * 12);
        if (tick % 2 === 0) drawBg();
        if (card.isConnected) drawAt(cv, card, cx, pal);
        if (banner.isConnected) {
          drawAt(bcv, banner, bcx, pal);
          if (tick % 2 === 0) { LV.push(S.smooth); LV.shift(); }
          if (fit(meter)) {
            const c = meter.getContext('2d'), w = meter.width, h = meter.height, bw = w / LV.length;
            c.clearRect(0, 0, w, h);
            for (let i = 0; i < LV.length; i++) {
              const v = Math.min(1, LV[i] * 1.6), bh = Math.max(h * 0.08, v * h * 0.95);
              c.fillStyle = hexA(pal[0], 0.25 + 0.75 * (i / LV.length));
              c.beginPath(); c.roundRect(i * bw + bw * 0.2, (h - bh) / 2, bw * 0.6, bh, bw * 0.3); c.fill();
            }
          }
        }
        if (S.dash && dash.isConnected) {
          drawFlow(mapCv, S.t);
          if (fit(aiCv)) { const c = aiCv.getContext('2d'), w = aiCv.width; c.clearRect(0, 0, w, w); c.globalCompositeOperation = 'lighter'; drawCore(c, w / 2, w / 2, w * 0.4, FLOW.color, S.t, w / 150, true); c.globalCompositeOperation = 'source-over'; }
          for (const u of USE) { u.cur += (u.to - u.cur) * Math.min(1, dt * 4); const v = Math.round(u.cur); if (u.shown !== v && u.ok) { u.shown = v; u.n.firstChild.nodeValue = v; } u.gl.draw(u.ok ? Math.max(0.05, u.cur / 100) : 0.04, u.col, S.t); }
        }
      }
      if (S.dash) {
        if (tick % 60 === 0) refreshDash(false);
        if (Date.now() - liveAt > 3000) pollLive();
      }
      if (banner.isConnected && tick % 120 === 0) fillVoices();
    });
    tick++;
    requestAnimationFrame(loop);
  }

  function start() {
    // La app marca <html data-hacker="1">; se cambia por una marca propia que no dispara el tema antiguo
    const de = document.documentElement;
    const swap = () => { if (de.dataset.hacker === '1') { de.removeAttribute('data-hacker'); de.dataset.nxUnc = '1'; } };
    swap();
    new MutationObserver(swap).observe(de, { attributes: true, attributeFilter: ['data-hacker'] });
    build();
    document.body.classList.add('nx-dash-on');
    requestAnimationFrame(loop);
    setInterval(() => { if (document.hidden) safe(sync); }, 500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

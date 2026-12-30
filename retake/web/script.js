/* A sound with its script: the player stays on top, the words scroll below with the changes drawn into them. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PT = (new URLSearchParams(location.search).get('lang') || navigator.language || 'en').toLowerCase().startsWith('pt');
  const W = PT ? {
    changes: 'Mudanças', clean: 'Limpo', follow: 'Seguir', good: 'bom', old: 'manter o antigo', back: 'trazer de volta', earlier: '‹ mudança', later: 'mudança ›', note: 'nota', why: 'por quê', cut: 'cortada', save: 'Salvar', cancel: 'Cancelar', remove: 'Apagar', what: 'O que mudar nesta linha?',
    looked: (a, b) => `${a} de ${b} vistas`, rest: (n) => `O resto está bom (${n})`, prev: 'Mudança anterior (P)', next: 'Próxima mudança (N)', play: 'Tocar / pausar (espaço)', speed: 'Velocidade', taken: 'Já em andamento', loading: 'Carregando…',
  } : {
    changes: 'Changes', clean: 'Clean', follow: 'Follow', good: 'good', old: 'keep the old', back: 'bring it back', earlier: '‹ change', later: 'change ›', note: 'note', why: 'why', cut: 'cut', save: 'Save', cancel: 'Cancel', remove: 'Remove', what: 'What should change in this line?',
    looked: (a, b) => `${a} of ${b} looked at`, rest: (n) => `All the rest is good (${n})`, prev: 'Previous change (P)', next: 'Next change (N)', play: 'Play / pause (space)', speed: 'Speed', taken: 'Taken, being worked on', loading: 'Loading…',
  };
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const audio = new Audio();
  audio.preload = 'auto';
  let host = null, id = null, vid = null, ver = 0, data = null, verdicts = {}, notes = [], wave = null, follow = true, current = -1, cursor = -1;
  let clean = false;
  try { clean = localStorage.getItem('retake-clean') === '1'; } catch {}
  const rows = [];      // {line, el}

  const changed = (x) => x.kind === 'cut' || !!(x.parts && x.parts.length);
  const changes = () => data.lines.filter(changed);
  const noted = (x) => notes.some((n) => String(n.line_id) === String(x.id));
  const looked = (x) => !!verdicts[x.id]?.verdict || noted(x);

  // ---------------------------------------------------------------- words
  function words(x) {
    const p = el('p', 'words');
    if (!x.parts || !x.parts.length) { p.textContent = x.text || ''; return p; }
    const parts = clean ? x.parts.filter(([k]) => k !== '-') : x.parts;
    parts.forEach(([kind, text], i) => {
      const glue = i && !/^[\s.,;:!?…)”’]/.test(text) && !/[\s(“‘]$/.test(parts[i - 1][1]) ? ' ' : '';
      if (glue) p.append(glue);
      p.append(clean || kind === '=' ? document.createTextNode(text) : el(kind === '+' ? 'ins' : 'del', null, text));
    });
    return p;
  }

  // a name only where the voice changes, and never the narrator's (whoever speaks first)
  function newSpeaker(x, i) {
    if (x.kind !== 'say' || !x.speaker || x.speaker === data.lines.find((y) => y.speaker)?.speaker) return '';
    const before = data.lines.slice(0, i).reverse().find((y) => y.kind === 'say');
    return before?.speaker === x.speaker ? '' : x.speaker;
  }

  function row(x, i) {
    const d = el('div', `sl ${x.kind}${changed(x) ? ' changed' : ''}`);
    d.dataset.i = i; d.dataset.id = x.id;
    const who = newSpeaker(x, i);
    if (who) d.append(el('span', 'swho', who));
    if (x.kind === 'cut') {
      const del = el('del', 'gone', x.text || (x.parts || []).filter(([k]) => k === '-').map(([, t]) => t).join(' '));
      d.append(el('span', 'stag', W.cut), del);
    } else d.append(words(x));
    if (changed(x) && !clean) d.append(bar(x));
    for (const n of notes.filter((n) => String(n.line_id) === String(x.id))) {
      const m = el('div', 'mine');
      m.append(el('span', null, n.text));
      for (const r of (n.replies || []).filter((r) => r.text)) m.append(el('span', 'reply', `${r.author}: ${r.text}`));
      if (n.mine) { const b = el('button', 'x', '×'); b.title = W.remove; b.onclick = (e) => { e.stopPropagation(); takeBack(n); }; m.append(b); }
      d.append(m);
    }
    d.onclick = (e) => {
      if (e.target.closest('button,textarea,.why-text')) return;
      if (getSelection()?.toString()) return;
      if (x.kind === 'cut' && !d.classList.contains('open')) d.classList.add('open');
      follow = true; $('sFollow').hidden = true; cursor = i; seek(x.t0 ?? 0); play();
    };
    return d;
  }

  function bar(x) {
    const b = el('div', 'verdict'), v = verdicts[x.id];
    for (const [key, label] of [['good', W.good], ['old', x.kind === 'cut' ? W.back : W.old]]) {
      const on = v?.verdict === key, k = el('button', on ? 'on' : '', label);
      k.dataset.v = key; k.setAttribute('aria-pressed', on); k.disabled = !!v?.taken; if (v?.taken) k.title = W.taken;
      k.onclick = (e) => { e.stopPropagation(); tap(x, on ? null : key); };
      b.append(k);
    }
    const nb = el('button', '', W.note); nb.dataset.v = 'note'; nb.onclick = (e) => { e.stopPropagation(); writeNote(x, b.parentElement); }; b.append(nb);
    if (x.why) {
      const w = el('button', 'why', W.why);
      w.onclick = (e) => { e.stopPropagation(); const d = b.parentElement, have = d.querySelector('.why-text'); if (have) have.remove(); else b.before(el('div', 'why-text', x.why)); };
      b.append(w);
    }
    return b;
  }

  // ---------------------------------------------------------------- saving
  const server = () => window.RT;
  async function tap(x, verdict) {
    if (!server().author()) return server().askName(() => tap(x, verdict));
    const r = await server().post(`/api/verdict/${vid}`, { version: ver, line: x.id, verdict, author: server().author() });
    verdicts = r.verdicts; redraw(x);
  }
  async function rest() {
    if (!server().author()) return server().askName(rest);
    const r = await server().post(`/api/verdict/${vid}`, { version: ver, all: true, author: server().author(), skip: changes().filter(noted).map((x) => String(x.id)) });
    verdicts = r.verdicts; render();
  }
  function writeNote(x, d) {
    if (!server().author()) return server().askName(() => writeNote(x, d));
    if (d.querySelector('.write')) return d.querySelector('textarea').focus();
    audio.pause();
    const f = el('div', 'write'), t = el('textarea'), ok = el('button', 'ok', W.save), no = el('button', '', W.cancel);
    t.rows = 2; t.placeholder = W.what;
    ok.onclick = async () => {
      const text = t.value.trim(); if (!text) return t.focus();
      ok.disabled = true;
      try {
        const r = await server().post(`/api/notes/${vid}`, { version: ver, t: x.t0 ?? 0, text, author: server().author(), browser: server().browser, line_id: x.id });
        notes.push(r.note); redraw(x);
      } catch { ok.disabled = false; }
    };
    no.onclick = () => f.remove();
    t.onkeydown = (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') ok.onclick(); if (e.key === 'Escape') f.remove(); };
    f.append(t, ok, no); d.append(f); t.focus();
  }
  async function takeBack(n) {
    await server().post(`/api/notes/${vid}/${n.id}`, { action: 'delete', author: server().author(), browser: server().browser });
    notes = notes.filter((m) => m.id !== n.id); render();
  }

  // ---------------------------------------------------------------- drawing the page
  function counts() {
    const all = changes(), done = all.filter(looked).length;
    $('sCount').textContent = all.length ? W.looked(done, all.length) : '';
    const b = $('sRest'); b.hidden = !all.length || done === all.length || clean; b.textContent = W.rest(all.length - done);
  }
  function redraw(x) {
    const r = rows.find((r) => r.line === x); if (!r) return render();
    const d = row(x, +r.el.dataset.i); d.classList.toggle('on', r.el.classList.contains('on')); d.classList.toggle('open', r.el.classList.contains('open'));
    r.el.replaceWith(d); r.el = d; counts(); draw();
  }
  function render() {
    const list = $('sLines'), keep = $('sScroll').scrollTop; list.innerHTML = ''; rows.length = 0;
    let scene = null;
    data.lines.forEach((x, i) => {
      if (x.scene !== scene) { scene = x.scene; const s = data.scenes?.find((s) => s.id === scene); if (s) list.append(el('h2', 'scene', s.name)); }
      if (clean && x.kind === 'cut') return;
      const d = row(x, i); rows.push({ line: x, el: d }); list.append(d);
    });
    $('sScroll').scrollTop = keep; current = -1; counts(); tick(); draw();
  }

  // ---------------------------------------------------------------- the player
  const dur = () => audio.duration || wave?.peaks.length / wave?.rate || Math.max(0, ...data.lines.map((x) => x.t1 || 0));
  const seek = (t) => { audio.currentTime = Math.max(0, Math.min(t, dur() || t)); tick(); };
  const play = () => audio.play().catch(() => {});
  const toggle = () => (audio.paused ? play() : audio.pause());
  function lineNow(t) {
    let at = -1;
    data.lines.forEach((x, i) => { if (x.kind !== 'cut' && x.t0 != null && x.t0 <= t + 0.02) at = i; });
    return at;
  }
  function place(d, smooth) {      // a third of the way down the reading area
    const box = $('sScroll'), y = d.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - box.clientHeight / 3;
    box.scrollTo({ top: y, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  }
  function tick() {
    if (!data) return;
    const t = audio.currentTime, at = lineNow(t);
    $('sTime').replaceChildren(clock(t), el('span', 'of', ` / ${clock(dur() || 0)}`));
    $('sPlay').classList.toggle('playing', !audio.paused); $('sPlay').setAttribute('aria-pressed', !audio.paused);
    let scene = ''; for (const s of data.scenes || []) if (s.t <= t + 0.02) scene = s.name;
    $('sNow').textContent = scene;
    if (at !== current) {
      current = at;
      rows.forEach((r) => r.el.classList.toggle('on', data.lines[at] === r.line));
      const r = rows.find((r) => r.line === data.lines[at]);
      if (r && follow) place(r.el, true);
    }
    draw();
    if (!audio.paused) requestAnimationFrame(tick);
  }
  ['play', 'pause', 'seeked', 'timeupdate', 'loadedmetadata', 'durationchange'].forEach((e) => audio.addEventListener(e, tick));
  function unfollow() { if (!follow) return; follow = false; $('sFollow').hidden = false; }
  function jump(dir) {
    const t = audio.currentTime, list = data.lines.map((x, i) => ({ x, i })).filter(({ x }) => changed(x) && !(clean && x.kind === 'cut'));
    let next;
    if (cursor >= 0) next = dir > 0 ? list.find((c) => c.i > cursor) : [...list].reverse().find((c) => c.i < cursor);
    else next = dir > 0 ? list.find((c) => (c.x.t0 ?? 0) >= t - 0.02) : [...list].reverse().find((c) => (c.x.t0 ?? 0) < t - 0.5);
    if (!next) return;
    cursor = next.i; follow = true; $('sFollow').hidden = true; seek(next.x.t0 ?? 0);
    rows.forEach((r) => r.el.classList.toggle('at', r.line === next.x));
    const r = rows.find((r) => r.line === next.x); if (r) { if (next.x.kind === 'cut') r.el.classList.add('open'); place(r.el, true); }
  }
  function draw() {
    const c = $('sWave'), dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight, d = data && dur();
    if (!w || !h || !d) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const cs = getComputedStyle(document.documentElement), ink = cs.getPropertyValue('--text').trim(), acc = cs.getPropertyValue('--accent').trim();
    const PAD = 8, X = (t) => PAD + (t / d) * (w - 2 * PAD), head = audio.currentTime, mid = 8 + (h - 16) / 2, amp = (h - 22) / 2;
    if (wave?.peaks.length) for (let x = PAD; x < w - PAD; x += 2) {
      const i0 = Math.floor(((x - PAD) / (w - 2 * PAD)) * d * wave.rate), i1 = Math.max(i0 + 1, Math.floor(((x + 2 - PAD) / (w - 2 * PAD)) * d * wave.rate));
      let p = 0; for (let i = i0; i < i1 && i < wave.peaks.length; i++) p = Math.max(p, wave.peaks[i] || 0);
      const a = Math.max(1, (p / 100) * amp); g.fillStyle = ink; g.globalAlpha = x <= X(head) ? 0.6 : 0.24; g.fillRect(x, mid - a, 1.4, a * 2);
    }
    g.globalAlpha = 1;
    for (const x of changes()) { g.fillStyle = looked(x) ? '#34C759' : '#FFB020'; g.fillRect(X(x.t0 ?? 0) - 1, h - 8, 2, 8); }
    for (const n of notes) { g.fillStyle = acc; g.beginPath(); g.arc(X(n.t), 5, 4, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = acc; g.fillRect(X(head) - 1, 0, 2, h);
  }

  // ---------------------------------------------------------------- wiring
  function wire() {
    const c = $('sWave'); let down = false;
    const at = (e) => { const r = c.getBoundingClientRect(); return (Math.max(0, Math.min(1, (e.clientX - r.left - 8) / (r.width - 16)))) * dur(); };
    c.addEventListener('pointerdown', (e) => { down = true; c.setPointerCapture(e.pointerId); follow = true; $('sFollow').hidden = true; cursor = -1; current = -1; seek(at(e)); });
    c.addEventListener('pointermove', (e) => { if (down) { current = -1; seek(at(e)); } });
    c.addEventListener('pointerup', () => (down = false)); c.addEventListener('pointercancel', () => (down = false));
    $('sPlay').onclick = toggle; $('sPlay').title = W.play; $('sPlay').setAttribute('aria-label', W.play);
    $('sPrev').onclick = () => jump(-1); $('sNext').onclick = () => jump(1); $('sPrev').textContent = W.earlier; $('sNext').textContent = W.later; $('sPrev').title = W.prev; $('sNext').title = W.next;
    $('sSpeed').onchange = (e) => (audio.playbackRate = +e.target.value); $('sSpeed').title = W.speed;
    $('sChanges').textContent = W.changes; $('sClean').textContent = W.clean;
    const mode = (on) => { clean = on; try { localStorage.setItem('retake-clean', on ? '1' : ''); } catch {} modeShown(); render(); const r = rows.find((r) => r.line === data.lines[current]); if (r && follow) place(r.el); };
    $('sChanges').onclick = () => mode(false); $('sClean').onclick = () => mode(true);
    $('sFollow').textContent = W.follow; $('sFollow').onclick = () => { follow = true; $('sFollow').hidden = true; const r = rows.find((r) => r.line === data.lines[current]); if (r) place(r.el, true); };
    $('sRest').onclick = rest;
    const box = $('sScroll');      // a hand on the text stops the following
    box.addEventListener('wheel', unfollow, { passive: true }); box.addEventListener('touchmove', unfollow, { passive: true });
    box.addEventListener('pointerdown', (e) => { if (e.offsetX > box.clientWidth) unfollow(); });
    new ResizeObserver(draw).observe(c);
    document.addEventListener('keydown', (e) => {
      if ($('scriptView').hidden || /TEXTAREA|INPUT|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
      const k = e.key.toLowerCase();
      if (e.code === 'Space') { if (e.target.closest('button')) return; e.preventDefault(); toggle(); }
      else if (k === 'n') { e.preventDefault(); jump(1); }
      else if (k === 'p') { e.preventDefault(); jump(-1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); seek(audio.currentTime - (e.shiftKey ? 10 : 3)); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); seek(audio.currentTime + (e.shiftKey ? 10 : 3)); }
      else if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) unfollow();
    });
  }
  function modeShown() { $('sChanges').classList.toggle('on', !clean); $('sClean').classList.toggle('on', clean); $('sChanges').setAttribute('aria-pressed', !clean); $('sClean').setAttribute('aria-pressed', clean); }
  let wired = false;

  window.SCRIPT = {
    async open(video, version) {
      if (!wired) { wired = true; wire(); }
      $('scriptView').hidden = false;
      const key = `${video.id}/${version.v}`;
      if (key === id) return;
      id = key; vid = video.id; ver = version.v; data = null; notes = []; verdicts = {}; wave = null; follow = true; current = -1; cursor = -1;
      $('sFollow').hidden = true; $('sLines').textContent = W.loading; $('sCount').textContent = ''; $('sRest').hidden = true; $('sScroll').scrollTop = 0; modeShown();
      audio.src = `${server().base}/media/${key}`; audio.playbackRate = +$('sSpeed').value;
      const [s, n] = await Promise.all([server().api(`/api/script/${key}`), server().api(`/api/notes/${vid}`)]);
      if (id !== key) return;
      data = s.script; verdicts = s.verdicts; notes = n.notes; render();
      try { wave = await server().api(`/api/wave/${key}`); draw(); } catch {}
    },
    close() { if (id === null) return; audio.pause(); id = null; data = null; $('scriptView').hidden = true; },
    intro(node) { $('sAsk').replaceChildren(...(node ? [node] : [])); },
    async refresh() {      // replies and taps made elsewhere
      if (!data || document.querySelector('.write')) return;
      const key = id, [s, n] = await Promise.all([server().api(`/api/script/${key}`), server().api(`/api/notes/${vid}`)]);
      if (id !== key) return;
      const before = JSON.stringify([verdicts, notes]);
      verdicts = s.verdicts; notes = n.notes;
      if (JSON.stringify([verdicts, notes]) !== before) render();
    },
  };
})();

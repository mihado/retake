/* A sound with its script: the player stays on top, the words scroll below with the changes drawn into them. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PT = (new URLSearchParams(location.search).get('lang') || navigator.language || 'en').toLowerCase().startsWith('pt');
  const W = PT ? {
    changes: 'Mudanças', clean: 'Limpo', follow: 'Seguir', good: 'bom', prevPart: '‹ Parte anterior', nextPart: 'Próxima parte ›', hearOld: '▶ antiga', hearNew: '▶ nova', hearCut: '▶ ouvir', edit: 'editar', hear: 'ouvir', again: 'dizer de novo', prevTake: 'a anterior', yours: 'suas palavras', undo: 'desfazer', making: (a, b) => `Gravando a voz: ${a} de ${b}`, down: 'A voz não está respondendo. O texto e os botões continuam funcionando.', none: 'Aqui não há voz. O texto e os botões funcionam.', old: 'manter o antigo', back: 'trazer de volta', earlier: '‹ mudança', later: 'mudança ›', note: 'nota', why: 'por quê', cut: 'cortada', save: 'Salvar', cancel: 'Cancelar', remove: 'Apagar', what: 'O que mudar nesta linha?',
    looked: (a, b) => `${a} de ${b} vistas`, rest: (n) => `O resto está bom (${n})`, prev: 'Mudança anterior (P)', next: 'Próxima mudança (N)', play: 'Tocar / pausar (espaço)', speed: 'Velocidade', taken: 'Já em andamento', loading: 'Carregando…',
  } : {
    changes: 'Changes', clean: 'Clean', follow: 'Follow', good: 'good', prevPart: '‹ Previous part', nextPart: 'Next part ›', hearOld: '▶ old', hearNew: '▶ new', hearCut: '▶ hear it', edit: 'edit', hear: 'hear it', again: 'say it again', prevTake: 'previous take', yours: 'your words', undo: 'undo', making: (a, b) => `Making the voice: ${a} of ${b}`, down: "The voice isn't answering. The text and buttons still work.", none: 'No voice here. The text and buttons work.', old: 'keep the old', back: 'bring it back', earlier: '‹ change', later: 'change ›', note: 'note', why: 'why', cut: 'cut', save: 'Save', cancel: 'Cancel', remove: 'Remove', what: 'What should change in this line?',
    looked: (a, b) => `${a} of ${b} looked at`, rest: (n) => `All the rest is good (${n})`, prev: 'Previous change (P)', next: 'Next change (N)', play: 'Play / pause (space)', speed: 'Speed', taken: 'Taken, being worked on', loading: 'Loading…',
  };
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const recorded = new Audio(), side = new Audio(), live = livePlayer();
  recorded.preload = 'auto';
  let audio = recorded;      // the recording, or the live reading that stands in for one
  let parts = {}, own = {}, voice = false, unlocked = false, frame = 0;
  let host = null, id = null, vid = null, ver = 0, data = null, verdicts = {}, notes = [], wave = null, follow = true, current = -1, cursor = -1;
  let clean = false;
  try { clean = localStorage.getItem('retake-clean') === '1'; } catch {}
  const rows = [];      // {line, el}

  const changed = (x) => x.kind === 'cut' || !!(x.parts && x.parts.length);
  const changes = () => data.lines.filter(changed);
  const mineNow = (x) => own[x.id]?.own || '';
  const noted = (x) => notes.some((n) => String(n.line_id) === String(x.id));
  const looked = (x) => !!verdicts[x.id]?.verdict || noted(x) || !!mineNow(x);

  // ---------------------------------------------------------------- words
  function words(x) {
    const p = el('p', 'words');
    if (!x.parts || !x.parts.length) { p.textContent = x.text || ''; return p; }
    const parts = clean ? x.parts.filter(([k]) => k !== '-') : x.parts;
    parts.forEach(([kind, text], i) => {
      if (i) p.append(' ');
      p.append(clean || kind === '=' ? document.createTextNode(text) : el(kind === '+' ? 'ins' : 'del', null, text));
    });
    return p;
  }

  // a name only where the voice changes, and never the narrator's (lines with no name; if all have one, whoever speaks first)
  function newSpeaker(x, i) {
    const narrator = data.lines.some((y) => y.kind === 'say' && !y.speaker) ? '' : data.lines.find((y) => y.speaker)?.speaker;
    if (x.kind !== 'say' || !x.speaker || x.speaker === narrator) return '';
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
    } else d.append(mineNow(x) ? el('p', 'words yours', mineNow(x)) : words(x));
    if (changed(x) && !clean) d.append(bar(x));
    if (x.kind === 'say' || x.kind === 'cut') {
      const t = tools(x), row = d.querySelector('.verdict');
      if (row) row.prepend(...t.querySelectorAll('.hear'));
      d.append(t);
    }
    if (mineNow(x)) d.classList.add('edited');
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
      select(x); follow = true; $('sFollow').hidden = true; cursor = i; side.pause(); seek(x.t0 ?? 0); play();
    };
    return d;
  }

  let selected = null;
  function select(x) { selected = x.id; rows.forEach((r) => r.el.classList.toggle('sel', r.line === x)); }
  // hear it, change it, say it again: on changed lines the two voices are always there, the rest shows on the tapped line
  function tools(x) {
    const b = el('div', 'ltools'), button = (cls, label, go) => { const k = el('button', cls, label); k.onclick = (e) => { e.stopPropagation(); go(); }; b.append(k); return k; };
    if (voice && changed(x)) {
      if (x.kind === 'cut') button('hear', W.hearCut, () => hear(x, 'old'));
      else { button('hear', W.hearOld, () => hear(x, 'old')).dataset.w = 'old'; button('hear', W.hearNew, () => hear(x, 'new')).dataset.w = 'new'; }
    }
    if (x.kind === 'say') {
      button('more', W.edit, () => edit(x, b.parentElement)).dataset.v = 'edit';
      if (voice && audio === live) button('more', W.again, () => again(x, 1)).dataset.v = 'again';
      if (voice && audio === live && own[x.id]?.take) button('more', W.prevTake, () => again(x, -1)).dataset.v = 'prev';
      if (mineNow(x)) { b.append(el('span', 'tag-own', W.yours)); button('', W.undo, () => saveWording(x, { own: '' })).dataset.v = 'undo'; }
    }
    return b;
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

  // ---------------------------------------------------------------- the voice
  // what a line says now: the reviewer's own words if there are any, else the script's new ones
  const nowSaid = (x) => ({ line: x.id, ...(mineNow(x) ? { which: 'text', text: mineNow(x) } : { which: 'new' }), take: own[x.id]?.take || 0 });
  async function make(req) {
    const r = await fetch(`${server().base}/api/voice/${vid}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: ver, ...req }) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
    const buf = await r.arrayBuffer(), pcm = new Int16Array(buf, 44), rate = new DataView(buf).getUint32(24, true), step = rate / 20, peaks = [];
    for (let i = 0; i < pcm.length; i += step) { let p = 0; for (let j = i; j < Math.min(pcm.length, i + step); j += 4) p = Math.max(p, Math.abs(pcm[j])); peaks.push(p / 32768); }
    return { url: URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })), dur: pcm.length / rate, peaks };
  }
  function unlock() {      // a phone only lets sound start from a touch
    if (unlocked) return;
    unlocked = true;
    for (const a of [side, live.el]) { a.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='; a.play().catch(() => {}); }
  }
  let heard = 0;
  async function playSide(reqs) {
    unlock(); audio.pause(); side.pause();
    const me = ++heard, key = id;
    try {
      for (const req of reqs) {
        const s = await make(req);
        if (me !== heard || key !== id) return;
        side.src = s.url; side.playbackRate = +$('sSpeed').value;
        await side.play();
        await new Promise((done) => { side.onended = side.onpause = done; });
        if (me !== heard || side.currentTime < side.duration - 0.05) return;
      }
    } catch (e) { if (me === heard && e.name !== 'AbortError') trouble(W.down); }
  }
  const hear = (x, which) => playSide([which === 'old' ? { line: x.id, which: 'old' } : nowSaid(x)]);
  async function saveWording(x, change) {
    if (!server().author()) return server().askName(() => saveWording(x, change));
    const r = await server().post(`/api/wording/${vid}`, { version: ver, line: x.id, author: server().author(), ...change });
    own = r.wording; live.stale(x); redraw(x); pump();
  }
  async function again(x, dir) {
    if (!server().author()) return server().askName(() => again(x, dir));
    unlock(); audio.pause();
    await saveWording(x, { take: Math.max(0, (own[x.id]?.take || 0) + dir) });
    playSide([nowSaid(x)]);
  }
  function edit(x, d) {
    if (d.querySelector('.write')) return d.querySelector('textarea').focus();
    audio.pause();
    const f = el('div', 'write'), t = el('textarea'), hearIt = el('button', '', W.hear), ok = el('button', 'ok', W.save), no = el('button', '', W.cancel);
    t.rows = 3; t.value = mineNow(x) || x.text || ''; hearIt.dataset.v = 'hear'; hearIt.hidden = !voice;
    const after = data.lines.slice(data.lines.indexOf(x) + 1).find((y) => y.kind === 'say');
    hearIt.onclick = () => t.value.trim() && playSide([{ line: x.id, which: 'text', text: t.value }, ...(after ? [nowSaid(after)] : [])]);
    ok.onclick = () => { ok.disabled = true; side.pause(); saveWording(x, { own: t.value }).catch(() => (ok.disabled = false)); };
    no.onclick = () => { side.pause(); f.remove(); };
    t.onkeydown = (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') ok.onclick(); if (e.key === 'Escape') no.onclick(); };
    f.append(t, hearIt, ok, no); d.append(f); t.focus();
  }

  // A reading made line by line, played as if it were one recording. A line not yet made has an estimated length.
  function livePlayer() {
    const a = new Audio(), on = {};
    let segs = [], i = 0, off = 0, going = false, sounding = false, timer = 0, last = 0;
    const emit = (name) => (on[name] || []).forEach((f) => f());
    const seg = () => segs[i];
    const layout = () => { let t = 0; for (const s of segs) { s.t0 = t; s.line.t0 = t; s.line.t1 = t + s.dur; t += s.dur + s.gap; } };
    const hush = () => { sounding = false; a.pause(); };
    function start() {      // the sound of the line we are in, from where we are in it
      const s = seg();
      hush();
      if (!going || !s || !s.url || off >= s.dur) return;
      sounding = true;
      a.src = s.url; a.playbackRate = p.playbackRate;
      a.onloadedmetadata = () => { if (off) a.currentTime = off; };
      a.play().catch((e) => { if (e.name === 'NotAllowedError') p.pause(); });
    }
    function step() {
      const s = seg(), now = performance.now(), passed = ((now - last) / 1000) * p.playbackRate;
      last = now;
      if (!s) return p.pause();
      if (s.say && !s.url) return;      // waiting for the voice
      if (sounding) {
        if (a.ended) { sounding = false; off = s.dur; } else if (a.currentSrc === s.url) off = Math.min(a.currentTime, s.dur);
      } else off += passed;
      if (off >= s.dur + s.gap && !sounding) {
        if (i === segs.length - 1) { p.pause(); return; }
        i++; off = 0; start();
      }
      emit('timeupdate');
    }
    const p = {
      el: a, playbackRate: 1,
      get segs() { return segs; }, get index() { return i; },
      get paused() { return !going; },
      get duration() { const s = segs[segs.length - 1]; return s ? s.t0 + s.dur + s.gap : 0; },
      get currentTime() { return seg() ? seg().t0 + off : 0; },
      set currentTime(t) {
        let k = 0; while (k < segs.length - 1 && segs[k + 1].t0 <= t + 1e-3) k++;
        i = k; off = Math.max(0, t - (seg()?.t0 || 0)); if (seg()?.say && !seg().url) off = 0;
        start(); emit('seeked');
      },
      play() { if (going || !segs.length) return Promise.resolve(); if (i === segs.length - 1 && off >= seg().dur) { i = 0; off = 0; } going = true; last = performance.now(); start(); timer = setInterval(step, 50); emit('play'); return Promise.resolve(); },
      pause() { if (!going) return; going = false; clearInterval(timer); hush(); emit('pause'); },
      addEventListener(name, f) { (on[name] ||= []).push(f); },
      load(lines) {
        p.pause(); i = 0; off = 0;
        segs = lines.filter((x) => x.kind !== 'cut').map((line, k, all) => {
          const say = line.kind === 'say' || !!line.audio, next = all[k + 1];      // something to fetch and hear
          return { line, say, url: null, peaks: null, gap: !say ? 0 : next && next.scene !== line.scene ? 0.9 : 0.35,
            dur: say ? Math.max(1, (line.text || '').length / 14) : +line.secs || (line.kind === 'pause' ? 1.5 : 0.8) };
        });
        layout();
      },
      put(s, made) { Object.assign(s, made); layout(); if (s === seg() && going) { off = 0; last = performance.now(); start(); } emit('durationchange'); },
      stale(line) { const s = segs.find((s) => s.line === line); if (s) { s.url = null; s.peaks = null; if (s === seg()) { off = 0; hush(); } emit('durationchange'); } },
      clear() { p.pause(); segs = []; a.removeAttribute('src'); },
    };
    return p;
  }

  // one line at a time, from where the listener is; tapping a line that isn't ready makes that one next
  let pumping = null;
  function trouble(text) { $('sVoice').textContent = text; $('sVoice').hidden = !text; }
  async function pump() {
    if (audio !== live || pumping === id || !(voice || live.segs.some((s) => s.line.audio))) return;
    const key = (pumping = id);
    while (id === key) {
      const say = live.segs.filter((s) => s.say && (voice || s.line.audio)), made = say.filter((s) => s.url).length;
      const next = live.segs.slice(live.index).find((s) => say.includes(s) && !s.url) || say.find((s) => !s.url);
      $('sMade').textContent = next ? W.making(made, say.length) : '';
      if (!next) break;
      const x = next.line, asked = JSON.stringify(nowSaid(x));
      try {
        const got = await make(nowSaid(x));
        if (id !== key) break;
        if (asked === JSON.stringify(nowSaid(x))) live.put(next, got);
        if (!$('sVoice').hidden) trouble('');
        place_again(); draw();
      } catch {
        if (id !== key) break;
        trouble(W.down);
        await new Promise((r) => setTimeout(r, 8000));
      }
    }
    if (pumping === key) pumping = null;
  }
  const place_again = () => (data.scenes || []).forEach((s) => { const first = data.lines.find((x) => x.scene === s.id && x.t0 != null); if (first) s.t = first.t0; });

  // ---------------------------------------------------------------- drawing the page
  function counts() {
    const all = changes(), done = all.filter(looked).length;
    $('sCount').textContent = all.length ? W.looked(done, all.length) : '';
    const b = $('sRest'); b.hidden = !all.length || done === all.length || clean; b.textContent = W.rest(all.length - done);
  }
  function redraw(x) {
    const r = rows.find((r) => r.line === x); if (!r) return render();
    const d = row(x, +r.el.dataset.i); for (const c of ['on', 'open', 'sel', 'at']) d.classList.toggle(c, r.el.classList.contains(c));
    r.el.replaceWith(d); r.el = d; counts(); draw();
  }
  function render() {
    const list = $('sLines'), keep = $('sScroll').scrollTop; list.innerHTML = ''; rows.length = 0;
    let scene = null;
    data.lines.forEach((x, i) => {
      if (x.scene !== scene) { scene = x.scene; const s = data.scenes?.find((s) => s.id === scene); if (s) list.append(el('h2', 'scene', s.name)); }
      if (clean && x.kind === 'cut') return;
      const d = row(x, i); if (x.id === selected) d.classList.add('sel'); rows.push({ line: x, el: d }); list.append(d);
    });
    for (const [box, way] of [[$('sPrevPart'), 'prev'], [$('sNextPart'), 'next']]) {
      box.hidden = !parts[way]; box.textContent = way === 'prev' ? W.prevPart : W.nextPart;
      box.onclick = () => { audio.pause(); side.pause(); location.hash = `#/${parts[way]}`; };
    }
    $('sScroll').scrollTop = keep; current = -1; counts(); tick(); draw();
  }

  // ---------------------------------------------------------------- the player
  const dur = () => audio.duration || wave?.peaks.length / wave?.rate || Math.max(0, ...data.lines.map((x) => x.t1 || 0));
  const when = (n) => data.lines.find((x) => String(x.id) === String(n.line_id))?.t0 ?? n.t;
  const seek = (t) => { audio.currentTime = Math.max(0, Math.min(t, dur() || t)); tick(); };
  const play = () => { if (audio === live) unlock(); side.pause(); return audio.play().catch(() => {}); };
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
    cancelAnimationFrame(frame);      // one loop, however many events ask for a redraw
    if (!audio.paused) frame = requestAnimationFrame(tick);
  }
  for (const a of [recorded, live]) ['play', 'pause', 'seeked', 'timeupdate', 'loadedmetadata', 'durationchange'].forEach((e) => a.addEventListener(e, () => a === audio && tick()));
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
    if (audio === live) for (const s of live.segs) {      // made: its own shape; not yet: a flat pale line
      const x0 = X(s.t0), x1 = X(s.t0 + s.dur);
      g.fillStyle = ink;
      if (s.say && !s.peaks) { g.globalAlpha = 0.14; g.fillRect(x0, mid - 1, Math.max(1, x1 - x0 - 1), 2); continue; }
      g.globalAlpha = s.t0 <= head ? 0.6 : 0.26;
      for (let x = x0; s.peaks && x < x1; x += 2) {
        const k0 = Math.floor(((x - x0) / (x1 - x0)) * s.peaks.length), k1 = Math.max(k0 + 1, Math.ceil(((x + 2 - x0) / (x1 - x0)) * s.peaks.length));
        let p = 0; for (let k = k0; k < k1 && k < s.peaks.length; k++) p = Math.max(p, s.peaks[k]);
        const a = Math.max(1, Math.min(1, p * 1.4) * amp); g.fillRect(x, mid - a, 1.4, a * 2);
      }
    }
    g.globalAlpha = 1;
    for (const x of changes()) { g.fillStyle = looked(x) ? '#34C759' : '#FFB020'; g.fillRect(X(x.t0 ?? 0) - 1, h - 8, 2, 8); }
    for (const n of notes) { g.fillStyle = acc; g.beginPath(); g.arc(X(when(n)), 5, 4, 0, Math.PI * 2); g.fill(); }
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
    $('sSpeed').onchange = (e) => { const r = +e.target.value; recorded.playbackRate = live.playbackRate = live.el.playbackRate = side.playbackRate = r; }; $('sSpeed').title = W.speed;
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
      audio.pause(); side.pause(); live.clear(); audio = recorded; own = {}; voice = false; selected = null; trouble(''); $('sMade').textContent = '';
      id = key; vid = video.id; ver = version.v; data = null; notes = []; verdicts = {}; wave = null; follow = true; current = -1; cursor = -1;
      $('sFollow').hidden = true; $('sLines').textContent = W.loading; $('sCount').textContent = ''; $('sRest').hidden = true; $('sPrevPart').hidden = $('sNextPart').hidden = true; $('sScroll').scrollTop = 0; modeShown();
      const [s, n] = await Promise.all([server().api(`/api/script/${key}`), server().api(`/api/notes/${vid}`)]);
      if (id !== key) return;
      data = s.script; parts = { prev: s.prev, next: s.next }; verdicts = s.verdicts; notes = n.notes; own = s.wording || {}; voice = s.voice;
      const reading = !data.lines.some((x) => x.kind === 'say' && x.t0 != null);      // no recording: read it now
      if (reading) {
        audio = live; live.load(data.lines);
        let t = 0; for (const x of data.lines) { if (x.kind === 'cut') x.t0 = t; else t = x.t1; }
        data.lines.forEach((x, k) => { if (x.kind === 'cut') x.t0 = data.lines.slice(k + 1).find((y) => y.kind !== 'cut')?.t0 ?? t; });
        place_again(); if (!voice) trouble(W.none);
      } else { audio.src = `${server().base}/media/${key}`; }
      audio.playbackRate = +$('sSpeed').value;
      render(); pump();
      if (!reading) try { wave = await server().api(`/api/wave/${key}`); draw(); } catch {}
    },
    close() { if (id === null) return; audio.pause(); side.pause(); live.clear(); id = null; data = null; $('scriptView').hidden = true; },
    intro(node) { $('sAsk').replaceChildren(...(node ? [node] : [])); },
    async refresh() {      // replies and taps made elsewhere
      if (!data || document.querySelector('.write')) return;
      const key = id, [s, n] = await Promise.all([server().api(`/api/script/${key}`), server().api(`/api/notes/${vid}`)]);
      if (id !== key) return;
      const before = JSON.stringify([verdicts, notes, own]);
      verdicts = s.verdicts; notes = n.notes; own = s.wording || {};
      if (JSON.stringify([verdicts, notes, own]) !== before) render();
    },
  };
})();

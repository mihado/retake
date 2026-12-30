/* A sound with its script: the story plays and reads along; what belongs to a line stands in the side panel. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PT = (new URLSearchParams(location.search).get('lang') || navigator.language || 'en').toLowerCase().startsWith('pt');
  const W = PT ? {
    vOld: 'Antiga', vNew: 'Nova', vYou: 'Você', vCut: 'Cortada', vKeep: 'Manter', vNow: 'Texto', older: (n) => `${n} mais antigas`, fewer: 'menos', why: 'por quê', said: 'dito como', see: (v) => `→ ${v}`,
    box: (w) => `Pergunte a ${w}, ou diga o que mudar`, choose: 'escolher', edit: 'toque nas palavras para mudar', askWho: (w) => `perguntar a ${w}`, hear: 'ouvir', again: 'dizer de novo', took: (v) => `Escolhida: ${v}`, undo: 'voltar',
    fresh: 'resposta nova', shot: (n) => `plano ${n}`, noWords: (s) => `sem palavras, ${s} s`, over: (s) => `palavras ${s} s mais longas que a imagem`, settled: 'resolvida', toDecide: 'a decidir', decided: 'decidida', answered: 'resposta nova',
    follow: 'Seguir', prevPart: '‹ Parte anterior', nextPart: 'Próxima parte ›', earlier: '‹ mudança', later: 'mudança ›', looked: (a, b) => `${a} de ${b}`, rest: (n) => `O resto está bom (${n})`,
    pause: 'pausa', join: 'ouvir a emenda', usual: 'a pausa normal', prev: 'Mudança anterior (P)', next: 'Próxima mudança (N)', play: 'Tocar / pausar (espaço)', speed: 'Velocidade', loading: 'Carregando…', noTalk: 'Nada discutido ainda. Toque numa linha.',
    making: (a, b) => `Gravando a voz: ${a} de ${b}`, down: 'A voz não está respondendo. O texto continua funcionando.', none: 'Aqui não há voz. O texto funciona.',
  } : {
    vOld: 'Old', vNew: 'New', vYou: 'You', vCut: 'Cut', vKeep: 'Keep it', vNow: 'Script', older: (n) => `${n} older`, fewer: 'fewer', why: 'why', said: 'said as', see: (v) => `→ ${v}`,
    box: (w) => `Ask ${w}, or say what should change`, choose: 'use', edit: 'tap the words to change them', askWho: (w) => `ask ${w}`, hear: 'hear it', again: 'say it again', took: (v) => `Kept: ${v}`, undo: 'undo',
    fresh: 'new answer', shot: (n) => `shot ${n}`, noWords: (s) => `no words, ${s} s`, over: (s) => `words ${s} s longer than the picture`, settled: 'settled', toDecide: 'to decide', decided: 'decided', answered: 'new answer',
    follow: 'Follow', prevPart: '‹ Previous part', nextPart: 'Next part ›', earlier: '‹ change', later: 'change ›', looked: (a, b) => `${a} of ${b}`, rest: (n) => `All the rest is good (${n})`,
    pause: 'pause', join: 'play over the join', usual: 'the usual pause', prev: 'Previous change (P)', next: 'Next change (N)', play: 'Play / pause (space)', speed: 'Speed', loading: 'Loading…', noTalk: 'Nothing discussed yet. Tap a line.',
    making: (a, b) => `Making the voice: ${a} of ${b}`, down: "The voice isn't answering. The text still works.", none: 'No voice here. The text works.',
  };
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const button = (cls, label, go) => { const k = el('button', cls, label); k.onclick = (e) => { e.stopPropagation(); go(); }; return k; };
  const server = () => window.RT;
  const recorded = new Audio(), side = new Audio(), live = livePlayer();
  recorded.preload = 'auto';
  let audio = recorded;      // the recording, or the live reading that stands in for one
  let agent = '', parts = {}, own = {}, voice = false, unlocked = false, frame = 0;
  let id = null, vid = null, ver = 0, data = null, verdicts = {}, notes = [], wave = null, follow = true, current = -1, cursor = -1, seen = {};
  let openId = null, heardLast = null, playing = null;
  const rows = [], allOf = new Set(), allTalk = new Set(), edits = new Map();      // words being changed, not yet a version
  const narrow = matchMedia('(max-width: 900px)');
  const keepEdits = () => { try { edits.size ? localStorage.setItem(`retake-edits-${vid}`, JSON.stringify([...edits])) : localStorage.removeItem(`retake-edits-${vid}`); } catch {} };
  const dropEdit = (key) => { edits.delete(key); keepEdits(); };

  // the hidden side is the clean page to read: only the words as they are heard
  const clean = () => document.body.classList.contains('folded');
  const changed = (x) => x.kind === 'cut' || !!(x.parts && x.parts.length);
  const changes = () => data.lines.filter(asks);
  const spokenLine = (x) => x.kind === 'say' || x.kind === 'cut';
  const lineOf = (i) => data.lines.find((x) => String(x.id) === String(i)) || pics.find((x) => x.id === i);
  let pics = [];      // the shots of a storyboard, each able to be talked about like a line
  const mineNow = (x) => own[x.id]?.own || '';
  const nowText = (x) => mineNow(x) || x.text || '';
  const talk = (x) => notes.filter((n) => (x.kind === 'shot' ? n.shot != null && String(n.shot) === String(x.shot.id) : String(n.line_id) === String(x.id))).sort((a, b) => a.id - b.id);
  const said = (x) => talk(x).flatMap((n) => [{ author: n.author, text: n.text, note: n, at: n.created, kind: n.kind, wording: n.wording }, ...(n.replies || []).map((r, ri) => ({ ...r, ri, nid: n.id, note: n })).filter((r) => r.text || r.wording || r.attach || r.choices || r.see || r.say_as)]);
  const answers = (x) => said(x).filter((m) => m.kind === 'agent').length;
  const unread = (x) => answers(x) > (seen[x.id] || 0);
  // chosen means settled, unless the reviewer's last word there is still waiting for an answer
  const picked_ = (x) => !!(verdicts[x.id]?.verdict || own[x.id]?.own || own[x.id]?.say_as || own[x.id]?.pause_before != null || own[x.id]?.secs != null);
  const waiting = (x) => { const m = said(x).at(-1); return !!m && m.kind !== 'agent' && !isWording(x, m.text || ''); };
  const open = (x) => talk(x).some((n) => n.status !== 'approved') && (proposed_(x) || !picked_(x) || waiting(x));
  const proposed_ = (x) => talk(x).some((n) => n.proposal && n.status !== 'approved' && !(own[x.id]?.at > n.created));
  // a proposal asks for a decision, on a changed line or not; talking about a line doesn't make one
  const proposals = (x) => talk(x).filter((n) => n.proposal);
  const proposed = (x) => proposals(x).some((n) => n.status !== 'approved');
  const asks = (x) => changed(x) || proposals(x).length > 0;
  const looked = (x) => !proposed(x) && (!!verdicts[x.id]?.verdict || !!mineNow(x) || proposals(x).length > 0);
  const pauseAsked = (x) => proposals(x).filter((n) => n.pause_before != null).at(-1)?.pause_before;
  const state = (x) => (unread(x) ? 'answered' : looked(x) || (talk(x).length && !open(x)) ? 'decided' : asks(x) || talk(x).length ? 'toDecide' : '');
  function read(x) {
    if (seen[x.id] === answers(x)) return;
    seen[x.id] = answers(x);
    try { localStorage.setItem(`retake-seen-${vid}`, JSON.stringify(seen)); } catch {}
  }

  // ---------------------------------------------------------------- versions of a line
  const same = (t) => String(t || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const joined = (x, without) => (x.parts || []).filter(([k]) => k !== without).map(([, t]) => t).join(' ');
  const oldWords = (x) => (x.kind === 'cut' ? x.text || joined(x, '+') : x.parts?.length ? joined(x, '+') : x.text || '');
  const bare = (t) => same(t).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean);
  // nine words in ten the same: the same sentence, give or take
  function alike(a, b) {
    const left = bare(a), right = bare(b), longest = Math.max(left.length, right.length);
    let hit = 0; for (const w of right) { const k = left.indexOf(w); if (k >= 0) { hit++; left.splice(k, 1); } }
    return longest > 0 && hit >= longest * 0.9;
  }
  // what the reviewer typed is a wording if most of its words are the line's, or it is in the line's language and asks nothing
  function isWording(x, t) {
    if (/\?|\[/.test(t)) return false;
    const mine = bare(t), line = new Set(bare(`${x.text || ''} ${oldWords(x)}`));
    if (mine.length < 3) return false;
    return mine.filter((w) => line.has(w)).length > mine.length / 2 || (data.lang === 'vi' && (t.match(/[\u00C0-\u1EF9]/g) || []).length > mine.length / 2 && !/\b(the|is|it|or|this|that)\b/i.test(t));
  }
  const helper = () => agent || notes.flatMap((n) => n.replies || []).find((r) => r.kind === 'agent')?.author || 'Agent';
  // the same words are one version, under the name that wrote them first
  function versions(x) {
    const out = [], put = (words, name, key) => { if (same(words) && !out.some((v) => same(v.words) === same(words))) out.push({ words, name, key }); };
    if (x.kind === 'cut') return [{ words: oldWords(x), name: W.vCut, key: 'cut' }, { words: oldWords(x), name: W.vKeep, key: 'old' }];
    if (changed(x)) { put(oldWords(x), W.vOld, 'old'); put(x.text, W.vNew, 'new'); } else put(x.text, W.vNow, 'script');
    const n = {};
    for (const m of said(x)) {
      const theirs = m.kind === 'agent', words = theirs ? m.wording : isWording(x, m.text || '') ? m.text : '';
      if (!words || out.some((v) => same(v.words) === same(words))) continue;
      const who = theirs ? m.author : W.vYou; n[who] = (n[who] || 0) + 1;
      put(words, `${who} ${n[who]}`, 'own');
    }
    for (const words of own[x.id]?.earlier || []) if (words !== own[x.id].say_as) put(words, W.vYou, 'own');      // (how to say it is not other words)
    if (mineNow(x)) put(mineNow(x), W.vYou, 'own');
    for (const v of out) { const who = v.name.replace(/ \d+$/, ''); if (who !== v.name && n[who] === 1) v.name = who; }      // a number only when there are several
    const now = mineNow(x) && out.find((v) => same(v.words) === same(mineNow(x)));
    if (now && said(x).some((m) => m.kind !== 'agent' && alike(m.text || '', now.words))) {
      for (const v of out) if (v !== now && v.name === W.vYou) v.name = `${W.vYou} 1`;
      now.name = W.vYou;
    }
    return out;
  }
  function chosen(x, v) {
    const verdict = verdicts[x.id]?.verdict;
    if (x.kind === 'cut') return verdict === (v.key === 'cut' ? 'good' : 'old');
    if (mineNow(x)) return same(v.words) === same(mineNow(x));
    return (verdict === 'good' && v.key === 'new') || (verdict === 'old' && v.key === 'old') || v.key === 'script';
  }
  // what a line says now: the reviewer's own words, else the old or the new ones as chosen
  const nowSaid = (x) => ({ line: x.id, how: own[x.id]?.say_as, ...(mineNow(x) ? { which: 'text', text: mineNow(x) } : { which: changed(x) && x.kind !== 'cut' && verdicts[x.id]?.verdict === 'old' ? 'old' : 'new' }), take: own[x.id]?.take || 0 });
  const request = (x, v) => (v.key === 'old' || v.key === 'cut' ? { line: x.id, which: 'old' }
    : same(v.words) === same(x.text) && (v.key === 'new' || v.key === 'script') ? { line: x.id, which: 'new', take: mineNow(x) ? 0 : own[x.id]?.take || 0 }
      : { line: x.id, which: 'text', text: v.words, take: same(v.words) === same(nowText(x)) ? own[x.id]?.take || 0 : 0 });

  // ---------------------------------------------------------------- deciding
  async function choose(x, v, after = true) {
    if (!server().author()) return server().askName(() => choose(x, v, after));
    const who = server().author(), post = (path, body) => server().post(`${path}/${vid}`, { version: ver, line: x.id, author: who, ...body }), was = JSON.stringify(nowSaid(x));
    const words = v.key === 'own' ? v.words : '', verdict = !changed(x) || v.key === 'own' ? null : v.key === 'old' ? 'old' : 'good';
    if (x.kind !== 'cut' && same(words) !== same(mineNow(x))) own = (await post('/api/wording', { own: words })).wording;
    if (changed(x)) verdicts = (await post('/api/verdict', { verdict })).verdicts;
    // deciding settles the talk, unless a question of the reviewer's is still waiting
    if (talk(x).length && said(x).at(-1).kind === 'agent') await settle(x);
    if (JSON.stringify(nowSaid(x)) !== was) { live.stale(x); pump(); }
    if (!after) return redraw(x);
    shut(); server().toast(W.took(v.name), { action: [W.undo, () => openLine(x, { scroll: true })], ms: 6000 });
    const next = data.lines.slice(data.lines.indexOf(x) + 1).find((y) => asks(y) && !looked(y));
    if (next) openLine(next, { scroll: true, hear: true });
  }
  async function settle(x) {
    for (const n of talk(x).filter((n) => n.status !== 'approved')) {
      const r = await server().post(`/api/notes/${vid}/${n.id}`, { action: 'status', status: 'approved', author: server().author() });
      notes = notes.map((m) => (m.id === n.id ? { ...r.note, mine: m.mine } : m));
    }
  }
  async function send(x, text) {
    if (!server().author()) { server().askName(() => send(x, text)); return false; }
    const who = { author: server().author(), browser: server().browser }, last = talk(x).filter((n) => n.status !== 'approved').at(-1);
    try {
      if (last) {
        const r = await server().post(`/api/notes/${vid}/${last.id}`, { action: 'reply', text, ...who });
        notes = notes.map((n) => (n.id === last.id ? { ...r.note, mine: n.mine } : n));
      } else notes.push((await server().post(`/api/notes/${vid}`, { version: ver, t: x.t0 ?? 0, text, ...(x.kind === 'shot' ? { shot: x.shot.id, ...(await drawn(x)) } : { line_id: x.id }), ...who })).note);
    } catch { return false; }
    allTalk.delete(x.id); read(x); redraw(x); return true;
  }
  async function saveTake(x, dir) {
    if (!server().author()) return server().askName(() => saveTake(x, dir));
    unlock(); audio.pause();
    own = (await server().post(`/api/wording/${vid}`, { version: ver, line: x.id, author: server().author(), take: Math.max(0, (own[x.id]?.take || 0) + dir) })).wording;
    live.stale(x); pump(); redraw(x); playSide([nowSaid(x)], 'again');
  }
  async function rest() {
    if (!server().author()) return server().askName(rest);
    verdicts = (await server().post(`/api/verdict/${vid}`, { version: ver, all: true, author: server().author(), skip: changes().filter(open).map((x) => String(x.id)) })).verdicts;
    render();
  }

  // ---------------------------------------------------------------- pauses
  let pauseAt = null, stopAt = null;
  const pauseSet = (x) => own[x.id]?.[x.kind === 'pause' ? 'secs' : 'pause_before'];
  const pauseNow = (x) => { if (pauseSet(x) != null) return pauseSet(x); if (x.kind === 'pause') return +x.secs || 1.5; const k = live.segs.findIndex((s) => s.line === x); return live.segs[k - 1]?.usual ?? 0.35; };
  function retime(set = own) {      // the times of everything after the change move with it
    live.retime(set);
    data.lines.forEach((x, k) => { if (x.kind === 'cut') x.t0 = data.lines.slice(k + 1).find((y) => y.kind !== 'cut')?.t0 ?? x.t0; });
    place_again(); draw();
  }
  async function setPause(x, secs) {
    if (!server().author()) return server().askName(() => setPause(x, secs));
    own = (await server().post(`/api/wording/${vid}`, { version: ver, line: x.id, author: server().author(), pause: secs === '' ? '' : Math.max(0, Math.round(secs * 100) / 100) })).wording;
    retime(); redraw(x);
  }
  let trying = false;
  function tryPause(x, secs) { if (audio !== live) return; trying = true; retime({ ...own, [x.id]: { ...own[x.id], pause_before: secs } }); joinPlay(x); }
  function tried() { if (!trying) return; trying = false; retime(); }
  async function usePause(x, secs) {
    if (!server().author()) return server().askName(() => usePause(x, secs));
    tried(); await setPause(x, secs);
    if (said(x).at(-1)?.kind === 'agent') await settle(x);
    redraw(x);
  }
  function showPause(x) { const before = pauseAt != null && lineOf(pauseAt); pauseAt = before === x ? null : x.id; if (before && before !== x) redraw(before); redraw(x); }
  function joinPlay(x) {      // from the line before, over the pause, into this one
    const before = [...data.lines.slice(0, data.lines.indexOf(x))].reverse().find((y) => y.kind === 'say');
    follow = false; hush(); seek(before ? Math.max(before.t0, before.t1 - 4) : x.t0); stopAt = x.kind === 'pause' ? x.t1 + 2.5 : x.t0 + 2.5; play();
  }
  function pausePicker(x) {
    const box = el('div', 'pausepick'), now = pauseNow(x);
    box.onclick = (e) => e.stopPropagation();
    box.append(el('small', null, W.pause));
    for (const s of [0.5, 1, 1.5, 2]) box.append(button(now === s ? 'on' : '', `${s}`, () => setPause(x, s)));
    const less = button('', '−', () => setPause(x, now - 0.1)), more = button('', '+', () => setPause(x, now + 0.1)), hear = button('', '▶', () => joinPlay(x));
    hear.title = W.join; hear.setAttribute('aria-label', W.join);
    box.append(less, el('b', null, `${Math.round(now * 100) / 100} s`), more, hear);
    if (pauseSet(x) != null) { const k = button('', '×', () => setPause(x, '')); k.title = W.usual; k.setAttribute('aria-label', W.usual); box.append(k); }
    return box;
  }

  // ---------------------------------------------------------------- the voice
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
  const lit = (key) => { playing = key; document.querySelectorAll('[data-say]').forEach((b) => { const on = b.dataset.say === key; b.classList.toggle('playing', on); b.textContent = on ? '❚❚' : b.dataset.idle; }); };
  function hush() { heard++; side.pause(); lit(null); }
  async function playSide(reqs, key) {
    unlock(); audio.pause(); hush();
    const me = heard, at = id;
    lit(key);
    try {
      for (const req of reqs) {
        const s = await make(req);
        if (me !== heard || at !== id) return;
        side.src = s.url; side.playbackRate = +$('sSpeed').value;
        await side.play();
        await new Promise((done) => { side.onended = side.onpause = done; });
        if (me !== heard) return;
      }
    } catch (e) { if (me === heard && e.name !== 'AbortError' && e.name !== 'NotAllowedError') trouble(W.down); }
    if (me === heard) lit(null);
  }
  async function keep(x, words) {
    if (!server().author()) return new Promise((done) => server().askName(() => keep(x, words).then(done)));
    own = (await server().post(`/api/wording/${vid}`, { version: ver, line: x.id, author: server().author(), keep: words })).wording;
  }
  function hearVersion(x, v) {
    if (playing === v.name) return hush();
    heardLast = v.words; playSide([request(x, v)], v.name);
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
      retime(set) {      // the reviewer's pauses: before a line, or the length of a pause
        segs.forEach((s, k) => {
          const next = segs[k + 1]?.line, before = next && set[next.id]?.pause_before;
          s.gap = before ?? s.usual;
          if (!s.say && s.line.kind === 'pause') {      // a pause asked for before the next line takes this one's place
            s.dur = before ?? set[s.line.id]?.secs ?? (+s.line.secs || 1.5);
            s.gap = before != null ? 0 : s.usual;
          }
        });
        layout(); off = Math.min(off, (seg()?.dur || 0) + (seg()?.gap || 0)); emit('durationchange');
      },
      load(lines) {
        p.pause(); i = 0; off = 0;
        segs = lines.filter((x) => x.kind !== 'cut').map((line, k, all) => {
          const say = line.kind === 'say' || !!line.audio, next = all[k + 1];      // something to fetch and hear
          return { line, say, url: null, peaks: null, gap: !say ? 0 : next && next.scene !== line.scene ? 0.9 : 0.35,
            dur: say ? Math.max(1, (line.text || '').length / 14) : +line.secs || (line.kind === 'pause' ? 1.5 : 0.8) };
        });
        segs.forEach((s) => (s.usual = s.gap));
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
        place_again(); overruns(); draw();
      } catch {
        if (id !== key) break;
        trouble(W.down);
        await new Promise((r) => setTimeout(r, 8000));
      }
    }
    if (pumping === key) pumping = null;
  }
  const place_again = () => (data.scenes || []).forEach((s) => { const first = data.lines.find((x) => x.scene === s.id && x.t0 != null); if (first) s.t = first.t0; });

  // ---------------------------------------------------------------- the script: only words, and one sign each
  function words(x) {
    const p = el('p', 'words'), v = verdicts[x.id]?.verdict;
    if (mineNow(x)) p.textContent = mineNow(x);
    else if (!x.parts?.length || (v && !clean())) p.textContent = v === 'old' ? oldWords(x) : x.text || '';
    else (clean() ? x.parts.filter(([k]) => k !== '-') : x.parts).forEach(([kind, text], i) => {      // marks until it is decided
      if (i) p.append(' ');
      p.append(clean() || kind === '=' ? document.createTextNode(text) : el(kind === '+' ? 'ins' : 'del', null, text));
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
    const d = el('div', `sl ${x.kind}${openId === x.id ? ' opened' : ''}`);
    d.dataset.i = i; d.dataset.id = x.id;
    const who = newSpeaker(x, i);
    if (who) d.append(el('span', 'swho', who));
    const s = spokenLine(x) && !clean() ? state(x) : '';
    if (s) { const m = el('span', `sign ${s}`); m.title = W[s]; m.setAttribute('role', 'img'); m.setAttribute('aria-label', W[s]); d.append(m); }
    if (x.gap) d.append(el('p', 'nowords', W.noWords(x.secs)));
    else if (x.kind !== 'cut') d.append(words(x));
    else if (verdicts[x.id]?.verdict === 'old') d.append(el('p', 'words', oldWords(x)));
    else if (!clean()) d.append(el('del', 'gone', oldWords(x)));
    if (audio === live && !clean() && !x.gap && x.kind !== 'cut' && x.kind !== 'sound' && i > 0) {      // the silence before a line, or a pause's length
      const set = pauseSet(x);
      if (x.kind === 'say') d.append(button(`gapat${set != null ? ' set' : ''}`, set != null ? `${W.pause} ${set} s` : W.pause, () => showPause(x)));
      if (pauseAt === x.id) d.append(pausePicker(x));
    }
    if (data.shots?.length) { if (x.shots?.length > 1) d.append(el('small', 'spans', x.shots.join('–'))); }
    d.onclick = () => {
      if (getSelection()?.toString()) return;
      if (x.kind === 'pause' && !x.gap && audio === live && !clean()) return showPause(x);
      cursor = i;
      if (spokenLine(x) && !clean()) openLine(x, { hear: true }); else { follow = true; $('sFollow').hidden = true; hush(); seek(x.t0 ?? 0); play(); }
    };
    return d;
  }

  // ---------------------------------------------------------------- the side: the box, the versions, the talks
  function openLine(x, { scroll = false, hear = false } = {}) {
    const before = openId; openId = x.id; heardLast = null; allTalk.delete(x.id); read(x);
    audio.pause(); hush(); seek(x.t0 ?? 0); unfollow();
    if (before != null && before !== x.id && lineOf(before)) redraw(lineOf(before));
    redraw(x); loadBox(x);
    const r = rows.find((r) => r.line === x), box = $('sScroll');
    if (r) { const top = r.el.offsetTop - box.scrollTop; if (narrow.matches) requestAnimationFrame(() => (box.scrollTop = r.el.offsetTop - box.clientHeight / 4)); else if (scroll || top < 0 || top > box.clientHeight * 0.75) place(r.el, true); }
    if (hear && voice && x.kind !== 'shot') {
      const vs = versions(x), offer = proposed(x) && proposals(x).at(-1), v = (offer?.wording && vs.find((v) => same(v.words) === same(offer.wording))) || vs.find((v) => chosen(x, v)) || vs.find((v) => v.key === 'new') || vs[0];
      if (offer && !offer.wording && offer.pause_before != null) tryPause(x, offer.pause_before); else hearVersion(x, v);
    }
  }
  function shut() { if (openId == null) return; const x = lineOf(openId); openId = null; heardLast = null; hush(); if (x) redraw(x); loadBox(boxLine()); }
  // no line open: the box is about the line being spoken
  const boxLine = () => (openId != null && data ? lineOf(openId) : data && [...data.lines.slice(0, current + 1)].reverse().find(spokenLine) || data?.lines.find(spokenLine));
  const draftKey = (x) => `retake-draft-${vid}-${x.id}`;
  const short = (t, n = 4) => { const w = same(t).split(' '); return w.length > n ? `${w.slice(0, n).join(' ')}…` : w.join(' '); };
  let boxFor = null;
  function label(x) { $('sAt').textContent = x ? (x.kind === 'shot' ? W.shot(x.shot.id) : short(x.kind === 'cut' ? oldWords(x) : nowText(x))) : ''; }
  function loadBox(x) {
    if (!x) return;
    label(x);
    if (boxFor !== x.id) { boxFor = x.id; let t = ''; try { t = localStorage.getItem(draftKey(x)) || ''; } catch {} $('sTxt').value = t; }
    boxState();
  }
  function boxState() {
    $('sFoot').hidden = !$('sTxt').value.trim();
  }
  function typed() {
    const x = lineOf(boxFor); if (!x) return;
    try { $('sTxt').value ? localStorage.setItem(draftKey(x), $('sTxt').value) : localStorage.removeItem(draftKey(x)); } catch {}
    boxState();
  }
  const emptyBox = () => { $('sTxt').value = ''; typed(); };

  function versionsCard(force) {
    const card = $('sVers'), at = openId != null && !clean() ? lineOf(openId) : null, x = at?.kind === 'shot' ? null : at;
    if (!force && x && card.dataset.line === String(x.id) && card.contains(document.activeElement) && document.activeElement.isContentEditable) return;      // not under the cursor
    card.dataset.line = x ? x.id : '';
    card.hidden = !x; card.replaceChildren(); if (!x) return;
    const vs = versions(x), pick = vs.find((v) => chosen(x, v));
    // the chosen one, New and the newest proposal; the rest wait behind "older"
    const main = [pick, vs.find((v) => v.key === 'new'), [...vs].reverse().find((v) => v.key === 'own')];
    const some = allOf.has(x.id) || vs.length <= 3 ? vs : vs.filter((v) => main.includes(v));
    for (const n of proposals(x)) { const w = el('p', 'why'); w.append(el('b', null, n.author), ` ${n.text}`); card.append(w); }
    if (x.why) { const w = el('p', 'why'); w.append(el('b', null, W.why), ` ${x.why}`); card.append(w); }
    if (vs.length > 3) card.append(button('fold', allOf.has(x.id) ? W.fewer : W.older(vs.length - some.length), () => { allOf.has(x.id) ? allOf.delete(x.id) : allOf.add(x.id); versionsCard(true); }));
    some.forEach((v, n) => {
      const on = v === pick && (!!mineNow(x) || !!verdicts[x.id]?.verdict || looked(x) || !asks(x)), one = el('div', `ver${on ? ' on' : ''}${v.key === 'cut' ? ' iscut' : ''}`);
      const key = `${x.id}|${v.name}`, value = () => same(edits.get(key) ?? v.words), altered = () => !!value() && value() !== same(v.words);
      const h = button(`pl${playing === v.name ? ' playing' : ''}`, playing === v.name ? '❚❚' : '▶', async () => {
        if (!altered()) return hearVersion(x, v);
        unlock(); const words = value(); await keep(x, words); dropEdit(key); versionsCard(true);
        const made = versions(x).find((m) => same(m.words) === words); if (made) hearVersion(x, made);
      });
      h.dataset.say = v.name; h.dataset.idle = '▶'; h.title = `${W.hear} (${n + 1})`; h.setAttribute('aria-label', `${W.hear}: ${v.name}`);
      const use = async () => {
        if (!altered()) return choose(x, v);
        const words = value(); dropEdit(key); document.activeElement?.blur();
        await choose(x, versions(x).find((m) => same(m.words) === words) || { words, key: 'own', name: W.vYou });
      };
      const t = el('div', 'txt'), said_ = el('div', 'say', edits.get(key) ?? v.words);
      t.append(el('small', null, v.name), said_);
      if (x.kind === 'say') {      // the words are changed where they stand
        said_.contentEditable = 'plaintext-only'; said_.spellcheck = false; said_.title = W.edit; said_.setAttribute('role', 'textbox'); said_.setAttribute('aria-label', `${v.name}: ${W.edit}`);
        said_.oninput = () => { edits.set(key, said_.textContent); keepEdits(); };
        said_.onkeydown = (e) => {
          if (e.key === 'Enter') { e.preventDefault(); use(); }
          if (e.key === 'Escape') { e.preventDefault(); dropEdit(key); said_.textContent = v.words; said_.blur(); }
        };
      }
      const tail = el('span', 'mark2'), mark = button(on ? 'is' : 'isnt', on ? '✓' : W.choose, use);
      mark.title = W.choose; mark.setAttribute('aria-label', `${W.choose}: ${v.name}`); mark.setAttribute('aria-pressed', on);
      tail.append(mark);
      if (v === pick && voice && audio === live && x.kind === 'say') { const a = button('redo', '↻', () => saveTake(x, 1)); a.title = W.again; a.setAttribute('aria-label', W.again); tail.append(a); }
      one.append(h, t, tail); card.append(one);
    });
    const secs = pauseAsked(x);
    if (secs != null) {
      const on = pauseSet(x) === secs, one = el('div', `ver${on ? ' on' : ''}`), h = button('pl', '▶', () => tryPause(x, secs)), t = el('div', 'txt'), tail = el('span', 'mark2');
      h.title = W.join; h.setAttribute('aria-label', W.join);
      t.append(el('small', null, proposals(x).at(-1).author), el('div', 'say', `${W.pause} ${secs} s`));
      tail.append(button(on ? 'is' : 'isnt', on ? '✓' : W.choose, () => usePause(x, secs))); one.append(h, t, tail); card.append(one);
    }
  }

  // a proposal about how to say it, not what to say: heard here, taken with "use", the words stay
  function sayRow(x, r) {
    if (!r.say_as) return null;
    const row = el('div', 'att sayas'), on = own[x.id]?.say_as === r.say_as, k = button('pl', '▶', () => playSide([{ line: x.id, which: 'say_as', text: r.say_as }], 'say'));
    k.setAttribute('aria-label', W.hear);
    const use = button(`pick${on ? ' on' : ''}`, on ? `✓ ${W.said}` : W.choose, () => useSayAs(x, r.say_as));
    row.append(k, el('span', null, `${W.said}: ${r.say_as}`), use);
    return row;
  }
  async function useSayAs(x, how) {
    if (!server().author()) return server().askName(() => useSayAs(x, how));
    own = (await server().post(`/api/wording/${vid}`, { version: ver, line: x.id, author: server().author(), say_as: how })).wording;
    if (said(x).at(-1)?.kind === 'agent') await settle(x);
    live.stale(x); pump(); redraw(x);
  }
  function offer(x, msgs) {      // an untapped choice, or the newest files: shown on the folded card too
    let i = msgs.length - 1; while (i >= 0 && !msgs[i].choices) i--;
    if (i >= 0 && !msgs[i].chosen && open(x) && !msgs.slice(i + 1).some((m) => m.kind !== 'agent' && m.text)) return msgs[i];
    const last = msgs.filter((m) => m.kind === 'agent').at(-1);
    return last?.attach ? last : null;
  }
  let pendingNote = null;
  function toNote() {
    const n = pendingNote != null && notes.find((n) => n.id === pendingNote), x = n && lineOf(n.line_id);
    if (!x) return;
    pendingNote = null; openLine(x, { scroll: true });
  }
  // one card per discussed line, made by the same code as a film's notes
  function cards() {
    if (!data) return;
    const L = $('notes'), keep = L.scrollTop, filter = server().filter();
    L.replaceChildren();
    const inOrder = [], seenShot = new Set();
    for (const x of data.lines) { for (const id of x.shots || []) if (!seenShot.has(id)) { seenShot.add(id); const p = pics.find((p) => String(p.shot.id) === String(id)); if (p) inOrder.push(p); } inOrder.push(x); }
    const all = inOrder.filter((x) => talk(x).length), shown = all.filter((x) => filter === 'all' || (filter === 'pend' ? open(x) : !open(x)) || x.id === openId);
    for (const x of shown) {      // in the order of the script
      const msgs = said(x), first = talk(x)[0], picked = x.id === openId, vs = versions(x);
      const point = (m) => { const w = m.kind === 'agent' ? m.wording : isWording(x, m.text || '') ? m.text : '', v = w && vs.find((v) => same(v.words) === same(w)); return { ...m, text: v && m.kind !== 'agent' ? W.see(v.name) : `${m.text || ''}${v ? ` ${W.see(v.name)}` : ''}`.trim() }; };
      const all_ = msgs.map(point), from = !picked || allTalk.has(x.id) ? 0 : Math.max(0, all_.length - 1);
      const n = { id: first.id, version: ver, status: open(x) ? 'open' : 'approved', t: x.t0, t2: null, mine: first.mine, image: first.image, drawing: first.drawing,
        author: picked ? all_[from].author : all_.at(-1).author, text: picked ? all_[from].text : all_.at(-1).text, replies: picked ? all_.slice(from + 1) : [] };
      if (picked && all_[from].ri != null) Object.assign(n, { ri: all_[from].ri, nid: all_[from].nid, attach: all_[from].attach, choices: all_[from].choices, chosen: all_[from].chosen, see: all_[from].see, say_as: all_[from].say_as });
      const d = server().noteCard(n, {
        picked, line: x.id, peek: offer(x, msgs), extra: (r) => sayRow(x, r), label: x.kind === 'shot' ? W.shot(x.shot.id) : short(x.kind === 'cut' ? oldWords(x) : nowText(x), 3), onV: '', plain: true,
        state: unread(x) ? { cls: 'fixed', text: W.fresh } : open(x) ? null : { cls: 'approved', text: W.settled },
        earlier: picked && all_.length > 1 ? { n: all_.length - 1, shown: allTalk.has(x.id), toggle: () => { allTalk.has(x.id) ? allTalk.delete(x.id) : allTalk.add(x.id); cards(); } } : null,
        go: () => openLine(x, { scroll: true }),
        remove: n.mine && msgs.length === 1 ? async () => { await server().post(`/api/notes/${vid}/${first.id}`, { action: 'delete', author: server().author(), browser: server().browser }); notes = notes.filter((m) => m.id !== first.id); redraw(x); } : null,
      });
      L.append(d);
    }
    L.scrollTop = keep;
    L.querySelector('.picked')?.scrollIntoView({ block: 'nearest' });
    $('nonotes').hidden = shown.length > 0; $('nonotes').textContent = W.noTalk;
    $('count').textContent = '';
  }

  // ---------------------------------------------------------------- saving nothing, drawing all
  function counts() {
    const all = changes(), done = all.filter(looked).length;
    $('sCount').textContent = all.length ? W.looked(done, all.length) : '';
    const left = all.filter((x) => !looked(x) && !open(x)).length, b = $('sRest'); b.hidden = !left || clean(); b.textContent = W.rest(left);
  }
  function panel() { $('reviewView').classList.toggle('has-line', openId != null); versionsCard(); cards(); label(boxLine()); boxState(); relight(); screen(); }
  function redraw(x) {
    if (x.kind === 'shot') { panel(); return draw(); }
    const r = rows.find((r) => r.line === x); if (!r) return render();
    const d = row(x, +r.el.dataset.i); d.classList.toggle('on', r.el.classList.contains('on'));
    r.el.replaceWith(d); r.el = d; counts(); panel(); draw();
  }
  // ---------------------------------------------------------------- a storyboard beside the words
  const shotUrl = (name) => `${server().base}/shot/${vid}/${ver}/${encodeURIComponent(name)}`;
  function band(list, id, joined) {      // the words of one shot and its picture, one block
    const s = data.shots.find((s) => String(s.id) === String(id)), box = el('div', `shotband${joined ? ' joined' : ''}`), col = el('div', 'shotwords');
    if (!s) { list.append(box); box.append(col); return col; }
    const f = el('figure', 'board'), strip = el('div', `frames${(s.images || []).length > 1 ? ' many' : ''}`);
    f.dataset.shot = s.id; f.tabIndex = 0; f.setAttribute('role', 'button'); f.setAttribute('aria-label', `${W.shot(s.id)}: ${s.title || ''}`);
    for (const name of s.images || []) { const im = el('img'); im.src = shotUrl(name); im.alt = ''; strip.append(im); }
    const cap = el('figcaption'); cap.append(el('b', null, `${s.id}`), ` ${s.title || ''}`);
    f.append(strip, cap); if (s.sound) f.append(el('small', 'snd', s.sound)); f.append(el('small', 'over'));
    const x = pics.find((p) => String(p.shot.id) === String(s.id));
    f.onclick = () => openLine(x); f.onkeydown = (e) => { if (e.key === 'Enter') { e.stopPropagation(); openLine(x); } };
    box.append(col, f); list.append(box); return col;
  }
  // point at a line or a picture: it and what goes with it stay, the rest steps back
  function light(x) {
    const view = $('scriptView'), mine = x && (x.kind === 'shot' ? [String(x.shot.id)] : (x.shots || []).map(String));
    view.classList.toggle('lighting', !!mine?.length);
    view.querySelectorAll('figure.board').forEach((f) => f.classList.toggle('lit', !!mine?.includes(f.dataset.shot)));
    rows.forEach((r) => r.el.classList.toggle('lit', r.line === x || (x?.kind === 'shot' && (r.line.shots || []).map(String).includes(String(x.shot.id)))));
  }
  let pointed = null;      // what the mouse is on; else what is open
  const relight = () => light(pointed || (openId != null && data?.shots?.length ? lineOf(openId) : null));
  function point(x) { if (pointed === x) return; pointed = x; relight(); }
  // when each shot begins: with its first line, or half way into a line that runs over into it
  function spans() {
    if (!data?.shots?.length) return [];
    return data.shots.map((s) => {
      const id = String(s.id), first = data.lines.find((x) => String(x.shots?.[0]) === id), over = data.lines.find((x) => (x.shots || []).map(String).includes(id));
      const t = first ? first.t0 ?? 0 : over ? (over.t0 + over.t1) / 2 : 0;
      return { s, t: first && over && over !== first && over.t0 < first.t0 ? (over.t0 + over.t1) / 2 : t };
    });
  }
  const spanAt = (t) => { const all = spans(); let k = 0; for (let i = 0; i < all.length; i++) if (all[i].t <= t + 0.02) k = i; return all[k] && { ...all[k], end: all[k + 1]?.t ?? dur() }; };
  function overruns() {      // once every line is made: does the talking outlast the picture?
    if (audio !== live || !data?.shots?.length || live.segs.some((s) => s.say && !s.url)) return;
    const all = spans();
    all.forEach((a, i) => {
      const long = (all[i + 1]?.t ?? dur()) - a.t - (+a.s.secs || 0), f = $('scriptView').querySelector(`figure.board[data-shot="${a.s.id}"] .over`);
      if (f) f.textContent = a.s.secs && long > 0.3 ? W.over(long.toFixed(1)) : '';
    });
  }
  // the large view: the shot of this moment while playing, like a rough film; the open shot, to draw on
  const COLORS = ['#FF4D3A', '#FFD23F', '#3AD1FF'];
  let tool = 'arrow', color = COLORS[0], strokes = [], drawing = null, screenKey = '';
  function paint(g, list, w, h) {
    g.lineWidth = Math.max(2, w / 260); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const s of list) {
      g.strokeStyle = g.fillStyle = s.color; g.beginPath();
      if (s.type === 'pen') { s.pts.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h))); g.stroke(); continue; }
      const [ax, ay] = [s.a[0] * w, s.a[1] * h], [bx, by] = [s.b[0] * w, s.b[1] * h];
      if (s.type === 'box') g.strokeRect(ax, ay, bx - ax, by - ay);
      else if (s.type === 'circle') { g.ellipse((ax + bx) / 2, (ay + by) / 2, Math.abs(bx - ax) / 2, Math.abs(by - ay) / 2, 0, 0, 7); g.stroke(); }
      else { g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); const a = Math.atan2(by - ay, bx - ax), r = g.lineWidth * 4; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx - r * Math.cos(a - 0.45), by - r * Math.sin(a - 0.45)); g.lineTo(bx - r * Math.cos(a + 0.45), by - r * Math.sin(a + 0.45)); g.fill(); }
    }
  }
  function ink() {
    const c = $('sScreen').querySelector('canvas'), im = $('sScreen').querySelector('img'); if (!c || !im?.naturalWidth) return;
    c.width = im.clientWidth * 2; c.height = im.clientHeight * 2;
    const open = lineOf(openId), kept = open?.kind === 'shot' ? talk(open).flatMap((n) => n.drawing || []) : [];
    paint(c.getContext('2d'), [...kept, ...strokes, ...(drawing ? [drawing] : [])], c.width, c.height);
  }
  async function drawn(x) {      // what goes with a note on a picture: the shapes, and the picture with them on it
    if (!strokes.length) return {};
    const im = $('sScreen').querySelector('img'), c = el('canvas'); c.width = Math.min(1280, im.naturalWidth); c.height = Math.round(c.width * im.naturalHeight / im.naturalWidth);
    const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height); paint(g, strokes, c.width, c.height);
    const out = { drawing: strokes, image: c.toDataURL('image/jpeg', 0.82) }; strokes = []; return out;
  }
  function screen() {
    const box = $('sScreen'); if (!data?.shots?.length) { box.hidden = true; screenKey = ''; return; }
    const open = openId != null && lineOf(openId), shot = open?.kind === 'shot' ? open.shot : null, now = !shot && !audio.paused ? spanAt(audio.currentTime) : null, s = shot || now?.s;
    box.hidden = !s; if (!s) { screenKey = ''; return; }
    const files = s.images || [], k = now ? Math.min(files.length - 1, Math.floor(((audio.currentTime - now.t) / Math.max(0.1, now.end - now.t)) * files.length)) : +box.dataset.k || 0;
    const name = files[Math.max(0, Math.min(files.length - 1, k))], key = `${s.id}|${name}|${!!shot}`;
    $('scriptView').querySelectorAll('figure.board').forEach((f) => f.classList.toggle('current', !!now && f.dataset.shot === String(s.id)));
    if (key === screenKey) return;
    if (!screenKey.startsWith(`${s.id}|`)) strokes = [];
    screenKey = key; box.classList.toggle('drawable', !!shot); box.replaceChildren();
    const stage = el('div', 'frame'), im = el('img'), c = el('canvas'); im.alt = `${W.shot(s.id)}: ${s.title || ''}`; im.onload = ink; if (name) im.src = shotUrl(name); stage.append(im, c); box.append(stage);
    if (!shot) return;
    const bar = el('div', 'screenbar');
    for (const which of ['pen', 'arrow', 'box', 'circle']) {
      const b = document.querySelector(`#tools [data-tool=${which}]`).cloneNode(true); b.classList.toggle('on', which === tool);
      b.onclick = () => { tool = which; bar.querySelectorAll('.tb').forEach((t) => t.classList.toggle('on', t === b)); }; bar.append(b);
    }
    for (const hue of COLORS) { const b = button(`sw${hue === color ? ' on' : ''}`, '', () => { color = hue; bar.querySelectorAll('.sw').forEach((t) => t.classList.toggle('on', t === b)); }); b.style.setProperty('--c', hue); b.setAttribute('aria-label', hue); bar.append(b); }
    bar.append(button('tb', '↶', () => { strokes.pop(); ink(); }));
    files.forEach((f, i) => { if (files.length > 1) bar.append(button(`tb moment_${f === name ? ' on' : ''}`, `${i + 1}`, () => { box.dataset.k = i; screen(); })); });
    bar.append(button('tb shutx', '×', shut)); box.append(bar);
    const at = (e) => { const r = c.getBoundingClientRect(); return [+Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)).toFixed(4), +Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)).toFixed(4)]; };
    c.onpointerdown = (e) => { c.setPointerCapture(e.pointerId); const p = at(e); drawing = tool === 'pen' ? { type: 'pen', color, pts: [p] } : { type: tool, color, a: p, b: p }; };
    c.onpointermove = (e) => { if (!drawing) return; if (drawing.pts) drawing.pts.push(at(e)); else drawing.b = at(e); ink(); };
    c.onpointerup = () => { if (drawing && (drawing.pts ? drawing.pts.length > 2 : Math.hypot(drawing.b[0] - drawing.a[0], drawing.b[1] - drawing.a[1]) > 0.015)) strokes.push(drawing); drawing = null; ink(); };
  }

  function render() {
    if (!data) return;
    const list = $('sLines'), keep = $('sScroll').scrollTop; list.replaceChildren(); rows.length = 0;
    let scene = null, into = list, shown = null;
    const over = new Set();      // shots only run into
    $('scriptView').classList.toggle('boarded', !!data.shots?.length);
    data.lines.forEach((x, i) => {
      const at = data.shots?.length ? x.shots?.[0] ?? shown : null;
      if (x.scene !== scene) { scene = x.scene; const s = data.scenes?.find((s) => s.id === scene); if (s) list.append(el('h2', 'scene', s.name)); into = list; shown = null; }
      if (at != null && (at !== shown || into === list)) {
        const before = data.lines.slice(0, i).reverse().find((y) => y.shots?.length);
        into = band(list, at, !!before && before.shots.length > 1 && before.shots.includes(at)); shown = at;
      }
      if (clean() && x.kind === 'cut' && verdicts[x.id]?.verdict !== 'old') return;
      const d = row(x, i); rows.push({ line: x, el: d }); into.append(d);
      for (const id of (data.shots?.length && x.shots?.slice(1)) || []) if (!data.lines.some((y) => y.shots?.[0] === id)) over.add(id);
      const next = data.lines.slice(i + 1).find((y) => y.shots?.length);
      if (over.size && next?.shots[0] !== shown) { over.forEach((id) => band(list, id, true)); over.clear(); }      // after the last words of this shot
    });
    for (const [box, way] of [[$('sPrevPart'), 'prev'], [$('sNextPart'), 'next']]) {
      box.hidden = !parts[way]; box.textContent = way === 'prev' ? W.prevPart : W.nextPart;
      box.onclick = () => { audio.pause(); hush(); location.hash = `#/${parts[way]}`; };
    }
    $('sScroll').scrollTop = keep; current = -1; counts(); panel(); tick(); draw();
  }

  // ---------------------------------------------------------------- the player
  const dur = () => audio.duration || wave?.peaks.length / wave?.rate || Math.max(0, ...data.lines.map((x) => x.t1 || 0));
  const when = (n) => lineOf(n.line_id)?.t0 ?? n.t;
  const seek = (t) => { audio.currentTime = Math.max(0, Math.min(t, dur() || t)); tick(); };
  const play = () => { if (audio === live) unlock(); hush(); return audio.play().catch(() => {}); };
  const toggle = () => (audio.paused ? play() : audio.pause());
  function lineNow(t) { let at = -1; data.lines.forEach((x, i) => { if (x.kind !== 'cut' && x.t0 != null && x.t0 <= t + 0.02) at = i; }); return at; }
  function place(d, smooth) {      // a third of the way down the reading area
    const box = $('sScroll'), y = d.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - box.clientHeight / 3;
    box.scrollTo({ top: y, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  }
  function tick() {
    if (!data) return;
    const t = audio.currentTime, at = lineNow(t);
    screen();
    if (stopAt != null && t >= stopAt) { stopAt = null; audio.pause(); tried(); }
    $('sTime').replaceChildren(clock(t), el('span', 'of', ` / ${clock(dur() || 0)}`));
    $('sPlay').classList.toggle('playing', !audio.paused); $('sPlay').setAttribute('aria-pressed', !audio.paused);
    let scene = ''; for (const s of data.scenes || []) if (s.t <= t + 0.02) scene = s.name;
    $('sNow').textContent = scene;
    if (at !== current) {
      current = at;
      rows.forEach((r) => r.el.classList.toggle('on', data.lines[at] === r.line));
      const r = rows.find((r) => r.line === data.lines[at]);
      if (r && follow) place(r.el, true);
      if (openId == null && !$('sTxt').value) loadBox(boxLine()); else label(lineOf(boxFor));
    }
    draw();
    cancelAnimationFrame(frame);      // one loop, however many events ask for a redraw
    if (!audio.paused) frame = requestAnimationFrame(tick);
  }
  for (const a of [recorded, live]) ['play', 'pause', 'seeked', 'timeupdate', 'loadedmetadata', 'durationchange'].forEach((e) => a.addEventListener(e, () => a === audio && tick()));
  recorded.addEventListener('play', hush); live.addEventListener('play', hush);
  function unfollow() { if (!follow) return; follow = false; $('sFollow').hidden = false; }
  function jump(dir) {
    const t = audio.currentTime, list = data.lines.map((x, i) => ({ x, i })).filter(({ x }) => asks(x) && !(clean() && x.kind === 'cut'));
    const from = openId != null ? data.lines.indexOf(lineOf(openId)) : cursor;
    const next = from >= 0 ? (dir > 0 ? list.find((c) => c.i > from) : [...list].reverse().find((c) => c.i < from))
      : dir > 0 ? list.find((c) => (c.x.t0 ?? 0) >= t - 0.02) : [...list].reverse().find((c) => (c.x.t0 ?? 0) < t - 0.5);
    if (!next) return;
    cursor = next.i;
    if (!clean()) return openLine(next.x, { scroll: true, hear: true });
    follow = true; $('sFollow').hidden = true; seek(next.x.t0 ?? 0);
    const r = rows.find((r) => r.line === next.x); if (r) place(r.el, true);
  }
  // the timeline, drawn the way a film's is: ruler, scenes where shots are, marks, the sound, the playhead
  function draw() {
    const c = $('sWave'), dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight, d = data && dur();
    if (!w || !h || !d) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const cs = getComputedStyle(document.documentElement), v = (n) => cs.getPropertyValue(n).trim(), ink = v('--text'), fill = v('--fill'), muted = v('--muted'), acc = v('--accent');
    const PAD = 8, X = (t) => PAD + (t / d) * (w - 2 * PAD), head = audio.currentTime, px = X(head), tall = h > 80, RULE = tall ? 20 : 0, BAND = tall ? 20 : 0;
    g.font = `13px ${v('--font') || 'sans-serif'}`; g.textBaseline = 'middle';
    if (tall) {
      const step = [15, 30, 60, 120, 300].find((s) => (s / d) * w >= 64) || 600;
      g.fillStyle = muted;
      for (let t = 0; t <= d; t += step) { g.fillRect(X(t), RULE - 5, 1, 5); const label = clock(t); if (X(t) + 3 + g.measureText(label).width < w) g.fillText(label, Math.abs(px - X(t) - 12) < 22 ? px + 10 : X(t) + 3, RULE / 2); }
      const shots = spans(), scenes = shots.length ? shots.map((a) => ({ name: `${a.s.id}`, t: a.t })) : (data.scenes || []).filter((s) => s.t != null);
      scenes.forEach((s, i) => {
        const x0 = X(s.t), x1 = X(scenes[i + 1]?.t ?? d), now = head >= s.t && head < (scenes[i + 1]?.t ?? d + 1);
        g.fillStyle = now ? acc : fill; g.globalAlpha = now ? 0.22 : i % 2 ? 0.7 : 1; g.fillRect(x0 + 1, RULE + 1, Math.max(1, x1 - x0 - 2), BAND - 2); g.globalAlpha = 1;
        const letters = [...s.name]; let n = letters.length; const cut = () => letters.slice(0, n).join('') + (n < letters.length ? '…' : '');
        while (n > 3 && g.measureText(cut()).width > x1 - x0 - 9) n--;
        if (g.measureText(cut()).width <= x1 - x0 - 9) { g.fillStyle = ink; g.fillText(cut(), x0 + 5, RULE + BAND / 2 + 1); }
      });
    }
    const markY = RULE + BAND + 8, top = markY + 6, mid = top + (h - top) / 2, amp = Math.max(6, (h - top) / 2 - 3);
    const bar = (x, p) => { const a = Math.max(1, Math.min(1, p) * amp); g.fillStyle = ink; g.globalAlpha = x <= px ? 0.62 : 0.24; g.fillRect(x, mid - a, 1.4, a * 2); };
    if (audio === live) for (const s of live.segs) {      // made: its own shape; not yet: a flat pale line
      const x0 = X(s.t0), x1 = X(s.t0 + s.dur);
      if (!s.say) continue;
      if (!s.peaks) { g.fillStyle = fill; g.fillRect(x0, mid - 1, Math.max(1, x1 - x0 - 1), 2); continue; }
      for (let x = x0; x < x1; x += 2) {
        const k0 = Math.floor(((x - x0) / (x1 - x0)) * s.peaks.length), k1 = Math.max(k0 + 1, Math.ceil(((x + 2 - x0) / (x1 - x0)) * s.peaks.length));
        let p = 0; for (let k = k0; k < k1 && k < s.peaks.length; k++) p = Math.max(p, s.peaks[k]);
        bar(x, p * 1.4);
      }
    } else if (wave?.peaks.length) for (let x = PAD; x < w - PAD; x += 2) {
      const i0 = Math.floor(((x - PAD) / (w - 2 * PAD)) * d * wave.rate), i1 = Math.max(i0 + 1, Math.floor(((x + 2 - PAD) / (w - 2 * PAD)) * d * wave.rate));
      let p = 0; for (let i = i0; i < i1 && i < wave.peaks.length; i++) p = Math.max(p, wave.peaks[i] || 0);
      bar(x, p / 100);
    }
    g.globalAlpha = 1;
    const mark = (x, r, full, colour) => { g.beginPath(); g.arc(x, markY, r, 0, Math.PI * 2); g.lineWidth = 1.5; if (full) { g.fillStyle = colour; g.fill(); } else { g.strokeStyle = colour; g.stroke(); } };
    if (!clean() && w < 600) for (const x of changes()) { g.fillStyle = looked(x) ? '#2E9E5B' : '#E08E00'; g.fillRect(X(x.t0 ?? 0), markY - 3, 1.5, 6); }
    else if (!clean()) for (const x of changes()) if (!talk(x).length) mark(X(x.t0 ?? 0), openId === x.id ? 5 : 3, looked(x), looked(x) ? '#2E9E5B' : '#E08E00');
    if (!clean()) for (const x of data.lines) if (talk(x).length) mark(X(x.t0 ?? 0), openId === x.id ? 7 : 5, open(x), acc);
    g.fillStyle = acc; g.fillRect(px - 1, 0, 2, h);
    g.beginPath(); g.moveTo(px - 7, 0); g.lineTo(px + 7, 0); g.lineTo(px + 7, 7); g.lineTo(px, 14); g.lineTo(px - 7, 7); g.closePath(); g.fill();
  }

  // ---------------------------------------------------------------- wiring
  function accept() {      // Enter: the one heard last, else the marked one, else the new one
    let x = openId != null ? lineOf(openId) : null;
    if (x?.kind === 'shot') return false;
    if (!x) { const spoken = boxLine(); if (!spoken || !asks(spoken) || looked(spoken)) return false; x = spoken; }
    const vs = versions(x), v = vs.find((v) => same(v.words) === same(heardLast) && heardLast) || vs.find((v) => chosen(x, v)) || vs.find((v) => v.key === 'new') || vs[0];
    choose(x, v); return true;
  }
  function wire() {
    const c = $('sWave'); let down = false;
    const at = (e) => { const r = c.getBoundingClientRect(); return (Math.max(0, Math.min(1, (e.clientX - r.left - 8) / (r.width - 16)))) * dur(); };
    c.addEventListener('pointerdown', (e) => { down = true; c.setPointerCapture(e.pointerId); shut(); follow = true; $('sFollow').hidden = true; cursor = -1; current = -1; seek(at(e)); });
    c.addEventListener('pointermove', (e) => { if (down) { current = -1; seek(at(e)); } });
    c.addEventListener('pointerup', () => (down = false)); c.addEventListener('pointercancel', () => (down = false));
    const toggleAll = () => { stopAt = null; tried(); shut(); toggle(); };
    $('sPlay').onclick = toggleAll; $('sPlay').title = W.play; $('sPlay').setAttribute('aria-label', W.play);
    $('sPrev').textContent = W.earlier; $('sNext').textContent = W.later; $('sPrev').title = W.prev; $('sNext').title = W.next;
    $('sPrev').onclick = () => jump(-1); $('sNext').onclick = () => jump(1);
    $('sSpeed').onchange = (e) => { recorded.playbackRate = live.playbackRate = live.el.playbackRate = side.playbackRate = +e.target.value; }; $('sSpeed').title = W.speed;
    $('sFollow').textContent = W.follow; $('sFollow').onclick = () => { follow = true; $('sFollow').hidden = true; const r = rows.find((r) => r.line === data.lines[current]); if (r) place(r.el, true); };
    $('sRest').onclick = rest;
    const t = $('sTxt'), ask = $('sAskBtn');
    t.oninput = typed;
    t.onfocus = () => { if (openId == null && boxLine()) openLine(boxLine()); };
    ask.onclick = async () => { const x = lineOf(boxFor), words = t.value.trim(); if (!x || !words) return t.focus(); ask.disabled = true; if (await send(x, words)) emptyBox(); ask.disabled = false; };
    t.onkeydown = (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') ask.onclick(); if (e.key === 'Escape') { t.blur(); shut(); } };
    const box = $('sScroll');      // a hand on the text stops the following
    box.addEventListener('pointermove', (e) => {
      if (!data?.shots?.length || e.pointerType !== 'mouse') return;
      const f = e.target.closest('.board'), row_ = e.target.closest('.sl');
      point(f ? pics.find((p) => String(p.shot.id) === f.dataset.shot) : row_ ? data.lines[+row_.dataset.i] : null);
    });
    box.addEventListener('pointerleave', () => point(null));
    box.addEventListener('wheel', unfollow, { passive: true }); box.addEventListener('touchmove', unfollow, { passive: true });
    box.addEventListener('click', (e) => { if (!e.target.closest('.sl,button,.board')) shut(); });
    new ResizeObserver(draw).observe(c);
    document.addEventListener('keydown', (e) => {
      if ($('scriptView').hidden || /TEXTAREA|INPUT|SELECT/.test(e.target.tagName) || e.target.isContentEditable || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
      const k = e.key.toLowerCase();
      if (e.code === 'Space' || k === 'k') { if (e.target.closest('button')) e.target.blur(); e.preventDefault(); toggleAll(); }
      else if (k === 'n') { e.preventDefault(); jump(1); }
      else if (k === 'p') { e.preventDefault(); jump(-1); }
      else if (k === 's') server().fold();
      else if (k === 'escape') { const p = pauseAt != null && lineOf(pauseAt); if (p) showPause(p); else shut(); }
      else if (/^[1-9]$/.test(k)) { const b = $('sVers').querySelectorAll('.ver .pl')[+k - 1]; if (b) { e.preventDefault(); b.click(); } }
      // Enter keeps the version heard last, also with the player's buttons or a version's ▶ still focused
      else if (e.key === 'Enter' && (!e.target.closest('button,a') || e.target.closest('.splayer, .ver .pl'))) { if (accept()) e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); seek(audio.currentTime - (e.shiftKey ? 10 : 3)); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); seek(audio.currentTime + (e.shiftKey ? 10 : 3)); }
      else if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) unfollow();
    });
  }
  let wired = false;
  function leaveAll() { audio.pause(); hush(); live.clear(); openId = null; pointed = null; pauseAt = stopAt = null; boxFor = null; data = null; id = null; allOf.clear(); allTalk.clear(); for (const i of ['sBox', 'sVers']) $(i).hidden = true; }

  window.SCRIPT = {
    async open(video, version) {
      if (!wired) { wired = true; wire(); }
      $('scriptView').hidden = false; $('sBox').hidden = false;
      const key = `${video.id}/${version.v}`;
      if (key === id) {
        const back = server().goLine; server().goLine = null;
        return back != null && lineOf(back) ? openLine(lineOf(back), { scroll: true }) : panel();
      }
      const want = pendingNote; leaveAll(); pendingNote = want; $('sBox').hidden = false;
      audio = recorded; own = {}; voice = false; trouble(''); $('sMade').textContent = '';
      id = key; vid = video.id; ver = version.v; notes = []; verdicts = {}; wave = null; follow = true; current = -1; cursor = -1;
      $('sFollow').hidden = true; $('sLines').textContent = W.loading; $('sCount').textContent = ''; $('sRest').hidden = true; $('sPrevPart').hidden = $('sNextPart').hidden = true; $('sScroll').scrollTop = 0; $('notes').replaceChildren(); $('nonotes').hidden = true;
      edits.clear(); try { for (const [k, t] of JSON.parse(localStorage.getItem(`retake-edits-${vid}`) || '[]')) edits.set(k, t); } catch {}
      seen = {}; try { seen = JSON.parse(localStorage.getItem(`retake-seen-${vid}`) || '{}'); } catch {}
      const [s, n] = await Promise.all([server().api(`/api/script/${key}`), server().api(`/api/notes/${vid}`)]);
      if (id !== key) return;
      data = s.script; agent = s.agent || ''; parts = { prev: s.prev, next: s.next }; verdicts = s.verdicts; notes = n.notes; own = s.wording || {}; voice = s.voice;
      $('sTxt').placeholder = W.box(helper()); $('sAskBtn').textContent = W.askWho(helper());
      pics = (data.shots || []).map((s) => ({ id: `shot:${s.id}`, kind: 'shot', shot: s, text: s.title || '' }));
      (data.shots || []).forEach((s, k) => {      // a picture nobody speaks over stays for its own length
        const has = (id) => data.lines.some((x) => (x.shots || []).map(String).includes(String(id)));
        if (has(s.id)) return;
        const before = data.shots.slice(0, k).reverse().find((p) => has(p.id));
        const at = before ? data.lines.map((x) => (x.shots || []).map(String).includes(String(before.id))).lastIndexOf(true) + 1 : 0;
        data.lines.splice(at, 0, { id: `gap-${s.id}`, kind: 'pause', gap: true, secs: +s.secs || 2, shots: [s.id], text: '', scene: data.lines[Math.max(0, at - 1)]?.scene });
      });
      const reading = !data.lines.some((x) => x.kind === 'say' && x.t0 != null);      // no recording: read it now
      if (reading) {
        audio = live; live.load(data.lines); live.retime(own);
        let t = 0; for (const x of data.lines) { if (x.kind === 'cut') x.t0 = t; else t = x.t1; }
        data.lines.forEach((x, k) => { if (x.kind === 'cut') x.t0 = data.lines.slice(k + 1).find((y) => y.kind !== 'cut')?.t0 ?? t; });
        place_again(); if (!voice) trouble(W.none);
      } else { audio.src = `${server().base}/media/${key}`; }
      audio.playbackRate = +$('sSpeed').value;
      render(); loadBox(boxLine()); pump();
      pics.forEach((p) => { p.t0 = spans().find((a) => String(a.s.id) === String(p.shot.id))?.t ?? 0; });
      $('sAsk').replaceChildren();
      if (data.see) { const k = button('see-item', `→ ${server().titleOf(data.see)}`, () => { try { sessionStorage.setItem('retake-back', JSON.stringify({ hash: location.hash, line: null, item: data.see })); } catch {} location.hash = `#/${data.see}`; }); $('sAsk').append(k); }
      const back = server().goLine; server().goLine = null;
      if (back != null && lineOf(back)) openLine(lineOf(back), { scroll: true });
      toNote();
      if (!reading) try { wave = await server().api(`/api/wave/${key}`); draw(); } catch {}
    },
    note(n) { pendingNote = n; if (data) toNote(); },
    close() { if (id === null) return; leaveAll(); $('scriptView').hidden = true; },
    cards,
    render,
    async refresh() {      // replies and taps made elsewhere
      if (!data) return;
      const key = id, [s, n] = await Promise.all([server().api(`/api/script/${key}`), server().api(`/api/notes/${vid}`)]);
      if (id !== key) return;
      const state_ = (x) => JSON.stringify([verdicts[x.id], own[x.id], talk(x)]), before = data.lines.map(state_), words_ = data.lines.map((x) => JSON.stringify(nowSaid(x)));
      verdicts = s.verdicts; notes = n.notes; own = s.wording || {};
      if (audio === live) retime();
      data.lines.forEach((x, i) => {
        if (state_(x) === before[i]) return;
        if (JSON.stringify(nowSaid(x)) !== words_[i]) { live.stale(x); pump(); }
        redraw(x);
      });
    },
  };
})();

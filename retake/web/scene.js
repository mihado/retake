/* The film as scenes: the map in the header of every page. A scene's own page is the storyboard page, put together
   by the server from the scene's words and boards. */
(() => {
  const $ = (id) => document.getElementById(id);
  const pt = document.documentElement.lang.startsWith('pt');
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const W = pt ? { film: 'O filme', words: 'texto', pictures: 'imagens', movie: 'filme', ofLines: (a, b) => `${a} de ${b} falas`, news: (n) => `${n} mudaram`, prev: 'Cena anterior', nextOne: 'Próxima cena', map: 'Cenas', board: 'Quadro', wordsOnly: 'Texto', reel: 'Filme', watch: 'Ver o filme', playAll: 'Reproduzir tudo daqui', playAllTitle: 'Reproduzir esta cena e todas as seguintes', lockIt: 'travar', notYet: 'ainda não', locked: 'travada', version: 'versão' }
    : { film: 'The film', words: 'words', pictures: 'pictures', movie: 'film', ofLines: (a, b) => `${a} of ${b} lines`, news: (n) => `${n} changed`, prev: 'Previous scene', nextOne: 'Next scene', map: 'Scenes', board: 'Board', wordsOnly: 'Words', reel: 'Film', watch: 'Watch the film', playAll: 'Play all from here', playAllTitle: 'Play this scene and every scene after it', lockIt: 'lock it', notYet: 'not yet', locked: 'locked', version: 'version' };
  const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const vid = (s) => `scene-${s.id.toLowerCase()}`;
  let map = null;

  // ---------------------------------------------------------------- the map, in the header of every page
  const flat = () => (map?.parts || []).flatMap((p) => p.scenes);
  const sceneOf = () => {      // the scene this page belongs to
    const id = location.hash.match(/^#\/([a-z0-9-]+)/)?.[1];
    return (id && (flat().find((s) => vid(s) === id || s.boards.includes(id) || s.films.includes(id)) || flat().find((s) => s.script === id))) || null;
  };
  // A scene shows its board. One with a film and no board shows the film; with both, the board comes first and the
  // switch in the header goes to the film: #/scene-s4/film, #/scene-s4/board. A note's link is about the words or a shot.
  const filmFor = (hash) => {
    const m = hash.match(/^#\/(scene-[a-z0-9-]+)(?:\/(film|board|note)\b)?/), s = m && flat().find((x) => vid(x) === m[1]);
    if (!s?.films.length) return null;
    if (m[2] === 'film') return s.shots ? null : s.films[0];      // a drawn scene keeps its own page, the film in the picture's place
    return !m[2] && !s.shots ? s.films[0] : null;
  };
  function viewSwitch(s) {
    const hereFilm = /\/film\b/.test(location.hash || '');
    const box = el('div', 'tabs sview'), film = s.films.some((f) => location.hash.startsWith(`#/${f}`)) || !!filmFor(location.hash) || (s.films.length > 0 && hereFilm);
    box.setAttribute('role', 'group');
    for (const [on, label, to] of [[!film, s.shots ? W.board : W.wordsOnly, 'board'], [film, `▶ ${W.reel}`, 'film']]) {
      const k = el('button', on ? 'on' : '', label); k.setAttribute('aria-pressed', on); k.onclick = () => { if (!on) location.hash = `#/${vid(s)}/${to}`; }; box.append(k);
    }
    return box;
  }
  function header() {
    let box = $('sceneNav');
    if (!map?.parts) { box?.remove(); return; }
    if (!box) {
      box = el('div', 'scenenav'); box.id = 'sceneNav';
      const step = (cls, mark, label, way) => { const k = el('button', `sstep ${cls}`, mark); k.title = label; k.setAttribute('aria-label', label); k.onclick = () => { const all = flat(), i = all.indexOf(sceneOf()); if (all[i + way]) location.hash = `#/${vid(all[i + way])}`; }; return k; };
      const now = el('button', 'snow'); now.setAttribute('aria-expanded', 'false'); now.onclick = () => panel(!$('sceneMap'));
      box.append(step('back', '‹', W.prev, -1), now, step('on', '›', W.nextOne, 1));
      $('vers').before(box);
    }
    const s = sceneOf(), now = box.querySelector('.snow');
    now.replaceChildren(s ? s.id : W.film, el('span', 'long', s ? ` · ${s.title}` : ''));
    now.title = W.map; now.setAttribute('aria-label', `${W.map}: ${now.textContent}`);
    box.querySelectorAll('.sstep').forEach((k) => (k.hidden = !s));
    box.querySelector('.sview')?.remove(); if (s?.films.length) box.prepend(viewSwitch(s));
    let all = box.querySelector('.splayall');
    if (!all) {
      all = el('button', 'splayall', `▶ ${W.playAll}`); all.title = W.playAllTitle; all.setAttribute('aria-label', W.playAll);
      all.onclick = () => window.RT?.playAllFrom?.(sceneOf()?.id);
      box.append(all);
    }
    all.hidden = !s; all.textContent = `▶ ${W.playAll}`;
    box.querySelector('.slock')?.remove();
    if (s) {
      const lk = el('div', `slock${s.lock === 'locked' ? ' locked' : ''}`);
      if (s.lock === 'locked') lk.append(el('span', 'slockmark', W.locked));
      for (const [val, label] of [['locked', W.lockIt], ['not yet', W.notYet]]) {
        const k = el('button', `btn small${s.lock === val ? ' on' : ''}`, s.lock === val ? `✓ ${label}` : label);
        k.type = 'button'; k.setAttribute('aria-pressed', s.lock === val); k.disabled = s.lock === val;
        k.onclick = () => { if (s.lock !== val) window.RT?.lockScene?.(s.id, val); };
        lk.append(k);
      }
      box.append(lk);
    }
    box.querySelector('.sbvers')?.remove();
    if (s && (s.board_versions || []).length > 1) {
      const here = +((location.hash.match(/[?&]board=(\d+)/) || [])[1] || s.board_version || s.board_versions.at(-1));
      const bg = el('div', 'sbvers'); bg.append(el('span', null, W.version));
      s.board_versions.forEach((v, i) => {
        if (i) bg.append(el('span', 'vsep', '|'));
        const k = el('button', v === here ? 'on' : '', String(v)); k.type = 'button'; k.setAttribute('aria-pressed', v === here);
        k.onclick = () => { panel(false); location.hash = `#/${vid(s)}${v === s.board_version ? '' : `?board=${v}`}`; };
        bg.append(k);
      });
      box.append(bg);
    }
  }
  function panel(on) {
    $('sceneMap')?.remove(); $('sceneNav')?.querySelector('.snow').setAttribute('aria-expanded', !!on);
    if (!on) return;
    const box = el('nav', 'scenemap'); box.id = 'sceneMap'; box.setAttribute('aria-label', W.map);
    const head = el('div', 'mrow mhead'); head.append(el('span'), el('span', null, W.words), el('span', null, W.pictures), el('span', null, W.movie)); box.append(head);
    const here = sceneOf(), changed = flat().reduce((n, s) => n + s.news, 0);
    if (changed) head.firstChild.replaceChildren(el('b', 'nws', W.news(changed)));
    const state = (v, label, note) => { const x = el('span', `mstate ${v}`, note || ''); x.title = `${label}: ${v}${note ? `, ${note}` : ''}`; x.setAttribute('aria-label', x.title); return x; };
    const watch = (s) => { const x = el('span', 'mwatch', '▶'); x.title = `${W.watch}: ${s.id}`; x.setAttribute('role', 'link'); x.setAttribute('aria-label', x.title); x.onclick = (e) => { e.stopPropagation(); panel(false); location.hash = `#/${vid(s)}/film`; }; return x; };
    for (const p of map.parts) {
      box.append(el('h3', null, `${p.id} · ${p.title}`));
      for (const s of p.scenes) {
        const k = el('button', `mrow${here?.id === s.id ? ' here' : ''}`), name = el('span', 'mname', `${s.id} · ${s.title}`);
        if (here?.id === s.id) k.setAttribute('aria-current', 'true');
        if (s.secs) name.append(el('small', null, clock(s.secs)));
        if (s.news) name.append(el('small', 'nws', W.news(s.news)));
        k.append(name, state(s.words, W.words), state(s.pictures, W.pictures, s.pictures === 'some' ? W.ofLines(s.drawn, s.lines) : ''), s.films.length ? watch(s) : state(s.film, W.movie));
        k.onclick = () => { panel(false); location.hash = `#/${vid(s)}`; };
        box.append(k);
      }
    }
    document.body.append(box);
    box.querySelector('.here')?.scrollIntoView({ block: 'center' });
  }
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('sceneMap')) { e.stopPropagation(); panel(false); } }, true);
  addEventListener('pointerdown', (e) => { if ($('sceneMap') && !e.target.closest('#sceneMap, #sceneNav')) panel(false); });

  async function load() { try { const m = await window.RT.api('/api/map'); map = m.parts ? m : null; } catch { return; } header(); }
  const news = (but) => flat().reduce((n, s) => n + (s.id === but ? 0 : s.news), 0);
  const nextNews = (sid, dir) => {      // the next scene, that way, with something changed
    const all = flat(), i = all.findIndex((s) => s.id === sid), s = (dir > 0 ? all.slice(i + 1) : all.slice(0, i).reverse()).find((x) => x.news);
    return s && vid(s);
  };
  function markLock(sid, choice) { const s = flat().find((x) => x.id === sid); if (s) { s.lock = choice; header(); } }
  window.SCENE = { load, header, news, nextNews, filmFor, sceneOf, all: flat, vid, markLock };
})();

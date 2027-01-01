/* The film as scenes: the map in the header of every page. A scene's own page is the storyboard page, put together
   by the server from the scene's words and boards. */
(() => {
  const $ = (id) => document.getElementById(id);
  const pt = document.documentElement.lang.startsWith('pt');
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const W = pt ? { film: 'O filme', words: 'texto', pictures: 'imagens', movie: 'filme', ofLines: (a, b) => `${a} de ${b} falas`, news: (n) => `${n} mudaram`, prev: 'Cena anterior', nextOne: 'Próxima cena', map: 'Cenas', board: 'Quadro', wordsOnly: 'Texto', reel: 'Filme', watch: 'Ver o filme', playAll: 'Reproduzir tudo daqui', playAllTitle: 'Reproduzir esta cena e todas as seguintes', lockIt: 'travar', notYet: 'ainda não', locked: 'travada', version: 'versão', menu: 'Mais', notesPanel: 'Notas', who: 'Quem sou eu', notesPicture: 'Notas na imagem', help: 'Ajuda', filmOverview: 'O filme', language: 'Idioma', filmInVi: 'Filme disponível em vietnamita', noEnglishFilm: 'Ainda sem filme em inglês' }
    : { film: 'The film', words: 'words', pictures: 'pictures', movie: 'film', ofLines: (a, b) => `${a} of ${b} lines`, news: (n) => `${n} changed`, prev: 'Previous scene', nextOne: 'Next scene', map: 'Scenes', board: 'Board', wordsOnly: 'Words', reel: 'Film', watch: 'Watch the film', playAll: 'Play all from here', playAllTitle: 'Play this scene and every scene after it', lockIt: 'lock it', notYet: 'not yet', locked: 'locked', version: 'version', menu: 'More', notesPanel: 'Notes', who: 'Who I am', notesPicture: 'Notes on the picture', help: 'Help', filmOverview: 'Film overview', language: 'Language', filmInVi: 'Film available in Vietnamese', noEnglishFilm: 'No English film yet' };
  const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const vid = (s) => `scene-${s.id.toLowerCase()}`;
  let map = null;
  const PLAYALL_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 5H3"/><path d="M10 12H3"/><path d="M10 19H3"/><path d="M15 12.003a1 1 0 0 1 1.517-.859l4.997 2.997a1 1 0 0 1 0 1.718l-4.997 2.997a1 1 0 0 1-1.517-.86z"/></svg>';
  let langObserver = null;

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
    const ready = window.SCRIPT?.sceneFilmAvailable?.();
    const filmReady = ready == null ? true : !!ready;
    const hereFilm = /\/film\b/.test(location.hash || '');
    const film = filmReady && (s.films.some((f) => location.hash.startsWith(`#/${f}`)) || !!filmFor(location.hash) || (s.films.length > 0 && hereFilm));
    const noteText = !filmReady ? (s.films.length ? W.filmInVi : W.noEnglishFilm) : '';
    const box = el('div', 'tabs sview');
    box.id = 'sceneView'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', `${s.shots ? W.board : W.wordsOnly} / ${W.reel}`);
    for (const [on, label, to] of [[!film, s.shots ? W.board : W.wordsOnly, 'board'], [film, W.reel, 'film']]) {
      const k = el('button', on ? 'on' : '', label); k.type = 'button'; k.setAttribute('aria-pressed', on);
      if (to === 'film' && !filmReady) {
        k.disabled = true; k.title = noteText; k.setAttribute('aria-label', `${W.reel} — ${noteText}`);
      }
      k.onclick = () => { if (k.disabled) return; if (!on) location.hash = `#/${vid(s)}/${to}`; };
      box.append(k);
    }
    let note = null;
    if (!filmReady && noteText) { note = el('span', 'filmnote', noteText); note.title = noteText; }
    return { box, note };
  }
  function renderLang() {
    const host = $('sceneLang'); if (!host) return;
    const vers = $('vers');
    const buttons = vers && !vers.hidden ? [...vers.querySelectorAll('.languages button')] : [];
    if (!buttons.length) { host.hidden = true; host.replaceChildren(); return; }
    host.hidden = false;
    const labels = buttons.map((b) => b.textContent || '');
    const active = Math.max(0, buttons.findIndex((b) => b.classList.contains('on') || b.getAttribute('aria-pressed') === 'true'));
    let sel = host.querySelector('select');
    const hadFocus = !!sel && document.activeElement === sel;
    if (!sel || sel.dataset.opts !== JSON.stringify(labels)) {
      sel = el('select', 'slang');
      sel.setAttribute('aria-label', W.language); sel.title = W.language;
      labels.forEach((label, i) => { const o = el('option', null, label); o.value = String(i); sel.append(o); });
      sel.dataset.opts = JSON.stringify(labels);
      sel.onchange = () => {
        const bs = [...($('vers')?.querySelectorAll('.languages button') || [])];
        const b = bs[+sel.value];
        if (b && b.getAttribute('aria-pressed') !== 'true') b.click();
      };
      host.replaceChildren(sel);
      if (hadFocus) sel.focus({ preventScroll: true });
    }
    if (sel.value !== String(active)) sel.value = String(active);
  }
  function observeLang() {
    const vers = $('vers');
    if (!vers || langObserver) return;
    langObserver = new MutationObserver(renderLang);
    langObserver.observe(vers, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class', 'aria-pressed'] });
  }
  function playAllButton() {
    let b = $('scenePlayAll');
    if (!b) {
      b = el('button', 'splayall'); b.id = 'scenePlayAll'; b.type = 'button';
      b.innerHTML = `${PLAYALL_SVG}<span class="palbl"></span>`;
      b.onclick = (e) => { e.stopPropagation(); const cur = sceneOf(); if (cur) window.RT?.playAllFrom?.(cur.id); };
    }
    const label = b.querySelector('.palbl'); if (label) label.textContent = W.playAll;
    b.title = W.playAllTitle; b.setAttribute('aria-label', W.playAll);
    return b;
  }
  function ensureMenu() {
    let m = $('sceneMenu');
    if (!m) {
      m = el('div', 'scenemenu'); m.id = 'sceneMenu'; m.hidden = true; m.setAttribute('role', 'menu');
      document.body.append(m); m.addEventListener('click', (e) => e.stopPropagation());
    }
    return m;
  }
  function lockSwitch(s, extra = '') {
    const lk = el('div', `slock${s.lock === 'locked' ? ' locked' : ''}${extra ? ' ' + extra : ''}`);
    lk.setAttribute('role', 'group'); lk.setAttribute('aria-label', W.locked);
    const locked = s.lock === 'locked';
    const a = el('button', `btn small${locked ? ' on' : ''}`, locked ? W.locked : W.lockIt);
    a.type = 'button'; a.disabled = locked; a.setAttribute('aria-pressed', locked);
    a.onclick = () => { if (!locked) window.RT?.lockScene?.(s.id, 'locked'); };
    const b = el('button', `btn small${s.lock === 'not yet' ? ' on' : ''}`, W.notYet);
    b.type = 'button'; b.disabled = s.lock === 'not yet'; b.setAttribute('aria-pressed', s.lock === 'not yet');
    b.onclick = () => { if (s.lock !== 'not yet') window.RT?.lockScene?.(s.id, 'not yet'); };
    lk.append(a, b); return lk;
  }
  function header() {
    const top = document.querySelector('header.top');
    let box = $('sceneNav');
    const isScenePage = /^#\/scene-[a-z0-9-]+\b/.test(location.hash || '');
    const s = isScenePage ? sceneOf() : null;
    const menu = ensureMenu();
    const W_ = window.RT?.words?.() || {};
    const vers = $('vers');
    if (!map?.parts) {
      ['sceneView', 'sceneLang', 'scenePlayAll'].forEach((id) => $(id)?.remove());
      box?.remove(); $('sceneMenuBtn')?.remove(); menu.hidden = true; top?.classList.remove('scene-head');
      if (vers && menu.contains(vers)) { const who = $('whoBtn'); if (who) who.parentElement.insertBefore(vers, who); }
      return;
    }
    top?.classList.toggle('scene-head', !!s);
    if (box) box.hidden = !s;
    if (!box) {
      box = el('div', 'scenenav'); box.id = 'sceneNav';
      const step = (cls, mark, label, way) => { const k = el('button', `sstep ${cls}`, mark); k.type = 'button'; k.title = label; k.setAttribute('aria-label', label); k.onclick = () => { const all = flat(), i = all.indexOf(sceneOf()); if (all[i + way]) location.hash = `#/${vid(all[i + way])}`; }; return k; };
      const now = el('button', 'snow'); now.type = 'button'; now.setAttribute('aria-expanded', 'false'); now.onclick = () => panel(!$('sceneMap'));
      box.append(step('back', '‹', W.prev, -1), now, step('on', '›', W.nextOne, 1));
      top?.append(box);
    }
    // scene header only keeps: back, scene picker with ‹ ›, space, lock switch, notes panel, menu
    box.querySelectorAll('.sbvers, .slock, .sview, .splayall, .filmnote').forEach((n) => n.remove());
    const now = box.querySelector('.snow');
    now.replaceChildren(s ? s.id : W.film, el('span', 'long', s ? ` · ${s.title}` : ''));
    now.title = W.map; now.setAttribute('aria-label', `${W.map}: ${now.textContent}`);
    box.querySelectorAll('.sstep').forEach((k) => (k.hidden = !s));
    top?.querySelectorAll(':scope > .slock, :scope > .chg-nav').forEach((n) => n.remove());
    if (s) {
      const chg = el('div', 'chg-nav'); chg.id = 'sceneChg'; chg.hidden = true; chg.title = document.documentElement.lang.startsWith('pt') ? 'falas mudadas' : 'changed lines';
      const lk = lockSwitch(s);
      const anchor = $('foldBtn') || $('sceneMenuBtn') || null;
      if (anchor && anchor.parentElement === top) { top.insertBefore(chg, anchor); top.insertBefore(lk, anchor); } else { top?.append(chg, lk); }
    }
    let mb = $('sceneMenuBtn');
    if (!mb) {
      mb = el('button', 'iconbtn smenubtn', '⋯'); mb.id = 'sceneMenuBtn'; mb.type = 'button'; mb.setAttribute('aria-label', W.menu); mb.title = W.menu;
      top?.append(mb);
      mb.onclick = (e) => { e.stopPropagation(); const m = ensureMenu(); m.hidden = !m.hidden; mb.setAttribute('aria-expanded', !m.hidden); };
    }
    mb.hidden = !s; mb.setAttribute('aria-expanded', false);
    if (!s) {
      ['sceneView', 'sceneLang', 'scenePlayAll'].forEach((id) => $(id)?.remove());
      menu.hidden = true;
      if (vers && menu.contains(vers)) { const who = $('whoBtn'); if (who) who.parentElement.insertBefore(vers, who); else top?.append(vers); }
      return;
    }
    $('sceneView')?.remove();
    let langHost = $('sceneLang'), pa = $('scenePlayAll');
    if (!langHost) { langHost = el('div', 'slangwrap'); langHost.id = 'sceneLang'; langHost.hidden = true; top?.append(langHost); }
    if (!pa) { pa = playAllButton(); top?.append(pa); }
    if (s.films?.length && mb.parentElement) {
      const sw = viewSwitch(s);
      mb.parentElement.insertBefore(sw.box, mb);
      if (sw.note) mb.parentElement.insertBefore(sw.note, mb);
    }
    if (mb.parentElement) mb.parentElement.insertBefore(langHost, mb);
    if (mb.parentElement) mb.parentElement.insertBefore(pa, mb);
    observeLang(); renderLang();
    // rebuild the menu
    menu.replaceChildren();
    const item = (label, fn, cls = '') => { const b = el('button', `smenuitem${cls ? ' ' + cls : ''}`, label); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.onclick = (e) => { e.stopPropagation(); menu.hidden = true; const bx = $('sceneMenuBtn'); bx?.setAttribute('aria-expanded', false); fn(); }; return b; };
    if ((s.board_versions || []).length > 1) {
      const here = +((location.hash.match(/[?&]board=(\d+)/) || [])[1] || s.board_version || s.board_versions.at(-1));
      const row = el('div', 'sbvers menuroW'); row.append(el('span', null, W.version));
      s.board_versions.forEach((v, i) => {
        if (i) row.append(el('span', 'vsep', '|'));
        const k = el('button', v === here ? 'on' : '', String(v)); k.type = 'button'; k.setAttribute('aria-pressed', v === here);
        k.onclick = () => { panel(false); location.hash = `#/${vid(s)}${v === s.board_version ? '' : `?board=${v}`}`; };
        row.append(k);
      });
      menu.append(row);
    }
    const wb = $('whoBtn');
    menu.append(item(`${W.who}${wb?.textContent ? `: ${wb.textContent}` : ''}`, () => $('whoBtn')?.click()));
    const notesName = W_.dirNotes || W.notesPicture;
    menu.append(item(`${notesName} (N)`, () => window.SCRIPT?.toggleDir?.()));
    menu.append(item(W.help, () => $('helpBtn')?.click()));
    menu.append(item(W.filmOverview, () => $('homeMark')?.click()));
    const mchg = el('div', 'chg-nav menu-chg'); mchg.id = 'sceneChgMenu'; mchg.hidden = true; menu.append(mchg);
    menu.append(lockSwitch(s, 'menu-lock'));
    try { window.SCRIPT?.renderChangedNav?.(); } catch {}
  }
  let mapPlace = null;
  function placeMap(box) {
    const trig = $('sceneNav')?.querySelector('.snow');
    if (!trig) return;
    const r = trig.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    const width = Math.min(560, vw - 24);
    const left = Math.max(12, Math.min(r.left, Math.max(12, vw - width - 12)));
    const top = r.bottom + 6;
    box.style.left = `${left}px`; box.style.top = `${top}px`; box.style.right = 'auto';
    box.style.maxHeight = `${Math.max(120, vh - top - 12)}px`;
  }
  function panel(on) {
    $('sceneMap')?.remove();
    if (mapPlace) { removeEventListener('resize', mapPlace); removeEventListener('scroll', mapPlace, true); mapPlace = null; }
    $('sceneNav')?.querySelector('.snow').setAttribute('aria-expanded', !!on);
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
    placeMap(box);
    mapPlace = () => { const b = $('sceneMap'); if (b) placeMap(b); };
    addEventListener('resize', mapPlace);
    addEventListener('scroll', mapPlace, true);
    box.querySelector('.here')?.scrollIntoView({ block: 'center' });
  }
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { if ($('sceneMap')) { e.stopPropagation(); panel(false); } const m = $('sceneMenu'); if (m && !m.hidden) { m.hidden = true; $('sceneMenuBtn')?.setAttribute('aria-expanded', 'false'); } } }, true);
  addEventListener('pointerdown', (e) => { if ($('sceneMap') && !e.target.closest('#sceneMap, #sceneNav')) panel(false); const m = $('sceneMenu'); if (m && !m.hidden && !e.target.closest('#sceneMenu, #sceneMenuBtn')) { m.hidden = true; $('sceneMenuBtn')?.setAttribute('aria-expanded', 'false'); } });

  async function load() { try { const m = await window.RT.api('/api/map'); map = m.parts ? m : null; } catch { return; } header(); }
  const news = (but) => flat().reduce((n, s) => n + (s.id === but ? 0 : s.news), 0);
  const nextNews = (sid, dir) => {      // the next scene, that way, with something changed
    const all = flat(), i = all.findIndex((s) => s.id === sid), s = (dir > 0 ? all.slice(i + 1) : all.slice(0, i).reverse()).find((x) => x.news);
    return s && vid(s);
  };
  function markLock(sid, choice) { const s = flat().find((x) => x.id === sid); if (s) { s.lock = choice; header(); } }
  window.SCENE = { load, header, news, nextNews, filmFor, sceneOf, all: flat, vid, markLock };
})();

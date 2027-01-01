/* A sound with its script: the story plays and reads along; what belongs to a line stands in the side panel. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PT = (new URLSearchParams(location.search).get('lang') || navigator.language || 'en').toLowerCase().startsWith('pt');
  const W = PT ? {
    vOld: 'Antiga', vNew: 'Nova', vYou: 'Você', vCut: 'Cortada', vKeep: 'Manter', vNow: 'Texto', older: (n) => `${n} mais antigas`, fewer: 'menos', why: 'por quê', said: 'dito como', see: (v) => `→ ${v}`,
    box: (w) => `Pergunte a ${w}, ou diga o que mudar`, choose: 'escolher', keepOld: 'manter o antigo', good: 'bom', edit: 'toque nas palavras para mudar', askWho: (w) => `perguntar a ${w}`, hear: 'ouvir', again: 'outra tomada', took: (v) => `Escolhida: ${v}`, undo: 'voltar', before: 'antes', undoBtn: 'Desfazer', redoBtn: 'Refazer', stale: 'O texto mudou: mostrando o mais novo; o que você escreveu fica como rascunho.',
    unsaved: 'não salvo: Enter para guardar', retrying: 'não salvo: tentando de novo', fresh: 'resposta nova', noPicture: 'ainda sem imagem', notDrawn: (s, n) => `sem desenho, ${s} s, ${n} falas`, starts: (s) => `${s} começa aqui`, ends: (s) => `${s} termina aqui`, beforeIt: 'antes', nextOne: 'depois', sceneSum: (n, a, b) => `${n} planos, ${a} de ${b} falas têm imagem`, noPictures: (n) => `ainda sem imagens, ${n} falas`, linesWithEnglish: (a, b) => `${a} de ${b} falas faladas têm inglês`, coverageHint: 'A voz do quadro é gerada ao vivo; o filme tem sua própria faixa de áudio.', newsLeft: (here, all) => `${all} falas mudaram desde a sua última visita${here && all > here ? `, ${here} nesta cena` : ''}`, wholeScene: 'Cena inteira', drawnPart: 'Parte desenhada', onVersion: (v) => `na versão ${v}`, held: (s) => `+${s} s parada`, oldNotes: (t, n) => `→ ${t}${n ? ` · ${n} notas` : ''}`, which: 'Qual texto?', pictures: 'Quais imagens?', board: 'O quadro', shot: (n) => `plano ${n}`, picture: 'imagem', pictureGone: 'aquela imagem foi trocada', shots: (a) => `planos ${a.join(' e ')}`, noWords: (s) => `sem palavras, ${s} s`, over: (s) => `palavras ${s} s mais longas que a imagem`, settled: 'resolvida', settledHere: (n) => `${n} ${n === 1 ? 'nota resolvida aqui' : 'notas resolvidas aqui'}`, toDecide: 'a decidir', decided: 'decidida', answered: 'resposta nova',
    follow: 'Seguir', prevPart: '‹ Parte anterior', nextPart: 'Próxima parte ›', earlier: '‹ mudança', later: 'mudança ›', looked: (a, b) => `${a} de ${b}`, rest: (n) => `O resto está bom (${n})`,
    pause: 'pausa', join: 'ouvir a emenda', usual: 'a pausa normal', prev: 'Mudança anterior (P)', next: 'Próxima mudança (N)', play: 'Tocar / pausar (espaço)', speed: 'Velocidade', loading: 'Carregando…', noTalk: 'Nada discutido ainda. Toque numa linha.',
    making: (a, b) => `Gravando a voz: ${a} de ${b}`, down: 'A voz não está respondendo. O texto continua funcionando.', none: 'Aqui não há voz. O texto funciona.',
    dirNotes: 'Notas na imagem', dirStaging: 'Encenação', dirActing: 'Atuação', dirRather: 'Prefiro', dirWhy: 'Por quê', dirStart: 'início', dirHelp: [['Seta sólida + início', 'alguém se move: de onde parte e quantos segundos'], ['Moldura tracejada + setas nos cantos', 'a câmera: do quadro inicial ao final'], ['Seta pequena na borda', 'o fundo: velocidade em % da largura da imagem por segundo'], ['Rótulo no canto', 'tamanho do plano · ângulo · lente · movimento · duração'], ['Encenação · Atuação', 'as duas linhas embaixo da imagem']],
  } : {
    vOld: 'Old', vNew: 'New', vYou: 'You', vCut: 'Cut', vKeep: 'Keep it', vNow: 'Script', older: (n) => `${n} older`, fewer: 'fewer', why: 'why', said: 'said as', see: (v) => `→ ${v}`,
    box: (w) => `Ask ${w}, or say what should change`, choose: 'use', keepOld: 'keep the old', good: 'good', edit: 'tap the words to change them', askWho: (w) => `ask ${w}`, hear: 'hear it', again: 'another take', took: (v) => `Kept: ${v}`, undo: 'undo', before: 'before', undoBtn: 'Undo', redoBtn: 'Redo', stale: 'The script changed: showing the newest words; what you typed stays a draft.',
    unsaved: 'not saved: press Enter', retrying: 'not saved: trying again', fresh: 'new answer', noPicture: 'no picture yet', notDrawn: (s, n) => `not drawn, ${s} s, ${n} line${n === 1 ? '' : 's'}`, starts: (s) => `${s} starts here`, ends: (s) => `${s} ends here`, beforeIt: 'before it', nextOne: 'next', sceneSum: (n, a, b) => `${n} shot${n === 1 ? '' : 's'}, ${a} of ${b} lines have pictures`, noPictures: (n) => `no pictures yet, ${n} lines`, linesWithEnglish: (a, b) => `${a} of ${b} spoken lines have English`, coverageHint: 'Board voices are generated live; the film has its own audio track.', newsLeft: (here, all) => `${all} line${all === 1 ? '' : 's'} changed since you were here${here && all > here ? `, ${here} in this scene` : ''}`, wholeScene: 'Whole scene', drawnPart: 'Drawn part', onVersion: (v) => `on version ${v}`, held: (s) => `+${s} s held`, oldNotes: (t, n) => `→ ${t}${n ? ` · ${n} notes` : ''}`, which: 'Which words?', pictures: 'Which pictures?', board: 'The board', shot: (n) => `shot ${n}`, picture: 'picture', pictureGone: 'that picture was replaced', shots: (a) => `shots ${a.join(' and ')}`, noWords: (s) => `no words, ${s} s`, over: (s) => `words ${s} s longer than the picture`, settled: 'settled', settledHere: (n) => `${n} settled note${n === 1 ? '' : 's'} here`, toDecide: 'to decide', decided: 'decided', answered: 'new answer',
    follow: 'Follow', prevPart: '‹ Previous part', nextPart: 'Next part ›', earlier: '‹ change', later: 'change ›', looked: (a, b) => `${a} of ${b}`, rest: (n) => `All the rest is good (${n})`,
    pause: 'pause', join: 'play over the join', usual: 'the usual pause', prev: 'Previous change (P)', next: 'Next change (N)', play: 'Play / pause (space)', speed: 'Speed', loading: 'Loading…', noTalk: 'Nothing discussed yet. Tap a line.',
    making: (a, b) => `Making the voice: ${a} of ${b}`, down: "The voice isn't answering. The text still works.", none: 'No voice here. The text works.',
    dirNotes: 'Notes on the picture', dirStaging: 'Staging', dirActing: 'Acting', dirRather: "I'd rather", dirWhy: 'Why', dirStart: 'start', dirHelp: [['Solid arrow + start', 'somebody moves: where from, and seconds'], ['Dashed frame + corner arrows', 'the camera: from frame to end frame'], ['Small arrow at the edge', 'the background: speed in % of the picture width a second'], ['Corner label', 'shot size · angle · lens · move · length'], ['Staging · Acting', 'the two lines under the picture']],
  };
  // one list for the drawing tools column (scene, picture and film pages), so a tool is added in one place
  const DRAW_TOOLS = [
    { id: 'pen', key: 'P', svg: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>', en: 'Pencil', pt: 'Caneta' },
    { id: 'arrow', key: 'A', svg: '<path d="M5 19L19 5"/><path d="M10 5h9v9"/>', en: 'Arrow', pt: 'Seta' },
    { id: 'box', key: 'R', svg: '<rect x="4" y="6" width="16" height="12" rx="1"/>', en: 'Box', pt: 'Caixa' },
    { id: 'circle', key: 'E', svg: '<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>', en: 'Oval', pt: 'Oval' },
  ];
  const DRAW_COLORS = [
    { c: '#FF4D3A', en: 'Red', pt: 'Vermelho' },
    { c: '#FFD23F', en: 'Yellow', pt: 'Amarelo' },
    { c: '#3AD1FF', en: 'Blue', pt: 'Azul' },
  ];
  window.RETAKE_TOOLS = {
    tools: DRAW_TOOLS, colors: DRAW_COLORS,
    build(container, { onTool, onColor, onUndo, active, color, pt }) {
      container.replaceChildren();
      const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
      const sync = () => {
        container.querySelectorAll('[data-tool]').forEach((b) => { const on = b.dataset.tool === active(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
        container.querySelectorAll('.sw').forEach((b) => { const on = b.dataset.c === color(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      };
      for (const t of DRAW_TOOLS) {
        const b = mk('button', 'tcol-tb tb', `<svg viewBox="0 0 24 24">${t.svg}</svg>`);
        b.type = 'button'; b.dataset.tool = t.id;
        const name = pt ? t.pt : t.en;
        b.title = `${name} (${t.key})`; b.setAttribute('aria-label', b.title);
        b.onclick = () => { onTool(t.id); sync(); };
        container.append(b);
      }
      container.append(mk('span', 'tcol-sep'));
      for (const c of DRAW_COLORS) {
        const b = mk('button', 'tcol-sw sw');
        b.type = 'button'; b.dataset.c = c.c; b.style.setProperty('--c', c.c);
        b.title = pt ? c.pt : c.en; b.setAttribute('aria-label', b.title);
        b.onclick = () => { onColor(c.c); sync(); };
        container.append(b);
      }
      container.append(mk('span', 'tcol-sep'));
      const un = mk('button', 'tcol-tb tcol-undo', '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/></svg>');
      un.type = 'button'; un.title = pt ? 'Desfazer o último desenho (⌘Z)' : 'Undo last drawing (⌘Z)'; un.setAttribute('aria-label', un.title);
      un.onclick = () => onUndo();
      container.append(un);
      sync();
      container._sync = sync;
    },
  };
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const button = (cls, label, go) => { const k = el('button', cls, label); k.onclick = (e) => { e.stopPropagation(); go(); }; return k; };
  const server = () => window.RT;
  const recorded = new Audio(), side = new Audio(), live = livePlayer();
  recorded.preload = 'auto';
  let audio = recorded;      // the recording, or the live reading that stands in for one
  let agent = '', parts = {}, own = {}, voice = false, unlocked = false, frame = 0;
  let id = null, vid = null, ver = 0, data = null, verdicts = {}, moved = {}, notes = [], wave = null, follow = true, current = -1, cursor = -1, seen = {};
  let cachedShapes = new Map(), boardReady = false;
  let sigs = {}, verdictSigs = {}, hist = {};      // the words each line was read with, and what can be undone on it
  let openId = null, heardLast = null, playing = null; const settledShown = new Set();
  let shownNow = null, shownToken = '', showKind = 'none';
  const imgCache = new Map(), prefetchMap = new Map(), prefetchDone = new Set(), prefetchRunning = new Set();
  let prefetchActive = 0, prefetchTimer = null, lastSchedAt = 0, nextSceneStarted = false;
  let wantStillKey = '', wantStillSeq = 0, fullKey = '', fullPromise = null, loadedBoard = '', loadedFilm = false;
  let dirOn = true, dirWired = false;
  let sceneRows = new Map(), lastSceneShot = '', lastQuietShot = '', listFollowPausedUntil = 0, programmaticScrollAt = 0, lastFollowScrollAt = 0;
  let barMarks = [], barWired = false, barDown = null;
  let filmData = null, filmWave = null, filmRows = [];
  const sceneLayout = () => !!data?.scene;
  const sceneFilmView = () => sceneLayout() && /\/film\b/.test(location.hash || '') && !!data?.scene?.film;
  const prefetchedVoices = new Map(); let resumeAfterNote = false;
  let visit = 0, workId = null, carriedNotes = [], switchingLanguage = false, voiceRequests = new AbortController();
  const rows = [], allOf = new Set(), allTalk = new Set(), edits = new Map();      // words being changed, not yet a version
  const narrow = matchMedia('(max-width: 900px)');
  const hashBoard = () => { const q = (location.hash.split('?')[1] || ''); const v = new URLSearchParams(q).get('board'); return v && /^\d+$/.test(v) ? v : ''; };
  const langKey = () => workId + (data?.translation ? '-en' : '');
  const keepEdits = () => { try { edits.size ? localStorage.setItem(`retake-edits-${langKey()}`, JSON.stringify([...edits])) : localStorage.removeItem(`retake-edits-${langKey()}`); } catch {} };
  const dropEdit = (key) => { edits.delete(key); keepEdits(); };
  const scriptLang = () => data?.translation ? 'en' : undefined;
  async function post(path, body) {
    const at = visit;
    const bv = hashBoard();
    const result = await server().post(path, { ...body, script_lang: scriptLang(), ...(bv ? { board_version: +bv } : {}) });
    if (at !== visit) throw new DOMException('Script changed', 'AbortError');
    return result;
  }

  // the hidden side is the clean page to read: only the words as they are heard
  const clean = () => document.body.classList.contains('folded');
  const changed = (x) => !data?.translation && (x.kind === 'cut' || !!(x.parts && x.parts.length));
  const changes = () => data.lines.filter(asks);
  const spokenLine = (x) => x.kind === 'say' || x.kind === 'cut';
  const lineOf = (i) => data.lines.find((x) => String(x.id) === String(i)) || pics.find((x) => x.id === i);
  let pics = [];      // the shots of a storyboard, each able to be talked about like a line
  const mineNow = (x) => own[x.id]?.own || '';
  const nowText = (x) => mineNow(x) || (x.kind !== 'cut' && (changed(x) || !!x.earlier?.length) && verdicts[x.id]?.verdict === 'old' ? oldWords(x) : x.text) || '';
  const going = (n) => n.status !== 'approved' && n.status !== 'discarded';
  const noteLanguage = (n) => n.lang === 'eng' ? 'en' : 'vi';
  const hereNote = (n) => !data.bilingual || noteLanguage(n) === data.lang;
  const talk = (x) => data ? notes.filter((n) => hereNote(n) && home(n) === x).sort((a, b) => a.id - b.id) : [];
  // ---------------------------------------------------------------- a note belongs to a picture, not only to a shot
  const fileOf = (image) => String(image || '').split('~').pop();
  const isFixed = (n) => n.status === 'fixed' || n.status === 'approved', isOpen = (n) => n.status === 'open' || n.status === 'still_there';
  // what of a line's talk waits on the reviewer: buttons to tap, a wording or a proposal to decide
  const wants = (x) => talk(x).some(going) && (talk(x).some((n) => server().needs(n) && !n.proposal && !(n.replies || []).some((r) => r.wording)) || (!picked_(x) && talk(x).some((n) => server().needs(n) && !spent(n, x))) || proposed_(x) && !verdicts[x.id]?.verdict);
  function aim(n) {      // {cell, k}: the picture a note is about now — where its fix shows, else where it was written
    const look = n.status !== 'open' ? n.look : null;      // fixed, and still so after "good" or "not yet"
    const sp = noteSpot(n);
    if (sp?.cell && !look) return { cell: sp.cell, k: sp.k };
    const name = look?.shot || (look?.picture ? n.of || String(n.shot || '').split('~').pop() : n.of);
    const picture = look?.shot || look?.picture ? look.picture : n.pic;
    if (!name && picture == null && n.shot == null) return sp?.cell ? { cell: sp.cell, k: sp.k } : null;
    const cell = data.shots?.find((s) => !s.gap && (name ? s.name === name : String(s.id) === String(n.shot))) || sp?.cell;
    if (!cell || !(cell.images || []).length) return null;
    const i = /^\d{1,2}$/.test(String(picture)) ? +picture - 1 : cell.images.findIndex((m) => fileOf(m) === picture);
    return { cell, k: Math.max(0, Math.min(cell.images.length - 1, i)) };
  }
  const leading = (x) => { const all = talk(x); return [...all].reverse().find((n) => isFixed(n) && aim(n)) || [...all].reverse().find((n) => going(n) && aim(n)) || (all.some(going) ? null : [...all].reverse().find(aim)); };
  // while another scene's board is on its way: empty the stage and lock the note box at once
  function lockStage() {
    boardReady = false;
    $('scriptView').classList.add('loading-scene');
    $('sBox').classList.add('locked');
    for (const i of ['sTxt', 'sAskBtn', 'sAskAlt']) { const b = $(i); if (b) b.disabled = true; }
    if ($('sTxt')) $('sTxt').value = '';
    $('sAt').textContent = W.loading;
    // keep the old picture (or held clip/film frame) on screen until the new scene's first picture is decoded
    const hadVisual = showKind !== 'none' || !!($('bPic') && $('bPic').getAttribute('src'));
    shownNow = null; shownToken = ''; showKind = 'none'; wantStillKey = ''; wantStillSeq++; fullKey = ''; fullPromise = null;
    resetCamera();
    if ($('bDir')) { $('bDir').replaceChildren(); $('bDir').style.display = 'none'; }
    if ($('bDirText')) { $('bDirText').replaceChildren(); $('bDirText').hidden = true; }
    if ($('bClip')) $('bClip').pause();
    if ($('bFilm')) $('bFilm').pause();
    if ($('bTime')) $('bTime').replaceChildren();
    if ($('bText')) $('bText').replaceChildren();
    if ($('notes')) $('notes').replaceChildren();
    if ($('sVers')) $('sVers').hidden = true;
    if ($('bListRows')) $('bListRows').replaceChildren();
    if ($('bListHead')) $('bListHead').replaceChildren();
    if ($('bQuietPanel')) $('bQuietPanel').hidden = true;
    sceneRows = new Map(); lastSceneShot = ''; lastQuietShot = '';
    if ($('bStage')) { $('bStage').classList.toggle('nopic', !hadVisual); $('bStage').dataset.none = W.loading; }
    stageKey = ''; strokes = []; pin = null; shownNow = null; shownToken = ''; showKind = 'none';
  }
  function unlockStage() {
    $('scriptView').classList.remove('loading-scene');
    $('sBox').classList.remove('locked');
    for (const i of ['sTxt', 'sAskBtn', 'sAskAlt']) { const b = $(i); if (b) b.disabled = false; }
    if ($('bStage')) $('bStage').dataset.none = W.noPicture;
    boardReady = true;
  }
  let pin = null;      // the picture held on screen for the line or shot that was opened, until anything else moves the time
  function show(x, note) {
    const n = note || leading(x), sp = n && noteSpot(n), at = n && aim(n);
    if (!at && n && x.kind !== 'shot' && typeof n.t === 'number') return void (pin = null, seek(n.t));
    if (!at) return seek(x.t0 ?? 0);
    if (at.cell.board && at.cell.board !== board) setBoard(at.cell.board);
    const a = shotsAt(at.cell.board || '').find((a) => a.s === at.cell);
    if (!a) return seek(x.t0 ?? 0);
    let t;
    if (sp?.cell && sp.cell === at.cell && sp.t != null) t = sp.t;
    else { const into = at.cell.at ? at.cell.at[at.k] : (at.k / Math.max(1, at.cell.images.length)) * (a.end - a.t); t = a.t + into; }
    seek(Math.max(0, Math.min(Math.max(0, total() - 0.001), t))); pin = { id: x.id, cell: at.cell, k: at.k, note: n.id }; screen();
  }
  function before(x) {      // beside a fix: the picture as it was, with the reviewer's drawing on it
    const box = $('bStage'); let b = $('bBefore');
    const fixed = x ? talk(x).filter(isFixed) : [], at = pin && fixed.find((n) => n.id === pin.note);
    const n = at ? (at.image ? at : null) : [...fixed].reverse().find((n) => n.image);
    if (!n) return void b?.remove();
    const url = `${server().base}/img/${vid}/${n.id}.jpg`;
    if (!b) { b = el('button'); b.id = 'bBefore'; b.type = 'button'; b.append(el('img'), el('span')); box.append(b); }
    b.lastChild.textContent = server().words().before; b.firstChild.alt = server().words().before;
    if (b.firstChild.dataset.url !== url) { b.firstChild.dataset.url = url; b.firstChild.src = url; }
    b.onclick = () => server().big({ kind: 'picture' }, url);
  }
  async function decide(list, status, x) {      // "good" or "not yet" on fixes that wait
    if (!server().author()) return server().askName(() => decide(list, status, x));
    for (const n of list) {
      const r = await server().post(`/api/notes/${vid}/${n.id}`, { action: 'status', status, author: server().author() });
      notes = notes.map((m) => (m.id === n.id ? { ...r.note, mine: m.mine } : m));
    }
    x ? redraw(x) : cards();
  }
  function verdictRow(d, list, x) {      // silence means it is good
    const row = el('div', 'checks');
    row.append(button('btn small', server().words().notRight, () => decide(list, 'still_there', x)));
    d.querySelector('.nbody').append(row);
  }
  function checkCard(x, note) {      // one fixed note: what was said, the answer, its own picture, two taps
    const replies = (note.replies || []).filter((r) => r.text || r.attach).slice(-1);
    const d = server().noteCard({ ...note, mine: false, image: null, replies, t: x?.t0 ?? note.t, t2: null }, {
      plain: true, picked: !!x && openId === x.id && pin?.note === note.id, label: !x ? W.onVersion(note.version) : x.kind === 'shot' ? shotName([x.shot.id]) : short(nowText(x), 3), onV: '',
      state: null, go: () => (x ? openLine(x, { scroll: true, note }) : null) });
    verdictRow(d, [note], x);
    return d;
  }
  function home(n) {
    const shot = n.shot != null, all = shot ? pics : data.lines, text = (x) => (shot ? x.shot.title || '' : x.kind === 'cut' ? oldWords(x) : x.text || '');
    const byId = all.find((x) => (shot ? String(x.shot.id) === String(n.shot) : String(x.id) === String(n.line_id)));
    const to = moved[n.version]?.[shot ? 'shots' : 'lines'], was = String(shot ? n.shot : n.line_id);      // where the server says it went
    if (to && was in to) return all.find((x) => String(shot ? x.shot.id : x.id) === to[was]) || null;
    if (byId && (n.version === ver || same(text(byId)) === same(n.line || ''))) return byId;
    if (n.version === ver && !shot && byId === undefined && !n.line) return null;
    return (n.line && all.find((x) => same(text(x)).slice(0, 480) === same(n.line).slice(0, 480))) || null;
  }
  // a question the agent opened is one message: its words, with the buttons under them
  const opened = (n) => n.kind === 'agent' && !!n.replies?.[0]?.choices && !n.replies[0].text;
  const said = (x) => talk(x).flatMap((n) => opened(n) ? n.replies.map((r, ri) => ({ ...r, ...(ri ? {} : { text: n.text }), ri, nid: n.id, note: n })).filter((r) => r.text || r.wording || r.attach || r.choices || r.see || r.say_as) : [{ author: n.author, text: n.text, note: n, at: n.created, kind: n.kind, wording: n.wording }, ...(n.replies || []).map((r, ri) => ({ ...r, ri, nid: n.id, note: n })).filter((r) => r.text || r.wording || r.attach || r.choices || r.see || r.say_as)]);
  const answers = (x) => said(x).filter((m) => m.kind === 'agent').length;
  const unread = (x) => answers(x) > (seen[x.id] || 0) && talk(x).some((n) => n.proposal || server().asked(n));      // an answer to a question or offer of theirs, or a new proposal
  // chosen means settled, unless the reviewer's last word there is still waiting for an answer
  const picked_ = (x) => !!(verdicts[x.id]?.verdict || own[x.id]?.own || own[x.id]?.say_as || own[x.id]?.pause_before != null || own[x.id]?.secs != null);
  const waiting = (x) => { const m = said(x).at(-1); return !!m && m.kind !== 'agent' && !isWording(x, m.text || ''); };
  const open = (x) => talk(x).some(going) && (proposed_(x) || !picked_(x) || waiting(x));
  // an offer the script has taken in since, or whose line has other words by now, asks nothing any more
  const spent = (n, x) => {
    if (!n.proposal) return false;
    if (n.wording) return same(n.wording) === same(x.text) || (!!n.line && same(n.line) !== same(x.text));
    const h = holds(x); return h !== x && +h.secs === n.pause_before;
  };
  const proposed_ = (x) => talk(x).some((n) => n.proposal && !spent(n, x) && going(n) && !(own[x.id]?.at > n.created));
  // a proposal asks for a decision, on a changed line or not; talking about a line doesn't make one
  const proposals = (x) => talk(x).filter((n) => n.proposal);
  const proposed = (x) => proposals(x).some(going);
  const asks = (x) => changed(x) || proposals(x).length > 0;
  const looked = (x) => !proposed(x) && (!!verdicts[x.id]?.verdict || !!mineNow(x) || proposals(x).length > 0);
  const pauseAsked = (x) => proposals(x).filter((n) => n.pause_before != null).at(-1)?.pause_before;
  const state = (x) => (unread(x) ? 'answered' : looked(x) || (talk(x).length && !open(x)) ? 'decided' : asks(x) || talk(x).length ? 'toDecide' : '');
  function read(x) {
    if (!data || seen[x.id] === answers(x)) return;
    seen[x.id] = answers(x);
    try { localStorage.setItem(`retake-seen-${langKey()}`, JSON.stringify(seen)); } catch {}
  }

  // ---------------------------------------------------------------- versions of a line
  const same = (t) => String(t || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const joined = (x, without) => (x.parts || []).filter(([k]) => k !== without).map(([, t]) => t).join(' ');
  const oldWords = (x) => (x.kind === 'cut' ? x.text || joined(x, '+') : x.parts?.length ? joined(x, '+')
    : x.earlier?.length ? (x.earlier[x.earlier.length - 1].was || x.text || '') : x.text || '');
  const lineSig = (x) => sigs[x.id] ?? x.sig;
  const verdictSig = (x) => verdictSigs[x.id] ?? lineSig(x);
  const histOf = (id) => hist[id] || { undo: false, redo: false };
  const takeHist = (r) => { if (r?.history) for (const [id, h] of Object.entries(r.history)) hist[id] = h; };
  const newStep = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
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
    if (data.translation && (x.kind === 'cut' || x.translation === 'missing')) return [];
    const out = [], put = (words, name, key) => { if (same(words) && !out.some((v) => same(v.words) === same(words))) out.push({ words, name, key }); };
    if (x.kind === 'cut') return [{ words: oldWords(x), name: W.vCut, key: 'cut' }, { words: oldWords(x), name: W.vKeep, key: 'old' }];
    if (changed(x)) { put(oldWords(x), W.vOld, 'old'); put(x.text, W.vNew, 'new'); }
    else { put(x.text, W.vNow, 'script'); if (x.earlier?.length && oldWords(x) !== x.text) put(oldWords(x), W.before, 'old'); }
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
    return (verdict === 'good' && v.key === 'new') || (verdict === 'old' && v.key === 'old') || (!verdict && v.key === 'script');
  }
  // what a line says now: the reviewer's own words, else the old or the new ones as chosen
  const takeOf = (x) => own[x.id]?.take ?? (+x.take || 0);      // theirs, else the one the script has for these words
  const hasOld = (x) => changed(x) || (!!x.earlier?.length && x.kind !== 'cut');
  const nowSaid = (x) => ({ line: x.id, how: own[x.id]?.say_as, ...(mineNow(x) ? { which: 'text', text: mineNow(x) } : { which: hasOld(x) && x.kind !== 'cut' && verdicts[x.id]?.verdict === 'old' ? 'old' : 'new' }), take: own[x.id]?.take ?? (hasOld(x) && verdicts[x.id]?.verdict === 'old' ? 0 : takeOf(x)) });
  const request = (x, v) => (v.key === 'old' || v.key === 'cut' ? { line: x.id, which: 'old' }
    : same(v.words) === same(x.text) && (v.key === 'new' || v.key === 'script') ? { line: x.id, which: 'new', take: mineNow(x) ? +x.take || 0 : takeOf(x) }
      : { line: x.id, which: 'text', text: v.words, take: same(v.words) === same(nowText(x)) ? own[x.id]?.take || 0 : 0 });

  // ---------------------------------------------------------------- deciding
  async function conflict(e) {
    if (e?.status !== 409) return false;
    await window.SCRIPT.refresh(true).catch(() => {});
    server().toast(W.stale, { warn: true, ms: 6000 });
    return true;
  }
  async function choose(x, v, after = true) {
    if (!server().author()) return server().askName(() => choose(x, v, after));
    again.delete(x.id);
    const who = server().author(), step = newStep(), write = (path, body) => post(`${path}/${vid}`, { version: ver, line: x.id, author: who, step, ...body }), was = JSON.stringify(nowSaid(x));
    let words = v.key === 'own' ? v.words : '', verdict = !changed(x) || v.key === 'own' ? null : v.key === 'old' ? 'old' : 'good';
    if (!changed(x) && v.key === 'old' && x.earlier?.length) { words = v.words; verdict = null; }      // the old words themselves, not "whatever the script says"
    try {
      if (x.kind !== 'cut' && (same(words) !== same(mineNow(x)) || (v.key === 'script' && !changed(x)))) {
        const r = await write('/api/wording', { own: words, sig: lineSig(x) });
        takeHist(r); own = r.wording;
      }
      if (changed(x)) {
        const r = await write('/api/verdict', { verdict, sig: verdictSig(x) });
        takeHist(r); verdicts = r.verdicts;
      }
    } catch (e) { if (await conflict(e)) return false; return false; }
    // deciding settles the talk, unless a question of the reviewer's is still waiting
    if (talk(x).length && said(x).at(-1).kind === 'agent') await settle(x);
    if (JSON.stringify(nowSaid(x)) !== was) { live.stale(x); pump(); }
    if (!after) { redraw(x); return true; }
    shut(); server().toast(W.took(v.name), { action: [W.undo, () => openLine(x, { scroll: true })], ms: 6000 });
    const next = data.lines.slice(data.lines.indexOf(x) + 1).find((y) => asks(y) && !looked(y));
    if (next) openLine(next, { scroll: true, hear: true });
    return true;
  }
  async function settle(x) {
    for (const n of talk(x).filter(going)) {
      const r = await post(`/api/notes/${vid}/${n.id}`, { action: 'status', status: 'approved', author: server().author() });
      notes = notes.map((m) => (m.id === n.id ? { ...r.note, mine: m.mine } : m));
    }
  }
  function moment(x) {      // where in the shot the playhead stands, the held stretch after the last one included
    const all = shotsAt(x.shot.board || ''), a = all.find((b) => b.s === x.shot), t = audio.currentTime;
    return a && t >= a.t && (t < a.end || a === all.at(-1)) ? Math.round(t * 1000) / 1000 : x.t0 ?? 0;
  }
  async function send(x, text) {
    if (!data || !boardReady || $('sBox').classList.contains('locked')) return false;
    if (!x || (x.kind === 'shot' ? !data.shots?.includes(x.shot) : !data.lines.includes(x))) return false;
    if (!server().author()) { server().askName(() => send(x, text)); return false; }
    const who = { author: server().author(), browser: server().browser }, last = talk(x).filter(going).at(-1);
    const lang = data.bilingual ? (data.translation ? 'eng' : 'vie') : undefined;
    const at = visit, item = vid;
    try {
      if (last) {
        const r = await post(`/api/notes/${item}/${last.id}`, { action: 'reply', text, ...who });
        if (at !== visit || !data) return false;
        notes = notes.map((n) => (n.id === last.id ? { ...r.note, mine: n.mine } : n));
      } else {
        const body = { version: ver, lang, t: x.kind === 'shot' ? moment(x) : x.t0 ?? 0, text, ...onScreen(), ...(x.kind === 'shot' ? { shot: x.shot.id, ...(await drawn(x)) } : { line_id: x.id }), ...who };
        if (at !== visit) return false;
        const { note } = await post(`/api/notes/${item}`, body);
        if (at !== visit || !data || !note) return false;
        notes.push(note);
      }
    } catch { return false; }
    allTalk.delete(x.id); read(x); redraw(x);
    if (resumeAfterNote || server().playAllActive?.()) { resumeAfterNote = false; play(); }
    return true;
  }
  async function saveTake(x, dir) {
    if (!server().author()) return server().askName(() => saveTake(x, dir));
    unlock(); audio.pause();
    try {
      const r = await post(`/api/wording/${vid}`, { version: ver, line: x.id, author: server().author(), take: Math.max(0, takeOf(x) + dir), sig: lineSig(x), step: newStep() });
      takeHist(r); own = r.wording;
    } catch (e) { if (await conflict(e)) return; return; }
    live.stale(x); pump(); redraw(x); playSide([nowSaid(x)], 'again');
  }
  async function rest() {
    if (!server().author()) return server().askName(rest);
    verdicts = (await server().post(`/api/verdict/${vid}`, { version: ver, all: true, author: server().author(), skip: changes().filter(open).map((x) => String(x.id)) })).verdicts;
    render();
  }

  // ---------------------------------------------------------------- pauses
  let pauseAt = null, stopAt = null, openGone = null;
  // a silence before a line and a pause line right before it are one spot, kept on the pause line
  const holds = (x) => {
    if (x.kind === 'pause') return x;
    const row = data.lines.filter((y) => y.kind !== 'cut' && y.track === x.track), p = row[row.indexOf(x) - 1];
    return p && p.kind === 'pause' && p.scene === x.scene ? p : x;
  };
  const pauseSet = (x) => { const h = holds(x); return own[h.id]?.[h.kind === 'pause' ? 'secs' : 'pause_before']; };
  const pauseNow = (line) => { const x = holds(line); if (boarded() && x.kind !== 'pause') return Math.max(0, Math.round((timing(x.track || '').find((r) => r.x === x)?.silence ?? 0.35) * 10) / 10); if (pauseSet(x) != null) return pauseSet(x); if (x.kind === 'pause') return +x.secs || 1.5; const k = live.segs.findIndex((s) => s.line === x); return live.segs[k - 1]?.usual ?? 0.35; };
  function retime(set = own) {      // the times of everything after the change move with it
    if (boarded()) { plan(); return renderBoard(); }
    live.retime(set);
    data.lines.forEach((x, k) => { if (x.kind === 'cut') x.t0 = data.lines.slice(k + 1).find((y) => y.kind !== 'cut')?.t0 ?? x.t0; });
    place_again(); draw();
  }
  async function setPause(x, secs) {
    if (!server().author()) return server().askName(() => setPause(x, secs));
    const h = holds(x);
    try {
      const r = await post(`/api/wording/${vid}`, { version: ver, line: h.id, author: server().author(), pause: secs === '' ? '' : Math.max(0, Math.round(secs * 100) / 100), sig: lineSig(h), step: newStep() });
      takeHist(r); own = r.wording;
    } catch (e) { if (await conflict(e)) return; return; }
    retime(); redraw(x);
  }
  let trying = false;
  function tryPause(x, secs) { if (audio !== live) return; trying = true; const h = holds(x); retime({ ...own, [h.id]: { ...own[h.id], [h.kind === 'pause' ? 'secs' : 'pause_before']: secs } }); joinPlay(x); }
  function tried() { if (!trying) return; trying = false; retime(); }
  async function usePause(x, secs) {
    if (!server().author()) return server().askName(() => usePause(x, secs));
    tried(); await setPause(x, secs);
    if (said(x).at(-1)?.kind === 'agent') await settle(x);
    redraw(x);
  }
  function showPause(x) { const before = pauseAt != null && lineOf(pauseAt); pauseAt = before === x ? null : x.id; if (before && before !== x) redraw(before); redraw(x); }
  function joinPlay(x) {      // from the line before, over the pause, into this one
    const list = boarded() ? linesOf(x.track || '') : data.lines, before = list.slice(0, list.indexOf(x)).reverse().find((y) => y.kind === 'say');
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
  const voiceKey = (videoId, version, req) => `${videoId}/${version}/${req.line}/${req.which}/${req.text || ''}/${req.take || 0}`;
  async function make(req, videoId = vid, version = ver, langs = scriptLang(), prefetch = false) {
    const key = voiceKey(videoId, version, req);
    if (prefetchedVoices.has(key)) { const got = prefetchedVoices.get(key); prefetchedVoices.delete(key); return got; }
    const r = await fetch(`${server().base}/api/voice/${videoId}`, { method: 'POST', signal: prefetch ? undefined : voiceRequests.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version, script_lang: langs, ...req }) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
    const buf = await r.arrayBuffer(), pcm = new Int16Array(buf, 44), rate = new DataView(buf).getUint32(24, true), step = rate / 20, peaks = [];
    for (let i = 0; i < pcm.length; i += step) { let p = 0; for (let j = i; j < Math.min(pcm.length, i + step); j += 4) p = Math.max(p, Math.abs(pcm[j])); peaks.push(p / 32768); }
    return { url: URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })), dur: pcm.length / rate, peaks };
  }
  async function prefetchVoice(videoId, version, req, langs) {
    const key = voiceKey(videoId, version, req);
    if (prefetchedVoices.has(key)) return;
    try { const got = await make(req, videoId, version, langs, true); prefetchedVoices.set(key, got); } catch {}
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
    own = (await post(`/api/wording/${vid}`, { version: ver, line: x.id, author: server().author(), keep: words })).wording;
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
        if (i === segs.length - 1) { p.pause(); emit('ended'); return; }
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
        i = k; off = Math.max(0, t - (seg()?.t0 || 0));
        start(); emit('seeked');
      },
      play() { if (going || !segs.length) return Promise.resolve(); if (i === segs.length - 1 && off >= seg().dur + Math.max(0, seg().gap || 0) - 0.05) { i = 0; off = 0; } going = true; last = performance.now(); start(); timer = setInterval(step, 50); emit('play'); return Promise.resolve(); },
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
      plan(list) {      // the clock is the board's: each line's length and the silence after it
        segs.forEach((s, k) => { s.dur = list[k].dur; s.gap = list[k].gap; });
        layout(); off = Math.min(off, (seg()?.dur || 0) + (seg()?.gap || 0)); emit('durationchange');
      },
      load(lines) {
        p.pause(); i = 0; off = 0;
        segs = lines.filter((x) => x.kind !== 'cut').map((line, k, all) => {
          const say = (line.kind === 'say' && line.translation !== 'missing') || !!line.audio, next = all[k + 1];      // something to fetch and hear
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
    if (audio !== live || pumping === visit || switchingLanguage || (data.bilingual && live.paused) || !(voice || live.segs.some((s) => s.line.audio))) return;
    const key = (pumping = visit);
    while (visit === key && !switchingLanguage && (!data.bilingual || !live.paused)) {
      const window_ = data.bilingual ? live.segs.slice(live.index).filter((s) => s.say).slice(0, 2) : live.segs;
      const say = window_.filter((s) => s.say && (voice || s.line.audio)), made = say.filter((s) => s.url).length;
      const next = live.segs.slice(live.index).find((s) => say.includes(s) && !s.url) || say.find((s) => !s.url);
      $('sMade').textContent = next ? W.making(made, say.length) : '';
      if (!next) break;
      const x = next.line, asked = JSON.stringify(nowSaid(x));
      try {
        const got = await make(nowSaid(x));
        if (visit !== key || switchingLanguage) break;
        if (asked === JSON.stringify(nowSaid(x))) live.put(next, got);
        if (!$('sVoice').hidden) trouble('');
        place_again(); draw();
      } catch {
        if (visit !== key || switchingLanguage) break;
        trouble(W.down);
        await new Promise((r) => setTimeout(r, 8000));
      }
    }
    if (pumping === key) pumping = null;
  }
  const place_again = () => (data.scenes || []).forEach((s) => { const first = data.lines.find((x) => x.scene === s.id && x.t0 != null); if (first) s.t = first.t0; });
  const languageNotice = (x) => x.translation === 'older' ? 'English is older' : x.translation === 'missing' ? 'no English yet' : '';
  function languageMark(p, x) {
    const notice = languageNotice(x);
    if (!notice) return;
    if (x.translation === 'missing') {
      const text = el('span', null, p.textContent); text.lang = 'vi'; p.replaceChildren(text);
    }
    p.append(' ', el('small', 'langmark', notice));
  }

  // ---------------------------------------------------------------- the script: only words, and one sign each
  function words(x) {
    const p = el('p', 'words'), v = verdicts[x.id]?.verdict;
    if (mineNow(x)) p.textContent = mineNow(x);
    else if (!x.parts?.length || (v && !clean())) p.textContent = v === 'old' ? oldWords(x) : x.text || '';
    else (clean() ? x.parts.filter(([k]) => k !== '-') : x.parts).forEach(([kind, text], i) => {      // marks until it is decided
      if (i) p.append(' ');
      p.append(clean() || kind === '=' ? document.createTextNode(text) : el(kind === '+' ? 'ins' : 'del', null, text));
    });
    languageMark(p, x);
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
    else if (!clean()) { const p = el('del', 'gone', oldWords(x)); languageMark(p, x); d.append(p); }
    if (audio === live && !clean() && !x.gap && x.kind !== 'cut' && x.kind !== 'sound' && i > 0) {      // the silence before a line, or a pause's length
      const set = pauseSet(x);
      if (x.kind === 'say') d.append(button(`gapat${set != null ? ' set' : ''}`, set != null ? `${W.pause} ${set} s` : W.pause, () => showPause(x)));
      if (pauseAt === x.id) d.append(pausePicker(x));
    }
    d.onclick = () => {
      if (getSelection()?.toString()) return;
      if (x.kind === 'pause' && !x.gap && audio === live && !clean()) return showPause(x);
      cursor = i;
      if (spokenLine(x) && !clean()) openLine(x, { hear: true }); else { follow = true; $('sFollow').hidden = true; hush(); seek(x.t0 ?? 0); play(); }
    };
    return d;
  }

  // ---------------------------------------------------------------- the side: the box, the versions, the talks
  function openLine(x, { scroll = false, hear = false, note = null, keep = false } = {}) {
    if (sceneFilmView()) {
      let ft = 0;
      const cell = x.kind === 'shot' ? x.shot : null;
      const a = shotsAt(board).find((q) => (cell ? q.s === cell : (q.s.lines || []).map(String).includes(String(x.id)) || (x.shot && q.s === x.shot))) || shotsAt(board)[0];
      const fr = a && filmRows.find((r) => r.cellId === String(a.s.id));
      if (fr) ft = fr.start;
      if (x.kind !== 'shot' && data.lines.includes(x)) {
        const txt = same(nowText(x) || '');
        const k = (filmData?.texts || []).findIndex((t) => { const s2 = same(String(t)); return s2 === txt || (txt && s2.includes(txt.slice(0, 24))); });
        if (k >= 0 && filmData?.lines?.[k]) ft = +filmData.lines[k][0];
      }
      filmSeek(ft, true); keep = true;
    }
    const before = openId; if (before !== x.id) carriedNotes = [];
    openId = x.id; heardLast = null; allTalk.delete(x.id); read(x);
    audio.pause(); hush(); if (keep) pin = null; else show(x, note); unfollow();
    if (before != null && before !== x.id && lineOf(before)) redraw(lineOf(before));
    redraw(x); loadBox(x);
    const r = rows.find((r) => r.line === x), box = $('sScroll');
    if (r) { const top = r.el.offsetTop - box.scrollTop; if (narrow.matches) requestAnimationFrame(() => (box.scrollTop = r.el.offsetTop - box.clientHeight / 4)); else if (scroll || top < 0 || top > box.clientHeight * 0.75) place(r.el, true); }
    if (hear && voice && x.kind !== 'shot' && x.translation !== 'missing') {
      const vs = versions(x), offer = proposed(x) && proposals(x).at(-1), v = (offer?.wording && vs.find((v) => same(v.words) === same(offer.wording))) || vs.find((v) => chosen(x, v)) || vs.find((v) => v.key === 'new') || vs[0];
      if (offer && !offer.wording && offer.pause_before != null) tryPause(x, offer.pause_before); else if (v) hearVersion(x, v);
    }
  }
  function shut() { if (openId == null) return; const x = lineOf(openId); openId = null; carriedNotes = []; heardLast = null; hush(); if (x) redraw(x); loadBox(boxLine()); }
  // no line open: the box is about the line being spoken
  const boxLine = () => (openId != null && data ? lineOf(openId) : data?.shots?.length ? pics.find((p) => p.shot === ((shownNow && shownNow.s) || (sceneFilmView() ? null : shotNow(audio.currentTime).s))) : data && [...data.lines.slice(0, current + 1)].reverse().find(spokenLine) || data?.lines.find(spokenLine));
  const draftKey = (x) => `retake-draft-${langKey()}-${x.id}`;
  const short = (t, n = 4) => { const w = same(t).split(' '); return w.length > n ? `${w.slice(0, n).join(' ')}…` : w.join(' '); };
  let boxFor = null;
  const clockTenth = (t) => { t = Math.max(0, t || 0); const m = Math.floor(t / 60); return `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}`; };
  function shotMoment(cell, t) {
    const a = shotsAt(cell.board || '').find((a) => a.s === cell); if (!a) return null;
    const dur = Math.max(0.01, a.end - a.t), into = Math.max(0, Math.min(Math.max(0, dur - 0.001), t - a.t));
    const files = cell.images || [];
    const k = !files.length ? 0 : cell.at && cell.at.length === files.length ? Math.max(0, cell.at.findLastIndex((v) => v <= into + 0.001))
      : Math.max(0, Math.min(files.length - 1, Math.floor((into / dur) * files.length)));
    return { cell, k, t: a.t + into, a };
  }
  const momentText = (m) => `${shotName([m.cell.id])}, ${W.picture} ${m.k + 1}, ${clockTenth(m.t)}`;
  function label(x) {
    if (!x) { $('sAt').textContent = ''; return; }
    if (boarded() && x.kind === 'shot') {
      const cell = x.shot, a = shotsAt(cell.board || '').find((a) => a.s === cell), t = audio.currentTime;
      const m = a ? shotMoment(cell, t >= a.t - 0.01 && t <= a.end + 0.01 ? t : a.t) : null;
      const pinned = pin?.note != null && pin.cell === cell ? pin.k : null;
      const noteGone = pin?.note != null && noteSpot(notes.find((n) => n.id === pin.note))?.gone;
      $('sAt').textContent = m ? (noteGone ? `${shotName([cell.id])} · ${W.pictureGone}` : momentText(pinned != null ? { ...m, k: pinned } : m)) : shotName([cell.id]);
      return;
    }
    $('sAt').textContent = x.kind === 'pause' ? `${W.pause} ${own[x.id]?.secs ?? x.secs ?? 1.5} s` : short(x.kind === 'cut' ? oldWords(x) : nowText(x));
  }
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
  function migrateDrafts() {
    if (!data.bilingual || data.translation || workId === vid) return;
    try {
      const old = `retake-edits-${vid}`;
      for (const [k, text] of JSON.parse(localStorage.getItem(old) || '[]')) if (!edits.has(k)) edits.set(k, text);
      keepEdits(); localStorage.removeItem(old);
      for (const x of [...data.lines, ...pics]) {
        const from = `retake-draft-${vid}-${x.id}`, value = localStorage.getItem(from);
        if (value == null) continue;
        if (localStorage.getItem(draftKey(x)) == null) localStorage.setItem(draftKey(x), value);
        localStorage.removeItem(from);
      }
    } catch {}
  }
  const emptyBox = () => { $('sTxt').value = ''; typed(); };

  // What is typed into a version IS the line from the moment the box is left: by a click elsewhere, ▶, ✓ or Enter.
  // Until then it is a draft, and a draft never wears the tick.
  let pending = null;      // the box being typed in: saves it
  const again = new Map();      // line id -> a save that failed, tried until it works or newer words replace it
  setInterval(() => { for (const retry of again.values()) retry(); }, 5000);
  async function saveTyped(x, words) {
    if (!server().author()) return new Promise((done) => server().askName(() => saveTyped(x, words).then(done)));
    const had = versions(x).find((v) => same(v.words) === words);
    if (had && (had.key === 'new' || had.key === 'script') && changed(x)) return await choose(x, had, false);
    let r;
    try {
      r = await post(`/api/wording/${vid}`, { version: ver, line: x.id, author: server().author(), own: words, sig: lineSig(x), step: newStep() });
    } catch (e) { await conflict(e); throw e; }
    takeHist(r); own = r.wording;
    live.stale(x); pump(); redraw(x);
    return true;
  }
  function soundIcon() {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.classList.add('snd');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M4 9v6h4l5 4V5L8 9H4zm11.5 -.5a5 5 0 010 7M18 6a8.5 8.5 0 010 12');
    svg.append(path); return svg;
  }
  async function undoRedo(back) {
    if (!data || switchingLanguage || $('scriptView').hidden) return;
    const x = openId != null ? lineOf(openId) : null;
    if (!x || x.kind === 'shot' || (data.translation && x.translation === 'missing') || (boarded() && x.kind === 'pause')) return;
    const h = histOf(x.id);
    if (back ? !h.undo : !h.redo) return;
    if (!server().author()) return server().askName(() => undoRedo(back));
    audio.pause(); hush();
    try {
      const r = await post(`/api/${back ? 'undo' : 'redo'}/${vid}`, { version: ver, line: x.id, author: server().author(), script_lang: scriptLang() });
      takeHist(r); own = r.wording || {}; if (r.verdicts) verdicts = r.verdicts;
      live.stale(x); pump(); redraw(x);
    } catch (e) { if (!(await conflict(e))) server().toast(String(e.message || ''), { warn: true }); }
  }
  function versionsCard(force) {
    const card = $('sVers'), at = openId != null && !clean() ? lineOf(openId) : null, x = at?.kind === 'shot' || (boarded() && at?.kind === 'pause') ? null : at;
    if (!force && x && card.dataset.line === String(x.id) && card.contains(document.activeElement) && document.activeElement.isContentEditable) return;      // not under the cursor
    card.dataset.line = x ? x.id : '';
    card.hidden = !x || (data.translation && (x.translation === 'missing' || x.kind === 'cut')); card.replaceChildren(); if (card.hidden) return;
    const atPage = visit;
    if (x.kind !== 'shot' && !(boarded() && x.kind === 'pause')) {
      const bar = el('div', 'vhistory'), h = histOf(x.id);
      for (const [back, label, on] of [[true, W.undoBtn, h.undo], [false, W.redoBtn, h.redo]]) {
        const k = button('hbtn', label, () => undoRedo(back));
        k.disabled = !on; k.title = `${label} (${back ? '⌘Z' : '⇧⌘Z'})`; k.setAttribute('aria-label', label);
        bar.append(k);
      }
      card.append(bar);
    }
    const vs = versions(x), pick = vs.find((v) => chosen(x, v));
    // the chosen one, New and the newest proposal; the rest wait behind "older"
    const main = [pick, vs.find((v) => v.key === 'new'), [...vs].reverse().find((v) => v.key === 'own')];
    const some = allOf.has(x.id) || vs.length <= 3 ? vs : vs.filter((v) => main.includes(v));
    for (const n of proposals(x)) { const w = el('p', 'why'); w.append(el('b', null, n.author), ` ${n.text}`); card.append(w); }
    if (x.why) { const w = el('p', 'why'); w.append(el('b', null, W.why), ` ${x.why}`); card.append(w); }
    if (vs.length > 3) card.append(button('fold', allOf.has(x.id) ? W.fewer : W.older(vs.length - some.length), () => { allOf.has(x.id) ? allOf.delete(x.id) : allOf.add(x.id); versionsCard(true); }));
    some.forEach((v, n) => {
      const on = v === pick && (!!mineNow(x) || !!verdicts[x.id]?.verdict || looked(x) || !asks(x)), one = el('div', `ver${on ? ' on' : ''}${on && (own[x.id]?.queued || verdicts[x.id]?.queued) ? ' queued' : ''}${v.key === 'cut' ? ' iscut' : ''}`);
      // a draft belongs to the words it was typed into (a version's name and number move as versions come and go)
      const key = `${x.id}|${v.words}`, value = () => same(edits.get(key) ?? v.words), altered = () => !!value() && value() !== same(v.words);
      let dirty = false;
      const commit = async () => {      // only what was typed just now: nothing older saves itself
        if (!dirty || !altered() || atPage !== visit) return false;
        const words = value(); dirty = false; pending = null;
        let busy = false;
        const save = async () => {
          if (busy || atPage !== visit || again.get(x.id) !== save) return false;
          busy = true;
          try {
            if (!(await saveTyped(x, words))) { busy = false; if (atPage === visit) versionsCard(true); return false; }
          } catch { busy = false; if (atPage === visit) versionsCard(true); return false; }      // not saved: the draft stays, unticked
          again.delete(x.id); dropEdit(key); versionsCard(true); return true;
        };
        again.set(x.id, save);
        return save();
      };
      const h = button(`pl${playing === v.name ? ' playing' : ''}`, playing === v.name ? '❚❚' : '▶', async () => {
        if (!altered()) { await pending?.(); return hearVersion(x, v); }
        unlock(); const words = value(); dirty = false; pending = null; document.activeElement?.blur();
        let ok = false;
        try { ok = await saveTyped(x, words); } catch { ok = false; }
        if (!ok) { versionsCard(true); return; }
        dropEdit(key); versionsCard(true);
        const made = versions(x).find((m) => same(m.words) === words); if (made) hearVersion(x, made);
      });
      h.dataset.say = v.name; h.dataset.idle = '▶'; h.title = `${W.hear} (${n + 1})`; h.setAttribute('aria-label', `${W.hear}: ${v.name}`);
      h.disabled = data.translation && !voice;
      const use = async () => {
        if (!altered()) { await pending?.(); document.activeElement?.blur(); return choose(x, v); }      // what was being typed is kept first
        const words = value(), backup = edits.get(key); dirty = false; pending = null; document.activeElement?.blur();
        dropEdit(key);
        const ok = await choose(x, versions(x).find((m) => same(m.words) === words) || { words, key: 'own', name: W.vYou });
        if (!ok && backup != null) {      // refused: what was typed stays a draft on the line that is there now
          const now = lineOf(x.id) || x, w = key.slice(String(x.id).length + 1);
          const where = versions(now).some((m) => same(m.words) === same(w)) ? key : `${x.id}|${now.text || ''}`;
          edits.set(where, backup); keepEdits(); versionsCard(true);
        }
      };
      const t = el('div', 'txt'), said_ = el('div', 'say', edits.get(key) ?? v.words);
      t.append(el('small', null, v.name), said_);
      if (x.kind === 'say') {      // the words are changed where they stand
        said_.contentEditable = 'plaintext-only'; said_.spellcheck = false; said_.title = W.edit; said_.setAttribute('role', 'textbox'); said_.setAttribute('aria-label', `${v.name}: ${W.edit}`);
        said_.oninput = () => { edits.set(key, said_.textContent); keepEdits(); dirty = true; pending = commit; again.delete(x.id); one.classList.remove('on'); };
        said_.onblur = () => { commit(); };
        said_.onkeydown = (e) => {
          if (e.key === 'Enter') { e.preventDefault(); use(); }
          if (e.key === 'Escape') { e.preventDefault(); dropEdit(key); said_.textContent = v.words; said_.blur(); }
        };
      }
      const word = !data.scene?.news.includes(String(x.id)) ? W.choose : v.key === 'old' ? W.keepOld : v.key === 'new' || v.key === 'cut' ? W.good : W.choose;
      const tail = el('span', 'mark2'), mark = button(on ? 'is' : 'isnt', on ? (word === W.choose ? '✓' : `✓ ${word}`) : word, use);
      mark.title = word; mark.setAttribute('aria-label', `${word}: ${v.name}`); mark.setAttribute('aria-pressed', on);
      tail.append(mark);
      h.onmousedown = mark.onmousedown = (e) => e.preventDefault();      // the box is not left before the button has read it
      if (altered()) { one.classList.remove('on'); one.classList.add('draft'); t.firstChild.append(` · ${again.has(x.id) ? W.retrying : W.unsaved}`); }
      one.append(h, t, tail); card.append(one);
      if (v === pick && voice && audio === live && x.kind === 'say') {
        const a = button('again', '', () => saveTake(x, 1)); a.append(soundIcon(), el('span', null, W.again));
        a.title = W.again; a.setAttribute('aria-label', W.again); card.append(a);
      }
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
    try {
      const r = await post(`/api/wording/${vid}`, { version: ver, line: x.id, author: server().author(), say_as: how, sig: lineSig(x), step: newStep() });
      takeHist(r); own = r.wording;
    } catch (e) { if (await conflict(e)) return; return; }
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
  function focusNote() {
    const t = $('sTxt'), b = $('sBox');
    if (!t || !b || b.hidden || b.classList.contains('locked') || t.disabled) return;
    try { t.focus({ preventScroll: true }); } catch { t.focus(); }
    try { b.scrollIntoView({ block: 'nearest' }); } catch {}
  }
  function toNote() {
    const n = pendingNote != null && notes.find((n) => n.id === pendingNote || n.num === pendingNote), x = n && home(n);
    if (!x) return;
    pendingNote = null; openLine(x, { scroll: true, note: n });
    if (!hereNote(n)) { carriedNotes = [n]; cards(); }
  }
  // one card per discussed line, made by the same code as a film's notes
  function cards() {
    if (!data) return;
    const L = $('notes'), keep = L.scrollTop;
    L.replaceChildren();
    const inOrder = [], seenShot = new Set();
    for (const x of data.lines) { for (const id of x.shots || []) if (!seenShot.has(id)) { seenShot.add(id); const p = pics.find((p) => String(p.shot.id) === String(id)); if (p) inOrder.push(p); } inOrder.push(x); }
    inOrder.push(...pics.filter((p) => !seenShot.has(String(p.shot.id)) && !seenShot.has(p.shot.id)));      // a shot with no words is still a picture to talk about
    const all = inOrder.filter((x) => talk(x).length), toCheck = (x) => talk(x).some(isFixed), stillOpen = (x) => !wants(x) && talk(x).some(isOpen), gone = notes.filter((n) => hereNote(n) && !home(n));
    const done = notes.filter((n) => hereNote(n) && isFixed(n)), mine = all.filter(wants), theirs = all.filter(stillOpen);
    let filter = server().filter();
    server().tabs({ pend: mine.length + gone.filter(server().needs).length, fresh: filter === 'fixed' ? 0 : server().freshFixes(vid, done) });
    if (filter === 'fixed') { server().sawFixes(vid, done); for (const x of all) for (const note of talk(x).filter(isFixed)) L.append(checkCard(x, note)); }
    const listed = filter === 'all' ? all : filter === 'pend' ? mine : [];
    // the line that is open is in view whatever the tab
    const settledOnly = (x) => talk(x).length > 0 && talk(x).every(isFixed);
    const shown = all.filter((x) => listed.includes(x)
      || (filter === 'fixed' ? x.id === openId && !toCheck(x) : filter === 'pend' && x.id === openId && (!settledOnly(x) || settledShown.has(x.id))));
    const threads = [];
    const thread = (x) => {      // in the order of the script
      const msgs = said(x), first = talk(x)[0], picked = x.id === openId, vs = versions(x);
      const point = (m) => { const w = m.kind === 'agent' ? m.wording : isWording(x, m.text || '') ? m.text : '', v = w && vs.find((v) => same(v.words) === same(w)); return { ...m, text: v && m.kind !== 'agent' ? W.see(v.name) : `${m.text || ''}${v ? ` ${W.see(v.name)}` : ''}`.trim() }; };
      const all_ = msgs.map(point), from = !picked || allTalk.has(x.id) ? 0 : Math.max(0, all_.length - 1);
      const out_ = !open(x) && talk(x).findLast((n) => n.status === 'discarded');
      const n = { id: first.id, num: first.num, version: ver, status: out_ ? 'discarded' : open(x) ? 'open' : 'approved', discarded: out_?.discarded, t: x.t0, t2: null, mine: first.mine, image: first.image, drawing: first.drawing, queued: first.queued, queued_status: talk(x).some((n) => n.queued_status),
        author: picked ? all_[from].author : all_.at(-1).author, text: picked ? all_[from].text : all_.at(-1).text, replies: picked ? all_.slice(from + 1) : [] };
      if (picked && all_[from].ri != null) Object.assign(n, { ri: all_[from].ri, nid: all_[from].nid, attach: all_[from].attach, choices: all_[from].choices, chosen: all_[from].chosen, see: all_[from].see, say_as: all_[from].say_as });
      if (out_) n.nid = out_.id;
      const d = server().noteCard(n, {
        picked, line: x.id, peek: offer(x, msgs), extra: (r) => sayRow(x, r), onV: talk(x).some((n) => n.onv) ? W.onVersion(talk(x).findLast((n) => n.onv).onv) : '', label: x.kind === 'shot' ? shotName([x.shot.id]) : x.kind === 'pause' ? W.pause : short(x.kind === 'cut' ? oldWords(x) : nowText(x), 3), onV: '', plain: true,
        state: talk(x).some((n) => n.status === 'fixed') ? { cls: 'fixed', text: server().words().s_fixed } : unread(x) ? { cls: 'fixed', text: W.fresh } : open(x) || out_ ? null : { cls: 'approved', text: W.settled },
        earlier: picked && all_.length > 1 ? { n: all_.length - 1, shown: allTalk.has(x.id), toggle: () => { allTalk.has(x.id) ? allTalk.delete(x.id) : allTalk.add(x.id); cards(); } } : null,
        go: () => openLine(x, { scroll: true, note: talk(x).at(-1) }),
        remove: n.mine && msgs.length === 1 ? async () => { await server().post(`/api/notes/${vid}/${first.id}`, { action: 'delete', author: server().author(), browser: server().browser }); notes = notes.filter((m) => m.id !== first.id); redraw(x); } : null,
      });
      if (talk(x).some((m) => m.pic && noteSpot(m)?.gone)) d.append(el('p', 'replaced', W.pictureGone));
      if (toCheck(x)) verdictRow(d, talk(x).filter(isFixed), x);
      L.append(d);
    };
    const lost = (note) => {      // its shot or line is gone: kept, and it says from where
      const picked = openGone === note.id;
      if (filter === 'fixed' && isFixed(note)) return void L.append(checkCard(null, note));
      const card = server().noteCard({ ...note, mine: false }, { plain: true, picked, label: W.onVersion(note.version), onV: short(note.line || '', 5), state: note.status === 'approved' ? { cls: 'approved', text: W.settled } : null,
        go: () => { openGone = openGone === note.id ? null : note.id; cards(); } });
      if (note.pic) card.append(el('p', 'replaced', W.pictureGone));
      L.append(card);
    };
    shown.forEach(thread);
    const atOpen = openId != null ? lineOf(openId) : null, settledAt = filter === 'pend' && atOpen && settledOnly(atOpen) ? talk(atOpen).filter(isFixed).length : 0;
    if (settledAt) {
      const k = button('settledhere', W.settledHere(settledAt), () => { settledShown.has(atOpen.id) ? settledShown.delete(atOpen.id) : settledShown.add(atOpen.id); cards(); });
      k.setAttribute('aria-expanded', settledShown.has(atOpen.id));
      L.append(k);
    }
    for (const n of carriedNotes.filter((n) => !hereNote(n))) {
      const d = el('div', 'card carried-note');
      d.append(el('small', 'langmark', noteLanguage(n) === 'en' ? 'English note' : 'Vietnamese note'));
      for (const m of [n, ...(n.replies || [])]) if (m.text) d.append(el('p', null, m.text));
      L.append(d);
    }
    if (filter === 'pend') {
      const quiet = theirs.filter((x) => !shown.includes(x)), loose = gone.filter((n) => isOpen(n) && !server().needs(n));
      if (!mine.length && !gone.some(server().needs) && notes.length) L.append(el('p', 'none', server().words().noneForYou));
      server().onItLine(L, vid, theirs.length + loose.length, () => { quiet.forEach(thread); loose.filter((n) => openGone !== n.id).forEach(lost); }, helper());
    }
    for (const note of gone) if (filter === 'all' || openGone === note.id || (filter === 'pend' ? server().needs(note) : isFixed(note))) lost(note);
    L.scrollTop = keep;
    L.querySelector('.picked')?.scrollIntoView({ block: 'nearest' });
    $('nonotes').hidden = L.children.length > 0; $('nonotes').textContent = W.noTalk;
    $('count').textContent = '';
  }

  // ---------------------------------------------------------------- saving nothing, drawing all
  function counts() {
    const all = changes(), done = all.filter(looked).length;
    $('sCount').textContent = all.length ? W.looked(done, all.length) : '';
    const left = all.filter((x) => !looked(x) && !open(x)).length, b = $('sRest'); b.hidden = !left || clean(); b.textContent = W.rest(left);
  }
  function panel() { $('reviewView').classList.toggle('has-line', openId != null); versionsCard(); cards(); label(boxLine()); boxState(); if (boarded()) { light(); screen(); } }
  function redraw(x) {
    if (boarded()) { renderBoard(); counts(); return panel(); }
    const r = rows.find((r) => r.line === x); if (!r) return render();
    const d = row(x, +r.el.dataset.i); d.classList.toggle('on', r.el.classList.contains('on'));
    r.el.replaceWith(d); r.el = d; counts(); panel(); draw();
  }
  // ---------------------------------------------------------------- a storyboard, seen like a film
  // The picture where a film is; under it one time scale: the shots, then a row for each version of the voice.
  const shotUrl = (name) => `${server().base}/shot/${vid}/${ver}/${encodeURIComponent(name)}`;
  const fullShotUrl = (name) => `${server().base}/shot/${vid}/${ver}/${encodeURIComponent(name)}?full=1`;
  const previewUrl = (token) => {
    const h = data?.previews?.[token];
    return h ? `${server().base}/preview/${h}/${vid}/${ver}/${encodeURIComponent(token)}` : shotUrl(token);
  };
  const boarded = () => !!data?.shots?.length;
  function applyView(view) {
    const st = $('bStage'); if (!st) return;
    if (view && view.w && view.h) {
      st.style.setProperty('--bar', `${view.w} / ${view.h}`); st.style.aspectRatio = `${view.w} / ${view.h}`;
      $('scriptView')?.style.setProperty('--ratio', String(view.w / view.h));
    } else {
      st.style.removeProperty('--bar'); st.style.aspectRatio = '';
      $('scriptView')?.style.removeProperty('--ratio');
    }
  }
  function loadPic(url) {
    if (!url) return Promise.reject(new Error('no picture'));
    if (imgCache.has(url)) return imgCache.get(url);
    const p = new Promise((resolve, reject) => {
      const im = new Image(); im.decoding = 'async';
      im.onload = () => { const done = () => resolve(im); if (im.decode) im.decode().then(done).catch(done); else done(); };
      im.onerror = () => { imgCache.delete(url); reject(new Error('picture failed')); };
      im.src = url;
    });
    imgCache.set(url, p);
    return p;
  }
  function boardPicList() {
    if (!boarded()) return [];
    const out = [];
    for (const a of shotsAt(board)) {
      const s = a.s, files = s.images || [];
      if (!files.length || s.gap) continue;
      const len = files.length, dur = Math.max(0.01, a.end - a.t);
      const cleans = s.cleans || [];
      for (let k = 0; k < len; k++) {
        const noteTok = files[k], tok = (cleans.length ? (cleans.length === len ? cleans[k] : cleans[0]) : '') || noteTok;
        const when = a.t + (s.at && s.at.length === len ? +s.at[k] : (k / len) * dur);
        out.push({ t: when, token: tok, noteTok, url: previewUrl(tok), key: `${s.id}|${noteTok}` });
      }
    }
    return out.sort((x, y) => x.t - y.t);
  }
  function enqueuePrefetch(url, priority) {
    if (!url || prefetchDone.has(url) || prefetchRunning.has(url)) return;
    const old = prefetchMap.get(url);
    if (old == null || priority > old) prefetchMap.set(url, priority);
    kickPrefetch();
  }
  function kickPrefetch() { if (prefetchTimer) return; prefetchTimer = setTimeout(pumpPrefetch, 0); }
  function pumpPrefetch() {
    prefetchTimer = null;
    while (prefetchActive < 2 && prefetchMap.size && !pumping) {      // voice first while a line is slow
      let best = null, bp = -Infinity;
      for (const [u, p] of prefetchMap) if (p > bp) { bp = p; best = u; }
      prefetchMap.delete(best); prefetchRunning.add(best); prefetchActive++;
      loadPic(best).then(() => prefetchDone.add(best)).catch(() => {}).finally(() => { prefetchRunning.delete(best); prefetchActive--; kickPrefetch(); });
    }
    if (prefetchMap.size && (prefetchActive >= 2 || pumping)) prefetchTimer = setTimeout(pumpPrefetch, 100);
  }
  function schedulePrefetch(force = false) {
    if (!boarded() || switchingLanguage) return;
    const nowMs = performance.now();
    if (!force && nowMs - lastSchedAt < 350) return;
    lastSchedAt = nowMs;
    const list = boardPicList(); if (!list.length) return;
    const t = audio.currentTime;
    let idx = list.findLastIndex((e) => e.t <= t + 0.05); if (idx < 0) idx = 0;
    const urgent = new Set(), end = t + 10;
    let count = 0;
    for (let i = idx; i < list.length; i++) {
      if (count >= 12 && list[i].t > end) break;
      urgent.add(list[i].url); count++;
      if (list[i].t > end && count >= 6) break;
      if (count >= 6 && list[i].t > end) break;
    }
    if (idx > 0) urgent.add(list[idx - 1].url);
    for (const e of list) enqueuePrefetch(e.url, urgent.has(e.url) ? 2 : 0);
  }
  function prefetchFirstFive() {
    for (const e of boardPicList().slice(0, 5)) enqueuePrefetch(e.url, 3);
  }
  async function prefetchNextScene() {
    if (nextSceneStarted || !data?.scene) return;
    nextSceneStarted = true;
    const all = window.SCENE?.all?.() || [];
    const i = all.findIndex((s) => String(s.id).toLowerCase() === String(data.scene.id).toLowerCase());
    const next = all[i + 1]; if (!next) return;
    const nid = `scene-${String(next.id).toLowerCase()}`, en = !!data.translation || data.lang === 'en';
    try {
      const s = await server().api(`/api/script/${nid}/1${en ? '?script_lang=en' : ''}`);
      if (!s || !s.script) return;
      const pm = s.script.previews || {}; let n = 0;
      for (const sh of s.script.shots || []) for (let i = 0; i < (sh.images || []).length; i++) {
        const tok = ((sh.cleans || []).length ? (sh.cleans.length === sh.images.length ? sh.cleans[i] : sh.cleans[0]) : '') || sh.images[i];
        const h = pm[tok];
        const url = h ? `${server().base}/preview/${h}/${nid}/1/${encodeURIComponent(tok)}` : `${server().base}/shot/${nid}/1/${encodeURIComponent(tok)}`;
        enqueuePrefetch(url, -1); n++; if (n >= 3) return;
      }
    } catch {}
  }
  function finishStillSwap(key, token, now, url, underClip = false) {
    const cur = $('bPic'), nxt = $('bPicNext');
    if (!cur || !nxt) return;
    if (cur.dataset.url === url && (underClip || showKind === 'still')) {
      if (!underClip) {
        if (stageKey && stageKey !== key) strokes = [];
        stageKey = key; shownToken = token || ''; shownNow = now; showKind = 'still'; fullKey = '';
        if ($('bClip')) { $('bClip').hidden = true; if (!$('bClip').paused) $('bClip').pause(); }
        const reel = $('bFilm'); if (reel) { reel.hidden = true; if (!reel.paused) reel.pause(); }
        $('bPic').hidden = false; $('bDraw').hidden = false; ink();
        paintDirState(); drawDir(); applyCamera(shownNow);
      }
      return;
    }
    nxt.alt = `${shotName([now.s.id])}: ${now.s.title || ''}`;
    nxt.hidden = false; cur.hidden = true;
    cur.id = 'bPicNext'; nxt.id = 'bPic'; cur.onload = null; nxt.onload = ink;
    if (stageKey && stageKey !== key) strokes = [];
    stageKey = key; shownToken = token || ''; shownNow = now;
    if (underClip) {
      // the still is ready under the clip; the clip stays on top until it is done
      $('bDraw').hidden = false;
      ink(); paintDirState(); drawDir(); applyCamera(shownNow); return;
    }
    showKind = 'still'; fullKey = ''; fullPromise = null;
    if ($('bClip')) { $('bClip').hidden = true; if (!$('bClip').paused) $('bClip').pause(); }
    const reel = $('bFilm'); if (reel) { reel.hidden = true; if (!reel.paused) reel.pause(); }
    $('bPic').hidden = false; $('bDraw').hidden = false;
    ink(); paintDirState(); drawDir(); applyCamera(shownNow);
  }
  async function displayStill(key, token, now, seq, url, underClip = false) {
    try { await loadPic(url); } catch { return; }
    if (seq !== wantStillSeq || wantStillKey !== key || !boarded()) return;
    const nxt = $('bPicNext');
    if (nxt.dataset.url !== url) { nxt.dataset.url = url; nxt.dataset.token = token || ''; nxt.src = url; }
    try { await nxt.decode(); } catch {}
    if (seq !== wantStillSeq || wantStillKey !== key || !boarded()) return;
    finishStillSwap(key, token, now, url, underClip);
  }
  async function preloadFirstPicture(now, token) {
    const files = now.s.images || [], k = Math.max(0, files.indexOf(token));
    const cleans = now.s.cleans || [], disp = (cleans.length ? (cleans.length === files.length ? cleans[k] : cleans[0]) : '') || token;
    const key = `${now.s.id}|${token}`, url = previewUrl(disp);
    wantStillKey = key; const seq = ++wantStillSeq;
    await displayStill(key, disp, now, seq, url, false);
  }
  async function ensureFullCurrent() {
    if (!boarded() || !shownToken || !shownNow) return;
    const key = stageKey; if (fullKey === key) return fullPromise || Promise.resolve();
    if (fullPromise) return fullPromise;
    const token = shownToken, now = shownNow, url = fullShotUrl(token);
    fullPromise = (async () => {
      try { await loadPic(url); } catch { return; }
      if (stageKey !== key) return;
      const nxt = $('bPicNext'); if (!nxt) return;
      if (nxt.dataset.url !== url) { nxt.dataset.url = url; nxt.dataset.token = token; nxt.src = url; }
      try { await nxt.decode(); } catch {}
      if (stageKey !== key) return;
      finishStillSwap(key, token, now, url, false); fullKey = key;
    })().finally(() => { fullPromise = null; });
    return fullPromise;
  }
  // where a note's picture is on this board now: its shot, its picture, and its place inside the shot
  function noteSpot(n) {
    if (!boarded() || !n || !data?.shots) return null;
    const cells = data.shots.filter((s) => !s.gap && (s.images || []).length);
    if (!cells.length) return null;
    const hasPic = !!n.pic;
    let cell = n.shot != null ? cells.find((s) => String(s.id) === String(n.shot)) : null;
    if (!cell && n.of) cell = cells.find((s) => s.name === n.of);
    let k = hasPic && cell ? (cell.images || []).findIndex((m) => fileOf(m) === n.pic) : -1;
    if (hasPic && k < 0) {
      const other = cells.find((s) => (s.images || []).some((m) => fileOf(m) === n.pic));
      if (other) { cell = other; k = (cell.images || []).findIndex((m) => fileOf(m) === n.pic); }
    }
    if (!cell) return hasPic ? { cell: null, gone: true, t: n.t ?? null } : null;
    const a = shotsAt(cell.board || '').find((x) => x.s === cell);
    if (!a) return null;
    if (!hasPic) return { cell, k: 0, t: a.t, old: true, gone: false };
    const gone = k < 0;
    if (gone) k = 0;
    const len = Math.max(1, (cell.images || []).length), dur = Math.max(0.01, a.end - a.t);
    const given = n.into != null && Number.isFinite(+n.into) ? +n.into : null;
    const into = Math.max(0, Math.min(Math.max(0, dur - 0.001), given ?? (cell.at ? cell.at[k] : (k / len) * dur)));
    return { cell, k, t: a.t + into, into, pic: (cell.images || [])[k], gone };
  }
  // notes shown on the scene's own timeline: one dot at each note's time
  function sceneNoteMarks() {
    if (!boarded()) return [];
    const out = [];
    for (const n of notes) {
      if (!hereNote(n)) continue;
      let spot = null, t = null;
      if (n.shot != null || n.pic != null || n.of != null) { spot = noteSpot(n); if (spot && spot.t != null) t = spot.t; }
      if (t == null && n.line_id != null) {
        const line = data.lines.find((x) => String(x.id) === String(n.line_id));
        if (line) { const r = timing(line.track || track).find((r) => r.x === line); t = r ? r.start : line.t0; }
      }
      if (t == null && n.t != null) t = n.t;
      if (t != null) out.push({ t, n, gone: !!spot?.gone });
    }
    return out;
  }
  function pictureTimes() {
    const list = [];
    for (const a of shotsAt(board)) {
      const files = a.s.images || [];
      if (!files.length || a.s.gap) continue;
      const len = files.length, dur = Math.max(0.01, a.end - a.t);
      for (let k = 0; k < len; k++) list.push(a.t + (a.s.at && a.s.at.length === len ? a.s.at[k] : (k / len) * dur));
    }
    return list.sort((x, y) => x - y);
  }
  function stepPicture(dir) {
    const list = pictureTimes(); if (!list.length) return;
    const t = audio.currentTime;
    let i = list.findLastIndex((x) => x <= t + 0.02); if (i < 0) i = 0;
    const j = dir > 0 ? Math.min(list.length - 1, i + 1) : Math.max(0, i - 1);
    seek(list[j] + 0.001);
  }
  let tlZoom = { z: 1, a: 0 };
  const tlDur = () => (boarded() ? total() : dur());
  const tlSpan = () => tlDur() / tlZoom.z;
  const clampTL = () => { tlZoom.a = Math.max(0, Math.min(tlDur() - tlSpan(), tlZoom.a)); };
  function zoomTL(t, k) {
    if (!tlDur()) return;
    const x = ((t - tlZoom.a) / (tlSpan() || 1));
    tlZoom.z = Math.max(1, Math.min(Math.max(1, tlDur() / 4), tlZoom.z * k));
    tlZoom.a = t - x * tlSpan(); clampTL(); draw();
  }
  const COLORS = ['#FF4D3A', '#FFD23F', '#3AD1FF'];
  let tool = 'arrow', color = COLORS[0], strokes = [], drawing = null, track = null, pointed = null, made = new Map(), stageKey = '';
  const tracks = () => (data.tracks?.length ? data.tracks.map((t) => ({ id: String(t.id), title: t.title || t.id })) : [{ id: '', title: '' }]);
  const linesOf = (t) => data.lines.filter((x) => (x.track || '') === t && x.kind !== 'cut' && x.kind !== 'sound');
  let board = '';      // the set of pictures that is playing
  let clipLoaded = '', clipArmed = false;
  const boards = () => (data.boards?.length > 1 ? data.boards.map((b) => ({ id: String(b.id), title: b.title || '' })) : [{ id: '', title: '' }]);
  // on a scene's page a shot lasts at least as long as its words, and a stretch with no picture exactly that long
  const lasting = (s) => { if (!data.scene) return +s.secs || 3; const said_ = (s.lines || []).map(lineOf).filter(Boolean).reduce((a, x) => a + (lengthOf(x) + 0.35) / Math.max(1, (x.shots || []).filter((i) => String(i).startsWith(`${s.board || ''}`)).length), 0); return s.gap ? said_ || 1 : Math.max(+s.secs || 3, said_); };
  const numOf = (i) => { const s = data.scene && data.shots.find((s) => String(s.id) === String(i)); return s ? s.num : null; };
  const shotsAt = (b = board) => { let t = 0; return data.shots.filter((s) => (s.board || '') === b).map((s) => { const a = { s, t, end: t + lasting(s) }; t = a.end; return a; }); };
  const onBoard = (i) => boards().length < 2 || String(i).startsWith(`${board}.`);
  const shotName = (ids) => {      // "shot 4", "shots 3 and 4", "B, shot 4"
    const many = boards().length > 1, b = many ? String(ids[0]).split('.')[0] : '';
    const nums = ids.map(String).filter((i) => !many || i.startsWith(`${b}.`)).map((i) => numOf(i) ?? (many ? i.slice(b.length + 1) : i)).filter((i) => i !== '');
    if (!nums.length) return data.scene ? W.noPicture : '';
    return `${b ? `${b}, ` : ''}${nums.length > 1 ? W.shots(nums) : W.shot(nums[0])}`;
  };
  function setBoard(b) { if (b === board) return; board = b; stageKey = ''; strokes = []; renderBoard(); }
  const keyOf = (x) => JSON.stringify(nowSaid(x));
  const shapeOf = (x) => cachedShapes.get(keyOf(x));
  const lengthOf = (x) => (x.kind === 'pause' ? own[x.id]?.secs ?? (+x.secs || 1.5) : made.get(keyOf(x))?.dur || shapeOf(x)?.dur || Math.max(1, nowText(x).length / 14));
  // a line starts with its shot, or when the one before it has ended; words may run over a border, and that is shown
  // the words keep one time on every board (they wait for the later of the pictures), so a moment compares with itself
  function timing(t) {
    const by = Object.fromEntries(boards().flatMap((b) => shotsAt(b.id)).map((a) => [String(a.s.id), a]));
    let end = 0;
    return linesOf(t).map((x, k) => {
      const ids = (x.shots || []).map(String), floor = Math.max(0, ...boards().map((b) => by[ids.find((i) => !b.id || i.startsWith(`${b.id}.`))]?.t ?? 0));
      const last = by[ids.filter(onBoard).at(-1)], asked = own[x.id]?.pause_before;      // a silence asked for; a line still never goes ahead of its picture
      const start = Math.max(floor, asked != null ? end + asked : k ? end + 0.35 : 0), dur = lengthOf(x);
      const silence = start - end;
      end = start + dur;
      return { x, start, dur, end, silence, over: last && end - last.end > 0.3 ? end - last.end : 0 };
    });
  }
  const total = () => Math.max(...boards().map((b) => shotsAt(b.id).at(-1)?.end || 0), ...tracks().map((t) => timing(t.id).at(-1)?.end || 0));
  const shotNow = (time) => { const all = shotsAt(); return all.find((a) => time < a.end) || all.at(-1); };
  function plan() {      // hand the lit row to the player
    const rows_ = timing(track), last = total(), lead = rows_[0]?.start || 0;
    live.plan([...(lead ? [{ dur: lead, gap: 0 }] : []), ...rows_.map((r, k) => ({ dur: r.dur, gap: (rows_[k + 1]?.start ?? last) - r.end }))]);
    for (const s of live.segs) {
      if (!s.say) continue;
      const got = made.get(keyOf(s.line)), sh = cachedShapes.get(keyOf(s.line));
      if (got) s.url = got.url;
      s.peaks = got ? got.peaks : sh ? sh.peaks : null;
    }
  }
  function useTrack(t, from) {
    const was = !live.paused, at = from ?? live.currentTime;
    track = t; live.pause();
    const list = linesOf(t), lead = timing(t)[0]?.start || 0;
    live.load(lead ? [{ id: 'lead', kind: 'pause', secs: lead }, ...list] : list); plan();
    live.currentTime = at; if (was) play();
    renderBoard(); pumpBoard();
  }
  async function pumpBoard() {      // make the voice only when it is needed to play, never just for the picture
    const at = visit;
    if (!voice || pumping === at || switchingLanguage || live.paused || audio !== live) return;
    const all = () => data.lines.filter((x) => x.kind === 'say' && x.translation !== 'missing');
    const upNext = () => data.bilingual ? live.segs.slice(live.index).filter((s) => s.say).slice(0, 2).map((s) => s.line) : all();
    if (!upNext().some((x) => !made.has(keyOf(x)))) return;
    pumping = at;
    while (visit === at && !switchingLanguage && !live.paused) {
      const says = upNext();
      const left = says.filter((x) => !made.has(keyOf(x)));
      $('sMade').textContent = left.length ? W.making(says.length - left.length, says.length) : '';
      const x = left.find((x) => x.track === track) || left[0];
      if (!x) break;
      try {
        const k = keyOf(x), got = await make(nowSaid(x));
        if (visit !== at || switchingLanguage) break;
        made.set(k, got); trouble('');
        plan(); renderBoard();
      } catch { if (visit !== at || switchingLanguage) break; trouble(W.down); await new Promise((r) => setTimeout(r, 8000)); }
    }
    if (pumping === at) pumping = null;
    if (visit === at) $('sMade').textContent = '';
  }
  // all cached voice shapes for this scene in one small answer; a line without a voice stays a plain bar
  function applyShapes(r) {
    if (!r || !boarded()) return false;
    const got = r.peaks || {}; let any = false;
    for (const x of data.lines) {
      if (x.kind !== 'say' || x.translation === 'missing') continue;
      const info = got[String(x.id)]; if (!info || typeof info.peaks !== 'string') continue;
      let peaks;
      try { const bin = atob(info.peaks); peaks = new Array(bin.length); for (let i = 0; i < bin.length; i++) peaks[i] = bin.charCodeAt(i) / 255; } catch { continue; }
      cachedShapes.set(keyOf(x), { dur: +info.dur || 0, peaks }); any = true;
    }
    return any;
  }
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
    const c = $('bDraw'), im = $('bPic'); if (!im.naturalWidth) return;
    const k = Math.min($('bStage').clientWidth / im.naturalWidth, $('bStage').clientHeight / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
    c.style.width = `${w}px`; c.style.height = `${h}px`; c.width = w * 2; c.height = h * 2;
    const open = openId != null && lineOf(openId), kept = open?.kind === 'shot' && stageKey.startsWith(`${open.shot.id}|`) ? talk(open).filter((n) => n.version === ver && isOpen(n) && !n.look && (!n.pic || n.pic === fileOf(stageKey.split('|')[1]))).flatMap((n) => n.drawing || []) : [];
    paint(c.getContext('2d'), [...kept, ...strokes, ...(drawing ? [drawing] : [])], c.width, c.height);
  }
  function onScreen() {      // the picture a note written now is about: the one really on screen
    if (!boarded() || !stageKey) return {};
    const [shot, image] = stageKey.split('|'), cell = data.shots.find((s) => String(s.id) === shot);
    if (!cell || !image) return {};
    if (sceneFilmView()) {
      const fr = filmRows.find((r) => r.cellId === String(cell.id));
      const into = Math.max(0, filmTime() - (fr?.start ?? 0));
      return { pic: fileOf(image), of: cell.name ?? String(cell.id), into: Math.max(0, Math.round(into * 100) / 100) };
    }
    const a = shotsAt(cell.board || '').find((a) => a.s === cell), span = a ? Math.max(0, a.end - a.t) : 0;
    const into = span ? Math.max(0, Math.min(span - 0.001, audio.currentTime - (a?.t ?? 0))) : Math.max(0, audio.currentTime - (a?.t ?? 0));
    return { pic: fileOf(image), of: cell.name ?? String(cell.id), into: Math.max(0, Math.round(into * 100) / 100) };
  }
  async function drawn() {      // what goes with a note on a picture: the shapes, and the picture with them on it
    if (!strokes.length) return {};
    await ensureFullCurrent();
    const clip = $('bClip'), useClip = clip && !clip.hidden && clip.readyState >= 2, im = useClip ? clip : $('bPic');
    const iw = im.videoWidth || im.naturalWidth, ih = im.videoHeight || im.naturalHeight;
    if (!iw) return {};
    const c = el('canvas'); c.width = Math.min(1280, iw); c.height = Math.round(c.width * ih / iw);
    const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height); paint(g, strokes, c.width, c.height);
    const out = { drawing: strokes, image: c.toDataURL('image/jpeg', 0.82) }; strokes = []; return out;
  }
  function clipRanges() {
    const seen = new Set(), out = [];
    for (const a of shotsAt(board)) {
      const c = a.s; if (!c.clip) continue;
      const baseId = c.clip_base || c.id, key = `${baseId}|${c.clip}`;
      if (seen.has(key)) continue; seen.add(key);
      const all = shotsAt(c.board || ''), base = all.find((x) => x.s.id === baseId) || a;
      const parts = all.filter((x) => x.s.clip === c.clip && (x.s.clip_base || x.s.id) === baseId);
      out.push({ id: baseId, name: c.clip, base: base.t, end: Math.max(...parts.map((x) => x.end)), board: c.board || '' });
    }
    return out;
  }
  function clipEl() {
    let v = $('bClip');
    if (!v) {
      v = el('video'); v.id = 'bClip'; v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'none'; v.setAttribute('playsinline', '');
      v.onloadeddata = () => screen(); v.onseeked = () => screen();
      $('bStage').insertBefore(v, $('bDraw'));
    }
    return v;
  }
  function ensureClip(t) {      // fetch only when its shot comes near, never when the page opens
    if (!boarded() || !clipArmed) return;
    const r = clipRanges().find((r) => t >= r.base - 6 && t <= r.end + 2);
    if (!r) return;
    const key = `${vid}/${r.name}`;
    if (clipLoaded === key) return;
    clipLoaded = key;
    const v = clipEl(); v.dataset.name = r.name;
    const ch = data?.clip_previews?.[r.name];
    const src = ch ? `${server().base}/preview/clip/${ch}/${vid}/${encodeURIComponent(r.name)}` : `${server().base}/clip/${vid}/${encodeURIComponent(r.name)}`;
    if (v.dataset.src !== src) { v.hidden = true; v.dataset.src = src; v.src = src; v.load(); }
  }
  function filmEl(film) {
    let v = $('bFilm');
    if (!v) {
      v = el('video'); v.id = 'bFilm'; v.controls = true; v.preload = 'metadata'; v.playsInline = true;
      v.onplay = () => { if (sceneFilmView()) tickFilm(); else audio.pause(); };
      v.onpause = () => { if (sceneFilmView()) tickFilm(); };
      v.ontimeupdate = () => { if (sceneFilmView() && !v.paused) tickFilm(); };
      v.onseeked = () => { if (sceneFilmView()) tickFilm(); };
      v.onended = () => { if (sceneFilmView()) { tickFilm(); if (server().playAllActive?.()) server().playAllEnded?.(data?.scene?.id); } };
      $('bStage').append(v);
    }
    const src = film ? `${server().base}/media/${film.id}/${film.v}${film.a ? `?a=${film.a}` : ''}` : '';
    if (v.dataset.src !== src) { v.dataset.src = src; if (src) v.src = src; else v.removeAttribute('src'); }
    return v;
  }
  function screen() {      // the picture of this moment: old stays until the new one is decoded
    if (!boarded()) return;
    const t = audio.currentTime, open = openId != null && lineOf(openId), a = shotNow(t), held = open?.kind === 'shot' && audio.paused ? shotsAt().find((b) => b.s === open.shot) : null;
    let now = held || a;
    if (!audio.paused || (pin && pin.id !== openId)) pin = null;
    const held_ = pin && shotsAt(pin.cell.board || '').find((a) => a.s === pin.cell);
    if (held_) now = held_;
    const files = now.s.images || [], into = t - now.t, k = held_ ? pin.k : now.s.at ? Math.max(0, now.s.at.findLastIndex((a) => a <= into + 0.001))
      : Math.max(0, Math.min(files.length - 1, Math.floor((into / Math.max(0.1, now.end - now.t)) * files.length)));      // else an even share each
    const token = files[k] || '';
    const cleans = now.s.cleans || [], dispToken = (cleans.length ? (cleans.length === files.length ? cleans[k] : cleans[0]) : '') || token;
    const key = token ? `${now.s.id}|${token}` : '';
    before(open || null);
    if (sceneFilmView()) {
      wantStillKey = ''; wantStillSeq++;
      const film = data.scene.film, reel = filmEl(film);
      reel.muted = false; reel.hidden = false; reel.controls = false;
      $('bPic').hidden = true; if ($('bPicNext')) $('bPicNext').hidden = true;
      if ($('bClip')) { $('bClip').hidden = true; if (!$('bClip').paused) $('bClip').pause(); }
      $('bDraw').hidden = true;
      const row = filmRowAt(filmTime());
      if (row) { const aa = shotsAt(board).find((x) => String(x.s.id) === row.cellId); if (aa) shownNow = { s: aa.s, t: aa.t, end: aa.end }; }
      stageKey = `${shownNow?.s?.id || ''}|film:${film.id}`; shownToken = ''; showKind = 'film';
      $('bStage').classList.remove('nopic');
      resetCamera(); paintDirState(); drawDir();
      updateFilmActive(true); drawBar();
      return;
    }
    // a shot's clip: same clock, muted, fetched only near its shot
    const range = now.s.clip ? clipRanges().find((r) => r.id === (now.s.clip_base || now.s.id) && r.name === now.s.clip) : null;
    const clipElNow = $('bClip');
    let clipReady = false;
    if (range && clipElNow && clipElNow.dataset.name === range.name && clipElNow.readyState >= 2 && !clipElNow.error) {
      clipReady = true;
      const local = Math.max(0, t - now.t), from = Number.isFinite(now.s.clip_from) ? now.s.clip_from : 0;
      const part = Number.isFinite(now.s.clip_len) ? now.s.clip_len : (now.end - now.t);
      const ct = from + Math.min(local, Math.max(0, part - 0.001));      // this shot's own part; its last frame is held if the voice stretches it
      const maxT = (clipElNow.duration || 0) > 0 ? Math.max(0, clipElNow.duration - 0.02) : ct, target = Math.min(ct, maxT);
      clipElNow.muted = true;
      if (!audio.paused) {
        if (clipElNow.paused) clipElNow.play().catch(() => {});
        if (Math.abs(clipElNow.currentTime - target) > 0.12 && !clipElNow.seeking) clipElNow.currentTime = target;
      } else {
        if (!clipElNow.paused) clipElNow.pause();
        if (Math.abs(clipElNow.currentTime - target) > 0.005 && !clipElNow.seeking) clipElNow.currentTime = target;
      }
    }
    let clipShown = false;
    if (clipReady) {
      const cur = $('bPic');
      cur.hidden = false; if ($('bPicNext')) $('bPicNext').hidden = true;
      clipElNow.hidden = false; clipShown = true;
      wantStillKey = token ? key : ''; const seq = ++wantStillSeq;
      const underUrl = token ? previewUrl(dispToken) : '';
      if (token && cur.dataset.url !== underUrl) displayStill(key, dispToken, now, seq, underUrl, true);
      if (token && cur.dataset.url === underUrl) { shownToken = dispToken; cur.hidden = false; ink(); }
      stageKey = token ? key : `${now.s.id}|clip:${range.name}`; shownNow = now; showKind = 'clip';
      if (!token) shownToken = '';
      const reel = $('bFilm'); if (reel) { reel.hidden = true; if (!reel.paused) reel.pause(); }
      $('bDraw').hidden = !files.length;
    } else if (token) {
      wantStillKey = key; const seq = ++wantStillSeq;
      const url = previewUrl(dispToken), cur = $('bPic');
      if (clipElNow && !clipElNow.hidden) { clipElNow.hidden = true; if (!clipElNow.paused) clipElNow.pause(); }
      if (stageKey === key && (showKind === 'still' || showKind === 'clip') && cur.dataset.token === dispToken && cur.complete && cur.naturalWidth) {
        if (!cur.hidden && showKind === 'still') { shownNow = now; shownToken = dispToken; }
        else {
          if ($('bPicNext')) $('bPicNext').hidden = true;
          cur.hidden = false;
          const reel = $('bFilm'); if (reel) { reel.hidden = true; if (!reel.paused) reel.pause(); }
          showKind = 'still'; fullKey = fullKey === key ? fullKey : ''; shownNow = now; shownToken = dispToken;
          $('bDraw').hidden = false; ink();
        }
      } else {
        if (showKind === 'clip' && clipElNow && !clipElNow.paused) clipElNow.pause();
        displayStill(key, dispToken, now, seq, url, false);
      }
    } else {
      wantStillKey = ''; wantStillSeq++;
      const film = data.scene?.film;
      if (film) {
        const reel = filmEl(film);
        reel.hidden = false; if (!audio.paused) reel.pause();
        $('bPic').hidden = true; if ($('bPicNext')) $('bPicNext').hidden = true;
        if ($('bClip')) { $('bClip').hidden = true; if (!$('bClip').paused) $('bClip').pause(); }
        stageKey = `${now.s.id}|film:${film.id}`; shownToken = ''; shownNow = now; showKind = 'film';
        $('bDraw').hidden = true;
      }
    }
    const film = data.scene?.film, reel = film ? $('bFilm') : null;
    if (reel && showKind !== 'film' && !reel.hidden) reel.hidden = true;
    $('bStage').classList.toggle('nopic', showKind === 'none' && !files[k] && !film && !clipShown);
    $('bStage').dataset.none = W.noPicture;
    const x = Math.min(100, (t / total()) * 100); if ($('bHead')) $('bHead').style.left = `${x}%`;
    const box = $('bTime'); if (!audio.paused && box.scrollWidth > box.clientWidth) box.scrollLeft = (x / 100) * box.scrollWidth - box.clientWidth / 2;
    // which shots the words below are about: what is pointed at or open, else what is being said now
    const about = pointed || (open || null), spoken = timing(track).find((r) => r.x.kind === 'say' && r.start <= t && t < r.end);
    const said_ = (spoken?.x.shots || []).map(String).filter(onBoard);
    const ids = about ? (about.shot ? [String(about.shot.id)] : (about.shots || []).map(String).filter(onBoard)) : said_.length > 1 ? said_ : [String(a.s.id)];
    under(ids.length ? ids : [String(a.s.id)]);
    if (openId == null && !boarded()) $('sAt').textContent = shotName(ids.length ? ids : [String(a.s.id)]);
    $('scriptView').querySelectorAll('[data-of]').forEach((b) => b.classList.toggle('on', !audio.paused && b.dataset.track === track && +b.dataset.start <= t && t < +b.dataset.end));
    applyCamera(shownNow); paintDirState(); drawDir();
    if (sceneLayout()) { renderQuiet((boarded() ? shotNow(audio.currentTime) : null)?.s || shownNow?.s || now?.s); updateSceneActive(); }
    schedulePrefetch();
  }
  // point at a line or a shot: what goes with it is lit, in both rows
  function light() {
    const open = openId != null && lineOf(openId), x = pointed || open || null;
    const ids = !x ? [] : x.shot ? [String(x.shot.id)] : (x.shots || []).map(String), of = x && !x.shot ? String(x.of ?? x.id) : null;
    $('scriptView').classList.toggle('lighting', !!ids.length);
    $('scriptView').querySelectorAll('.bshot').forEach((b) => b.classList.toggle('lit', ids.includes(b.dataset.shot)));
    $('scriptView').querySelectorAll('.bsrow').forEach((b) => b.classList.toggle('lit', ids.includes(b.dataset.shot)));
    $('scriptView').querySelectorAll('[data-of]').forEach((b) => { b.classList.toggle('lit', of ? b.dataset.of === of : b.dataset.shots.split(' ').some((s) => ids.includes(s))); b.classList.toggle('said', !!of && b.dataset.of === of); });
  }
  function point(x) { if (pointed === x) return; pointed = x; light(); screen(); }
  // the words whole, under the timeline: the lit shot's lines in every version, what differs marked
  let underKey = '';
  function under(ids) {
    const box = $('bText'), shots = data.shots.filter((s) => ids.includes(String(s.id)));
    const rows_ = tracks().map((t) => ({ t, list: linesOf(t.id).filter((x) => x.kind === 'say' && (x.shots || []).map(String).some((i) => ids.includes(i))) }));
    const key = JSON.stringify([ids, track, openId, rows_.map((r) => r.list.map((x) => [nowText(x), state(x)]))]);
    if (key === underKey) return; underKey = key;
    box.replaceChildren(el('p', 'bcap', `${[boards().length > 1 || data.scene ? shotName(ids) : ids.join(' and '), shots.map((s) => s.title || '').filter(Boolean).join(' + ')].filter(Boolean).join(' · ')}${shots.length === 1 && shots[0].sound ? ` · ${shots[0].sound}` : ''}`));
    for (const r of rows_) {
      const line = el('div', `btext${r.t.id === track ? ' on' : ''}`);
      if (tracks().length > 1) line.append(el('b', null, r.t.id));
      const words_ = el('div', 'bwords');
      for (const x of r.list) {
        const others = new Set(data.lines.filter((y) => y !== x && (y.of ?? y.id) === (x.of ?? x.id)).flatMap((y) => bare(nowText(y))));
        const p = el('p', `bl${openId === x.id ? ' opened' : ''}`); p.dataset.id = x.id;
        nowText(x).split(/\s+/).forEach((w, i) => { if (i) p.append(' '); const differs = others.size && bare(w)[0] && !others.has(bare(w)[0]); p.append(differs ? el('ins', null, w) : document.createTextNode(w)); });
        languageMark(p, x);
        p.onclick = () => { if (r.t.id !== track) useTrack(r.t.id); openLine(x); }; words_.append(p);
      }
      if (!r.list.length) words_.append(el('p', 'nowords', W.noWords(+shots[0]?.secs || 0)));
      line.append(words_); box.append(line);
    }
    if (!data.scene) box.querySelector('.btext.on')?.scrollIntoView({ block: 'nearest' });      // on a short screen the area scrolls to the lit version
  }
  const questions = () => (data.scene ? data.scene.asks.map((item) => ({ what: boards().length > 1 ? 'boards' : 'board', item, row: server().rowOf(item) })).filter((q, i, all) => q.row?.choices.length && !q.row.discarded && all.findIndex((o) => `${o.row?.choices}` === `${q.row.choices}`) === i) : [['tracks', data.replaces?.tracks], ['boards', data.replaces?.boards], ['board', data.replaces?.board], [boards().length > 1 ? 'boards' : 'board', vid]].map(([what, item]) => ({ what, item, row: item && server().rowOf(item) })).filter((q) => q.row?.choices.length));
  function ask(q) {
    const box = el('div', `bask ${q.what}`);
    box.append(el('span', null, q.what === 'tracks' ? W.which : q.what === 'boards' ? W.pictures : W.board), ...q.row.choices.map((c) => {
      const on = q.row.answer?.choice === c, k = button(on ? `on${q.row.answer.queued ? ' queued' : ''}` : '', c, async () => {
        if (!server().author()) return server().askName(() => k.click());
        await server().post(`/api/answer/${q.item}`, { choice: c, author: server().author() }); await server().loadList(); renderBoard();
      });
      k.setAttribute('aria-pressed', on); return k;
    }));
    if (data.scene) box.append(server().discarder(q.item, null, true));
    return box;
  }

  // ---------------------------------------------------------------- scene page: fixed picture + one bar, quiet line, rows of shots
  function renderQuiet(s) {
    if (!sceneLayout()) return;
    const q = $('bQuiet'), p = $('bQuietPanel'); if (!q) return;
    if (!s || sceneFilmView()) { q.hidden = true; if (p) p.hidden = true; return; }
    q.hidden = false;
    const cam = s.camera || {};
    const camTxt = [s.angle, s.lens, cam.move && cam.move !== 'hold' ? cam.move : ''].filter(Boolean).join(' · ');
    const parts = [s.size, camTxt || cam.move || '', s.staging].filter(Boolean);
    q.textContent = parts.join(' · ');
    q.title = s.title || '';
    if (p && !p.hidden) renderQuietPanel(s);
  }
  function renderQuietPanel(s) {
    const p = $('bQuietPanel'); if (!p) return;
    p.replaceChildren();
    if (!s) return;
    const row = (label, text) => { if (!text) return; const d = el('div', 'bqrow'); d.append(el('b', null, label), el('span', null, text)); p.append(d); };
    row(W.dirStaging, s.staging); row(W.dirActing, s.acting); row(W.dirRather, s.rather || ''); row(W.dirWhy, s.why || ''); if (s.into) row('→', s.into);
    for (const m of s.moves || []) {
      if (!m) continue;
      const d = el('div', 'bqmove'); const dur = Math.max(0, (+(m.at?.[1] ?? 0)) - (+(m.at?.[0] ?? 0)));
      d.textContent = `${W.dirStart}${m.who ? ' · ' + m.who : ''}${m.how ? ' — ' + m.how : ''}${dur ? ` (${dur.toFixed(1)} s)` : ''}`;
      p.append(d);
    }
    const bar = el('div', 'bqbar');
    const nb = button('btn small' + (dirOn ? ' on' : ''), `${W.dirNotes} (N)`, () => { toggleDir(); renderQuietPanel(s); });
    const hb = button('btn small ghost', '?', () => dirHelp()); hb.title = W.dirHelp?.[0]?.[0] || '?';
    bar.append(nb, hb); p.append(bar);
  }
  function changedIds() {
    if (!sceneLayout()) return new Set();
    const ids = new Set((data.scene.news || []).map(String));
    for (const id of [...ids]) if (verdicts[id]?.verdict) ids.delete(id);
    return ids;
  }
  function changedLineRows() {
    const ids = changedIds(); if (!ids.size) return [];
    const out = [];
    for (const x of data.lines) {
      if (!ids.has(String(x.id)) || x.kind === 'cut') continue;
      const t = Number.isFinite(x.t0) ? x.t0 : 0;
      out.push({ x, t });
    }
    return out.sort((a, b) => a.t - b.t);
  }
  function renderChangedNav() {
    if (!sceneLayout()) return;
    const hosts = [$('sceneChg'), $('sceneChgMenu')].filter(Boolean);
    if (!hosts.length) return;
    if (hosts.some((h) => !h.children.length)) renderChangedNav.key = '';
    const lines = changedLineRows();
    const pt = document.documentElement.lang.startsWith('pt');
    const t = sceneFilmView() ? filmTime() : audio.currentTime;
    let cur = -1;
    for (let i = 0; i < lines.length; i++) if (lines[i].t <= t + 0.08) cur = i;
    const key = `${lines.map((l) => l.x.id + ':' + l.t.toFixed(2)).join(',')}|${cur}|${pt}`;
    if (renderChangedNav.key === key) return;
    renderChangedNav.key = key;
    for (const h of hosts) {
      h.replaceChildren();
      if (!lines.length) { h.hidden = true; continue; }
      h.hidden = false; h.title = pt ? 'falas mudadas' : 'changed lines';
      const mk = (cls, text, title, fn) => { const b = el('button', `chgbtn ${cls}`, text); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.onclick = (e) => { e.stopPropagation(); fn(); }; return b; };
      const prev = mk('chgprev', '‹', pt ? 'mudança anterior' : 'previous change', () => jumpChanged(-1));
      const mid = mk('chgnow', cur >= 0 ? clock(lines[cur].t) : (pt ? `${lines.length} mudanças` : `${lines.length} changes`), pt ? 'mudança actual' : 'changed lines', () => { if (cur >= 0) gotoChanged(lines[cur].x); });
      const next = mk('chgnext', '›', pt ? 'próxima mudança' : 'next change', () => jumpChanged(1));
      h.append(prev, mid);
      if (cur >= 0) h.append(el('span', 'chgcount', `${cur + 1}/${lines.length}`));
      h.append(next);
    }
  }
  function gotoChanged(x, keepPlaying) {
    if (!x) return;
    const was = keepPlaying != null ? keepPlaying : (sceneFilmView() ? filmPlaying() : !audio.paused);
    const t = Number.isFinite(x.t0) ? x.t0 : 0;
    if (sceneFilmView()) {
      filmSeek(t, true);
      openLine(x, { keep: true });
      if (was) { const v = filmVideo(); if (v) { v.play().catch(() => {}); tickFilm(); } }
    } else {
      pin = null; audio.pause(); audio.currentTime = Math.max(0, Math.min(total() - 0.001, t)); tick(); schedulePrefetch(true);
      openLine(x, { keep: true });
      if (was) play();
    }
    const cell = data.shots.find((sh) => (sh.lines || []).map(String).includes(String(x.id)));
    if (cell) {
      const row = sceneRows.get(String(cell.id));
      if (row) { listFollowPausedUntil = 0; followSceneRow(String(cell.id), true); }
    }
    renderChangedNav();
  }
  function jumpChanged(dir) {
    const lines = changedLineRows(); if (!lines.length) return;
    const t = sceneFilmView() ? filmTime() : audio.currentTime;
    const hit = dir > 0 ? lines.find((l) => l.t > t + 0.05) : [...lines].reverse().find((l) => l.t < t - 0.05);
    if (!hit) return;
    const was = sceneFilmView() ? filmPlaying() : !audio.paused;
    gotoChanged(hit.x, was);
  }
  function sceneDot(n) {
    const d = el('span', 'bdot'); d.style.background = noteColour(n); d.title = `${n.author || ''}: ${short(n.text || '', 5)}`;
    d.onclick = (e) => { e.stopPropagation(); if (getSelection()?.toString()) return; openNote(n); };
    return d;
  }
  function sceneLineEl(x, a, idx) {
    const d = el('div', `bsline sl ${x.kind || ''}${openId === x.id ? ' opened' : ''}`);
    d.dataset.id = x.id;
    const who = newSpeaker(x, idx); if (who) d.append(el('span', 'swho', who));
    const isChanged = data.scene?.news.includes(String(x.id)) && !verdicts[x.id]?.verdict && x.kind !== 'cut';
    if (x.kind === 'pause') d.append(el('span', 'bspause', `${W.pause} ${Math.round((+x.secs || 1.5) * 10) / 10} s`));
    else if (x.kind === 'cut') d.append(el('del', 'gone', oldWords(x)));
    else if (isChanged) { const p = el('p', 'words'); p.textContent = nowText(x); languageMark(p, x); d.append(p); }
    else d.append(words(x));
    if (isChanged) {
      const mk = el('button', 'chgmark', '•'); mk.type = 'button'; mk.title = document.documentElement.lang.startsWith('pt') ? 'fala mudada: ver antes e agora' : 'changed line: see before and now';
      mk.setAttribute('aria-label', mk.title);
      mk.onclick = (e) => {
        e.stopPropagation();
        const had = d.querySelector('.chgdiff');
        if (had) { had.remove(); return; }
        const oldText = x.parts?.filter((p) => p[0] === '-').map((p) => p[1]).join(' ') || (x.earlier?.at(-1)?.was ?? '');
        const box = el('div', 'chgdiff');
        const pt = document.documentElement.lang.startsWith('pt');
        const line = (lab, txt) => { const q = el('p'); q.append(el('b', null, lab), ' ', txt); return q; };
        if (oldText) box.append(line(pt ? 'antes' : 'before', oldText));
        box.append(line(pt ? 'agora' : 'now', nowText(x)));
        if (x.why) box.append(el('p', 'whyline', x.why));
        d.append(box);
      };
      d.append(mk); d.classList.add('news');
    }
    const msgs = talk(x);
    if (msgs.length) { const dots = el('span', 'bsdots'); for (const n of msgs.slice(-4)) dots.append(sceneDot(n)); d.append(dots); }
    if (own[x.id]?.own || own[x.id]?.say_as) d.classList.add('pending');
    d.onclick = (e) => { e.stopPropagation(); if (getSelection()?.toString()) return; cursor = idx; openLine(x, { scroll: true }); };
    return d;
  }
  function sceneShotRow(a, idx, lineStart, lineIndex) {
    const s = a.s, row = el('div', `bsrow${s.gap ? ' gap' : ''}`); row.dataset.shot = s.id;
    const head = el('div', 'bsrow-h');
    head.append(el('span', 'bsnum', String(numOf(s.id) ?? s.num ?? (idx + 1))));
    const secs = Math.round((+s.secs || (a.end - a.t)) * 10) / 10; head.append(el('span', 'bssecs', `${secs.toFixed(1)} s`));
    const pic = pics.find((p) => p.shot === s);
    const shotMsgs = pic ? talk(pic) : [];
    if (shotMsgs.length) { const dots = el('span', 'bsdots'); for (const n of shotMsgs.slice(-3)) dots.append(sceneDot(n)); head.append(dots); }
    const box = el('div', 'bspic');
    if (s.gap || !(s.images || []).length) { box.classList.add('gap'); box.textContent = s.gap ? W.noPicture : W.noPicture; }
    else {
      const tok = (s.cleans?.length ? s.cleans[0] : '') || s.images[0];
      const im = new Image(); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.src = previewUrl(tok); box.append(im);
    }
    const linesEl = el('div', 'bslines');
    const list = (s.lines || []).map(lineOf).filter((x) => x && (!lineStart || lineStart.get(String(x.id)) === String(s.id)))
      .sort((x, y) => (lineIndex?.get(String(x.id)) ?? 1e9) - (lineIndex?.get(String(y.id)) ?? 1e9));
    if (!list.length) { if (!s.gap) linesEl.append(el('p', 'nowords', W.noWords(secs))); }
    else list.forEach((x, i) => linesEl.append(sceneLineEl(x, a, i)));
    row.append(head, box, linesEl);
    row.onclick = (e) => {
      if (e.target.closest('.bsline,button,a')) return;
      if (getSelection()?.toString()) return;
      if (sceneFilmView()) {
        const fr = filmRows.find((r) => r.cellId === String(s.id));
        if (fr) filmSeek(fr.start, true);
        if (pic) openLine(pic, { keep: true }); else if (list[0]) openLine(list[0], { keep: true });
        listFollowPausedUntil = 0; lastSceneShot = ''; tickFilm(); return;
      }
      audio.pause(); seek(Math.min(Math.max(0, total() - 0.001), a.t + 0.001));
      if (pic) openLine(pic, { keep: true }); else if (list[0]) openLine(list[0], { keep: true });
      listFollowPausedUntil = 0; lastSceneShot = String(s.id); updateSceneActive(true);
    };
    return row;
  }
  function filmVideo() { return $('bFilm'); }
  function filmDur() {
    const v = filmVideo();
    if (v && isFinite(v.duration) && v.duration > 0) return v.duration;
    const fs = filmData?.shots || [];
    if (fs.length) return (+fs[fs.length - 1][0] || 0) + 4;
    return 0;
  }
  function filmTime() { const v = filmVideo(); return v ? (v.currentTime || 0) : 0; }
  function filmPlaying() { const v = filmVideo(); return !!v && !v.paused && !v.ended; }
  function buildFilmRows() {
    filmRows = [];
    const fs = filmData?.shots || [];
    if (!fs.length) return;
    const rows = shotsAt(board);
    const norm = (x) => String(x || '').split(' · ')[0].trim().toLowerCase();
    rows.forEach((a, i) => {
      const title = norm(a.s.title || a.s.name || '');
      let idx = fs.findIndex(([t, n]) => norm(n) === title);
      let approx = false;
      if (idx < 0 && fs.length === rows.length) { idx = i; approx = true; }
      if (idx < 0) {
        const target = (total() ? a.t / total() : i / Math.max(1, rows.length)) * (filmDur() || 1);
        idx = fs.reduce((best, f, j) => Math.abs(f[0] - target) < Math.abs(fs[best][0] - target) ? j : best, 0);
        approx = true;
      }
      const start = +fs[idx][0], end = idx + 1 < fs.length ? +fs[idx + 1][0] : (filmDur() || start + (+a.s.secs || 3));
      filmRows.push({ cellId: String(a.s.id), start, end, approx, filmIdx: idx });
    });
    filmRows.sort((a, b) => a.start - b.start);
    for (const fr of filmRows) {
      const el_ = sceneRows.get(fr.cellId);
      if (el_) { el_.classList.toggle('approx', fr.approx); if (fr.approx) el_.title = 'nearest film shot'; }
    }
  }
  function filmRowAt(t) {
    let cur = null;
    for (const r of filmRows) if (r.start <= t + 0.03) cur = r;
    return cur || filmRows[0] || null;
  }
  function updateFilmActive(force = false) {
    if (!sceneFilmView() || !sceneRows.size) return;
    const row = filmRowAt(filmTime());
    if (!row) return;
    const sid = row.cellId;
    if (force || sid !== lastSceneShot) {
      lastSceneShot = sid;
      for (const [id, el_] of sceneRows) el_.classList.toggle('on', id === sid);
    }
    if (force || filmPlaying()) { if (performance.now() >= listFollowPausedUntil) followSceneRow(sid); }
  }
  function tickFilm() {
    if (!data || !sceneFilmView()) return;
    const v = filmVideo(); if (!v) return;
    const t = filmTime(), dur = filmDur() || total();
    const row = filmRowAt(t);
    if (row) { const aa = shotsAt(board).find((x) => String(x.s.id) === row.cellId); if (aa) shownNow = { s: aa.s, t: aa.t, end: aa.end }; }
    const playing = filmPlaying();
    const bp = $('bPlay'); if (bp) { bp.classList.toggle('playing', playing); bp.setAttribute('aria-pressed', playing); }
    const bt = $('bTimeNow'); if (bt) bt.replaceChildren(clock(t), el('span', 'of', ` / ${clock(dur)}`));
    $('scriptView').classList.toggle('bstopped', !playing);
    const bs = $('bSpeed'); if (bs) bs.value = String(v.playbackRate || 1);
    updateFilmActive(); renderChangedNav();
    if (server().playAllActive?.()) { const left = dur - t; if (left >= 0 && left < Math.min(20, Math.max(5, dur * 0.25))) server().prefetchNext?.(); }
    drawBar();
    cancelAnimationFrame(frame);
    if (playing) frame = requestAnimationFrame(tickFilm);
  }
  function filmSeek(t, pause = false) {
    const v = filmVideo(); if (!v) return;
    const dur = filmDur();
    try { v.currentTime = Math.max(0, Math.min(Math.max(0, dur - 0.01), t)); } catch {}
    if (pause && !v.paused) v.pause();
    lastSceneShot = ''; tickFilm();
  }
  function filmJump(dir) {
    const t = filmTime(), marks = filmNoteMarks().map((m) => m.t).filter((x) => dir > 0 ? x > t + 0.15 : x < t - 0.15).sort((a, b) => a - b);
    const t2 = dir > 0 ? marks[0] : marks.at(-1);
    if (t2 != null) { filmSeek(t2); return; }
    const rows = filmRows.slice().sort((a, b) => a.start - b.start);
    const next = dir > 0 ? rows.find((r) => r.start > t + 0.05) : [...rows].reverse().find((r) => r.start < t - 0.05);
    if (next) filmSeek(next.start);
  }
  function filmNoteMarks() {
    if (!sceneFilmView() || !filmRows.length) return [];
    const rows = shotsAt(board), out = [];
    for (const m of sceneNoteMarks()) {
      const a = rows.find((x) => m.t >= x.t - 0.01 && m.t < x.end + 0.01) || rows.at(-1);
      const fr = a && filmRows.find((r) => r.cellId === String(a.s.id));
      if (!fr || !a) continue;
      const frac = Math.max(0, Math.min(1, (m.t - a.t) / Math.max(0.01, a.end - a.t)));
      out.push({ ...m, t: fr.start + frac * (fr.end - fr.start) });
    }
    return out;
  }
  function renderScenePage() {
    const whole = total(), s = data.scene, head = $('bListHead'), rowsEl = $('bListRows');
    $('scriptView').classList.toggle('filmview', sceneFilmView());
    $('bBar').hidden = false; $('bQuiet').hidden = sceneFilmView(); $('bList').hidden = false;
    $('bAsk').replaceChildren();
    if (head) {
      head.replaceChildren();
      head.append(el('span', null, s.shots ? W.sceneSum(s.shots, s.drawn, s.lines) : W.noPictures(s.lines)));
      const changedCount = changedLineRows().length;
      if (changedCount) {
        const pt = document.documentElement.lang.startsWith('pt');
        head.append(el('span', 'nws', pt ? `${changedCount} ${changedCount === 1 ? 'fala mudada' : 'falas mudadas'} nesta cena` : `${changedCount} line${changedCount === 1 ? '' : 's'} changed in this scene`));
      }
      if (data.translation && !sceneFilmView()) {
        const said = data.lines.filter((x) => x.kind === 'say');
        const have = said.filter((x) => x.translation !== 'missing').length;
        if (have < said.length) {
          const cov = el('span', 'langcov', W.linesWithEnglish(have, said.length));
          cov.title = W.coverageHint;
          head.append(cov);
        }
      }
      if (boards().length > 1) {
        const tabs = el('div', 'bsboardtabs');
        for (const b of boards()) {
          const k = button(`btn small${b.id === board ? ' on' : ''}`, `${b.id} · ${b.title}`, () => setBoard(b.id));
          k.setAttribute('aria-pressed', b.id === board); k.onclick = (e) => { e.stopPropagation(); setBoard(b.id); }; tabs.append(k);
        }
        head.append(tabs);
      }
    }
    const rows = shotsAt(board);
    const lineIndex = new Map(data.lines.map((x, i) => [String(x.id), i]));
    const lineStart = new Map();
    for (const a of rows) for (const id of a.s.lines || []) if (!lineStart.has(String(id))) lineStart.set(String(id), String(a.s.id));
    sceneRows = new Map();
    if (rowsEl) rowsEl.replaceChildren(...rows.map((a, i) => { const r = sceneShotRow(a, i, lineStart, lineIndex); sceneRows.set(String(a.s.id), r); return r; }));
    if (sceneFilmView()) buildFilmRows();
    $('sAsk').replaceChildren();
    for (const item of [data.see, data.replaces?.tracks, data.replaces?.board].filter((i) => i && server().has(i))) {
      const k = button('see-item', W.oldNotes(server().titleOf(item), server().notesOf(item)), () => { try { sessionStorage.setItem('retake-back', JSON.stringify({ hash: location.hash, line: null, item })); } catch {} location.hash = `#/${item}`; });
      $('sAsk').append(k);
    }
    paintDirState(); screen();
    if (sceneFilmView()) {
      const v = filmVideo(); if (v) { v.muted = false; v.controls = false; v.playbackRate = +($('bSpeed')?.value || 1); }
      lastSceneShot = ''; light(); tickFilm(); return;
    }
    const bt = $('bTimeNow'); if (bt) bt.replaceChildren(clock(audio.currentTime), el('span', 'of', ` / ${clock(whole)}`));
    const bp = $('bPlay'); if (bp) { bp.classList.toggle('playing', !audio.paused); bp.setAttribute('aria-pressed', !audio.paused); }
    $('scriptView').classList.toggle('bstopped', audio.paused);
    const bs = $('bSpeed'), ss = $('sSpeed'); if (bs && ss) bs.value = ss.value;
    light(); drawBar(); updateSceneActive(true); renderChangedNav();
  }
  function updateSceneActive(force = false) {
    if (!sceneLayout() || !sceneRows.size) return;
    const now = (boarded() ? shotNow(audio.currentTime) : null) || shownNow;
    const sid = String(now?.s?.id || '');
    if (!sid) return;
    if (!force && sid === lastSceneShot) return;
    lastSceneShot = sid;
    for (const [id, row] of sceneRows) row.classList.toggle('on', id === sid);
    if (force || performance.now() >= listFollowPausedUntil) followSceneRow(sid);
  }
  function followSceneRow(sid, force = false) {
    if (!sceneLayout() || !sid) return;
    const nowMs = performance.now();
    if (!force && nowMs < listFollowPausedUntil) return;
    if (!force && nowMs - lastFollowScrollAt < 350) return;
    const row = sceneRows.get(String(sid)), stick = $('bStick'), box = stick?.parentElement;
    if (!row || !box || !stick) return;
    const br = box.getBoundingClientRect(), sr = stick.getBoundingClientRect(), rr = row.getBoundingClientRect();
    if (rr.height <= 0) return;
    const top = Math.max(br.top, sr.bottom) + 6, bottom = br.bottom - 10;
    if (rr.top < top) { lastFollowScrollAt = nowMs; programmaticScrollAt = nowMs + 450; box.scrollBy({ top: rr.top - top, behavior: 'smooth' }); }
    else if (rr.bottom > bottom) { lastFollowScrollAt = nowMs; programmaticScrollAt = nowMs + 450; box.scrollBy({ top: rr.bottom - bottom, behavior: 'smooth' }); }
  }
  function drawBar() {
    const c = $('bWave'); if (!c || !data) return;
    const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    const filmMode = sceneFilmView();
    const d = filmMode ? (filmDur() || total()) : total();
    if (!w || !h || !d) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const cs = getComputedStyle(document.documentElement), v = (n) => cs.getPropertyValue(n).trim(), ink = v('--text'), fill = v('--fill'), muted = v('--muted'), acc = v('--accent');
    const PAD = 6, X = (t) => PAD + (Math.max(0, Math.min(d, t)) / d) * (w - 2 * PAD);
    const head = filmMode ? filmTime() : audio.currentTime, px = X(head);
    g.fillStyle = muted; g.globalAlpha = .45;
    if (filmMode) { for (const r of filmRows) g.fillRect(Math.round(X(r.start)), 0, 1, 5); }
    else if (boarded()) { for (const a of shotsAt(board)) g.fillRect(Math.round(X(a.t)), 0, 1, 5); }
    g.globalAlpha = 1;
    const mid = h / 2, amp = Math.max(10, h / 2 - 2);
    const bar = (x, val) => { const a = Math.max(1, Math.min(1, val) * amp); g.fillStyle = ink; g.globalAlpha = x <= px ? .95 : .26; g.fillRect(x, mid - a, 1.5, a * 2); };
    if (filmMode) {
      const pk = filmWave?.peaks || [], rate = filmWave?.rate || 20;
      if (pk.length) {
        let mx = 0; for (const p of pk) if (p > mx) mx = p; if (mx <= 0) mx = 1;
        for (let x = Math.floor(PAD); x < w - PAD; x += 2) {
          const ta = (x - PAD) / (w - 2 * PAD) * d, tb = (x + 2 - PAD) / (w - 2 * PAD) * d;
          const k0 = Math.max(0, Math.floor(ta * rate)), k1 = Math.min(pk.length, Math.max(k0 + 1, Math.ceil(tb * rate)));
          let p = 0; for (let k = k0; k < k1; k++) p = Math.max(p, pk[k] || 0);
          bar(x, p / mx);
        }
      }
    } else if (audio === live) {
      let pmax = 0;
      for (const s of live.segs) if (s.say && s.peaks) for (const p of s.peaks) if (p > pmax) pmax = p;
      if (pmax <= 0) pmax = 1;
      for (const s of live.segs) {
        if (!s.say) continue;
        const x0 = X(s.t0), x1 = X(s.t0 + s.dur); if (x1 < PAD || x0 > w - PAD) continue;
        if (!s.peaks) { g.fillStyle = fill; g.fillRect(Math.max(PAD, x0), mid - 1, Math.max(1, Math.min(w - PAD, x1) - Math.max(PAD, x0) - 1), 2); continue; }
        const xa = Math.max(PAD, Math.floor(x0)), xb = Math.min(w - PAD, x1);
        for (let x = xa; x < xb; x += 2) {
          const ta = (x - PAD) / (w - 2 * PAD) * d, tb = (x + 2 - PAD) / (w - 2 * PAD) * d;
          const k0 = Math.max(0, Math.floor(((ta - s.t0) / s.dur) * s.peaks.length)), k1 = Math.min(s.peaks.length, Math.max(k0 + 1, Math.ceil(((tb - s.t0) / s.dur) * s.peaks.length)));
          let p = 0; for (let k = k0; k < k1; k++) p = Math.max(p, s.peaks[k]);
          bar(x, p / pmax);
        }
      }
    }
    g.globalAlpha = 1;
    barMarks = [];
    const marks = filmMode ? filmNoteMarks() : (sceneLayout() ? sceneNoteMarks() : []);
    for (const m of marks) {
      const x = X(m.t), y = 7; if (x < PAD - 6 || x > w - PAD + 6) continue;
      const col = noteColour(m.n), full = m.n.status === 'open' || m.n.status === 'still_there';
      g.globalAlpha = m.gone ? .5 : 1;
      g.beginPath(); g.arc(x, y, openId != null && home(m.n)?.id === openId ? 4.5 : 3.5, 0, Math.PI * 2); g.lineWidth = 1.4;
      if (full) { g.fillStyle = col; g.fill(); } else { g.strokeStyle = col; g.stroke(); }
      g.globalAlpha = 1;
      barMarks.push({ x, y, n: m.n, t: m.t });
    }
    g.fillStyle = acc; g.fillRect(px - 1, 0, 2, h);
    g.beginPath(); g.moveTo(px - 5, 0); g.lineTo(px + 5, 0); g.lineTo(px + 5, 5); g.lineTo(px, 10); g.lineTo(px - 5, 5); g.closePath(); g.fill();
  }
  function wireSceneBar() {
    if (barWired) return; barWired = true;
    const toggleAll = () => {
      if (sceneFilmView()) {
        const v = filmVideo(); if (!v) return;
        if (v.paused) v.play().catch(() => {}); else v.pause();
        tickFilm(); return;
      }
      if (!data || switchingLanguage || (data.translation && !voice)) return; stopAt = null; tried(); shut(); toggle();
    };
    if ($('bPlay')) { $('bPlay').onclick = toggleAll; $('bPlay').title = W.play; $('bPlay').setAttribute('aria-label', W.play); }
    if ($('bSpeed')) $('bSpeed').onchange = (e) => {
      const v = e.target.value;
      if (sceneFilmView()) { const f = filmVideo(); if (f) f.playbackRate = +v; return; }
      if ($('sSpeed')) $('sSpeed').value = v; recorded.playbackRate = live.playbackRate = live.el.playbackRate = side.playbackRate = +v;
    };
    if ($('bPrevCh')) { $('bPrevCh').onclick = () => jump(-1); $('bPrevCh').title = W.prev; $('bPrevCh').setAttribute('aria-label', W.prev); }
    if ($('bNextCh')) { $('bNextCh').onclick = () => jump(1); $('bNextCh').title = W.next; $('bNextCh').setAttribute('aria-label', W.next); }
    if ($('bQuiet')) $('bQuiet').onclick = () => {
      const p = $('bQuietPanel'); if (!p) return;
      const s = shownNow?.s || (boarded() ? shotNow(audio.currentTime)?.s : null);
      p.hidden = !p.hidden; if (!p.hidden) renderQuietPanel(s);
    };
    const c = $('bWave');
    if (c) {
      const local = (e) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      const barDur = () => sceneFilmView() ? (filmDur() || total()) : total();
      const timeAt = (x) => { const w = c.clientWidth, PAD = 6, d = barDur(); return Math.max(0, Math.min(d, ((x - PAD) / Math.max(1, w - 2 * PAD)) * d)); };
      const markAt = (e) => { const { x, y } = local(e); return barMarks.map((m) => ({ ...m, dx: Math.abs(m.x - x), dy: Math.abs(m.y - y) })).filter((m) => m.dx < 10 && m.dy < 12).sort((a, b) => a.dx - b.dx)[0] || null; };
      let wasPlaying = false;
      c.addEventListener('pointerdown', (e) => {
        if (!data || !barDur()) return;
        c.setPointerCapture(e.pointerId);
        const filmMode = sceneFilmView();
        wasPlaying = filmMode ? filmPlaying() : !audio.paused;
        const { x } = local(e); barDown = { x, t: timeAt(x), mark: markAt(e), moved: false };
        if (filmMode) {
          const v = filmVideo(); if (v && !v.paused) v.pause();
          shut(); cursor = -1; current = -1; listFollowPausedUntil = 0;
          if (!barDown.mark) filmSeek(barDown.t, true);
        } else {
          audio.pause(); hush(); scrubHush(); shut(); cursor = -1; current = -1; listFollowPausedUntil = 0;
          if (!barDown.mark) { seek(barDown.t); scrubHear(barDown.t); }
        }
      });
      c.addEventListener('pointermove', (e) => {
        if (!barDown) return; const { x } = local(e);
        if (Math.abs(x - barDown.x) > 4) barDown.moved = true;
        if (barDown.moved) {
          barDown.mark = null;
          if (sceneFilmView()) filmSeek(timeAt(x), true);
          else { seek(timeAt(x)); scrubHear(timeAt(x)); }
        }
      });
      const up = () => {
        if (!barDown) return; const d = barDown; barDown = null; scrubHush();
        if (!d.moved && d.mark) openNote(d.mark.n);
        else if (wasPlaying) {
          if (sceneFilmView()) { const v = filmVideo(); if (v) { v.play().catch(() => {}); tickFilm(); } }
          else play();
        }
        wasPlaying = false;
      };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', () => { barDown = null; scrubHush(); wasPlaying = false; });
    }
    const bv = document.querySelector('#scriptView .bview');
    if (bv) {
      const pause = () => { if (sceneLayout()) listFollowPausedUntil = performance.now() + 5000; };
      bv.addEventListener('wheel', pause, { passive: true });
      bv.addEventListener('touchmove', pause, { passive: true });
      bv.addEventListener('scroll', () => { if (sceneLayout() && performance.now() > programmaticScrollAt) listFollowPausedUntil = performance.now() + 5000; }, { passive: true });
    }
    if (window.ResizeObserver) new ResizeObserver(() => { if (sceneLayout()) drawBar(); }).observe($('bWave'));
  }

  function renderBoard() {
    if (!data || !boarded()) return;
    if (sceneLayout()) return renderScenePage();
    const whole = total(), pct = (t) => `${(t / whole) * 100}%`, mine = shotsAt();
    const strips = boards().flatMap((b) => {
      const strip = el('div', `bshots${b.id === board ? ' on' : ''}`); strip.dataset.board = b.id;
      strip.append(...shotsAt(b.id).map((a) => {
        const x = pics.find((p) => p.shot === a.s), k = el('button', 'bshot'); if (x) x.t0 = a.t;      // lengths change as voices are made
        if (a.s.gap) {      // not drawn yet: an empty place as long as its words
          const n = (a.s.lines || []).filter((i) => lineOf(i)?.kind === 'say').length, label = W.notDrawn(Math.round(a.end - a.t), n);
          k.className = 'bshot gap'; k.dataset.shot = a.s.id; k.style.left = pct(a.t); k.style.width = pct(a.end - a.t); k.append(el('span', null, label)); k.title = label; k.setAttribute('aria-label', label);
          k.onclick = (e) => { e.stopPropagation(); setBoard(b.id); audio.pause(); seek(a.t + 0.01); }; return k;
        } k.dataset.shot = a.s.id; k.style.left = pct(a.t); k.style.width = pct(a.end - a.t);
        k.title = `${shotName([a.s.id])} · ${a.s.title || ''} · ${a.s.secs} s`; k.setAttribute('aria-label', k.title);
        // the same picture at the same time as on the board that plays: quiet, so the eye goes to what differs
        if (b.id !== board && mine.some((m) => m.t < a.end && a.t < m.end && String(m.s.images) === String(a.s.images))) k.classList.add('same');
        const im = el('img'); im.loading = 'lazy'; im.decoding = 'async'; im.src = previewUrl((a.s.images || [])[0]); im.alt = ''; k.append(im, el('b', null, numOf(a.s.id) ?? (b.id ? String(a.s.id).slice(b.id.length + 1) : `${a.s.id}`)), el('small', null, `${a.s.secs} s`));
        if (talk(x).length) k.append(el('i', 'dot'));
        k.onclick = (e) => { e.stopPropagation(); setBoard(b.id); audio.pause(); seek(a.t + 0.01); openLine(x); }; k.onpointerenter = () => point(x); k.onpointerleave = () => point(null); return k;
      }));
      strip.onclick = () => setBoard(b.id);      // press a row: that one plays; the time stays
      const last = shotsAt(b.id).at(-1);
      if (last && !data.scene && whole - last.end > 0.05) {      // words or a pause run past the last picture: it is held, and can be gone to
        const pic = pics.find((p) => p.shot === last.s), k = el('button', 'bhold'); k.style.left = pct(last.end); k.style.width = pct(whole - last.end);
        const im = el('img'); im.loading = 'lazy'; im.decoding = 'async'; im.src = previewUrl((last.s.images || []).at(-1)); im.alt = ''; k.append(im, el('small', null, W.held((whole - last.end).toFixed(1))));
        k.title = `${shotName([last.s.id])} · ${W.held((whole - last.end).toFixed(1))}`; k.setAttribute('aria-label', k.title); k.dataset.shot = last.s.id;
        k.onclick = (e) => { e.stopPropagation(); const r = k.getBoundingClientRect(), at = last.end + Math.max(0.05, ((e.clientX - r.left) / r.width) * (whole - last.end)); setBoard(b.id); audio.pause(); openLine(pic); seek(Math.min(at, whole - 0.05)); };
        strip.append(k);
      }
      if (!b.id) return [strip];
      const name = button(`bname${b.id === board ? ' on' : ''}`, `${b.id} · ${b.title}`, () => setBoard(b.id)); name.setAttribute('aria-pressed', b.id === board);
      return [name, strip];
    });
    const rowsEl = tracks().map((t) => {
      const row_ = el('div', `btrack${t.id === track ? ' on' : ''}`); row_.dataset.track = t.id;
      for (const r of timing(t.id)) {
        if (r.x.kind !== 'say' && r.x.kind !== 'pause') continue;
        const b = el('button', `bline${r.x.kind === 'pause' ? ' bpause' : ''}${openId === r.x.id ? ' opened' : ''}${r.start / whole > 0.8 ? ' late' : r.start / whole < 0.12 ? ' early' : ''}`); b.style.left = pct(r.start); b.style.width = pct(r.dur);
        if (data.scene) { if (data.scene.news.includes(String(r.x.id)) && !verdicts[r.x.id]?.verdict) b.classList.add('news'); if (own[r.x.id]?.own || own[r.x.id]?.say_as) b.classList.add('pending'); }
        b.dataset.of = r.x.of ?? r.x.id; b.dataset.shots = (r.x.shots || []).join(' '); b.dataset.track = t.id; b.dataset.start = r.start; b.dataset.end = r.end;
        const words_ = r.x.kind === 'pause' ? `${W.pause} ${Math.round(r.dur * 10) / 10} s` : nowText(r.x);
        const snippet = el('span', null, words_), notice = languageNotice(r.x);
        if (r.x.translation === 'missing' && r.x.kind !== 'pause') snippet.lang = 'vi';
        b.title = notice ? `${words_} · ${notice}` : words_;
        if (notice) {
          b.setAttribute('aria-label', b.title);
          b.append(el('small', 'langmark', notice));
        }
        b.append(snippet);
        if (r.over) b.append(el('small', 'over', `+${r.over.toFixed(1)} s`));
        if (talk(r.x).length) b.append(el('i', 'dot'));
        b.onclick = (e) => { e.stopPropagation(); if (t.id !== track) useTrack(t.id, r.start); openLine(r.x); if (r.x.kind === 'pause') showPause(r.x); }; b.onpointerenter = () => point(r.x); b.onpointerleave = () => point(null);
        row_.append(b);
        if (audio === live && r.x.kind === 'say' && holds(r.x) === r.x) {      // the silence before the line, at its left edge (unless a pause line stands there)
          const set = own[r.x.id]?.pause_before, gap = button(`bgap${set != null ? ' set' : ''}`, set != null ? `${set} s` : '‖', () => showPause(r.x));
          gap.style.left = pct(r.start); gap.title = `${W.pause} ${Math.max(0, r.silence).toFixed(1)} s`; gap.setAttribute('aria-label', gap.title); row_.append(gap);
        }
        if (pauseAt === r.x.id) {
          const pick = pausePicker(r.x), at = r.start / whole; pick.style.left = at < 0.25 ? '0' : at > 0.75 ? 'auto' : `${at * 100}%`; pick.style.right = at > 0.75 ? '0' : 'auto';
          if (at >= 0.25 && at <= 0.75) pick.style.transform = 'translateX(-50%)';
          row_.append(pick);
        }
      }
      for (const x of data.scene ? data.lines.filter((y) => y.kind === 'cut') : []) {      // a line that was taken out: a mark where it was
        const after = data.lines.slice(data.lines.indexOf(x) + 1), next = timing(t.id).find((r) => after.includes(r.x)), at = next ? next.start : whole;
        const k = button(`bcut${verdicts[x.id]?.verdict ? '' : ' news'}${openId === x.id ? ' opened' : ''}`, '✂', () => openLine(x));
        k.style.left = pct(at); k.title = `${W.vCut}: ${oldWords(x)}`; k.setAttribute('aria-label', k.title); row_.append(k);
      }
      row_.onclick = (e) => { const box = row_.getBoundingClientRect(), at = ((e.clientX - box.left) / box.width) * whole; shut(); if (t.id !== track) useTrack(t.id, at); else seek(at); play(); };
      if (t.title) row_.append(el('em', null, `${t.id} · ${t.title}`));
      return row_;
    });
    const head = el('i', 'bhead'); head.id = 'bHead';
    const scale = el('div', 'bscale'); scale.style.setProperty('--secs', whole); scale.append(...strips, ...rowsEl, ...mine.slice(1).map((a) => { const i = el('i', 'bsep'); i.style.left = pct(a.t); return i; }), head);
    const at = $('bTime').scrollLeft;
    if (data.scene) sceneScale(scale, whole, at); else { $('bTime').replaceChildren(scale); $('bTime').scrollLeft = at; }
    const under_ = scale.querySelector('.btrack')?.previousElementSibling; scale.querySelectorAll('.bsep').forEach((i) => (i.style.top = `${under_ ? under_.offsetTop + under_.offsetHeight : 58}px`));
    const qs = questions(); $('bAsk').replaceChildren(...(data.scene ? [sceneSum()] : []), ...qs.map(ask), ...(data.scene || server().rowOf(vid)?.discarded ? [] : [server().discarder(vid)]));
    $('sTime').replaceChildren(clock(audio.currentTime), el('span', 'of', ` / ${clock(whole)}`)); $('sTime').dataset.total = String(whole);
    narrowBlocks(); textRoom(); underKey = ''; light(); screen(); draw();
  }
  // ---------------------------------------------------------------- a whole scene: clear ends, its scale, how complete it is
  let fit = 'drawn', placed = null;
  function drawnSpan() {
    const d = boards().flatMap((b) => shotsAt(b.id)).filter((a) => !a.s.gap);
    return d.length ? [Math.min(...d.map((a) => a.t)), Math.max(...d.map((a) => a.end))] : [0, total()];
  }
  function sceneScale(scale, whole, keep) {
    const box = $('bTime'), [a, b] = drawnSpan(), wide = Math.max(200, box.clientWidth - 24);
    // the drawn part fills the width, but never so small that words can't be read; "whole scene" shows all of it
    const per = fit === 'whole' ? Math.max(1, wide - 2 * (wide < 700 ? 130 : 180)) / whole : Math.max(wide / Math.max(1, b - a), wide / whole, 40);
    scale.style.minWidth = '0'; scale.style.width = `${whole * per}px`; scale.style.flex = 'none';
    const edge = (side, words_, other, label) => { const d = el('div', `scedge ${side}`, words_); if (other) { const l = el('a', null, `${label}: ${other.name}`); l.href = `#/${other.id}`; d.append(l); } return d; };
    const first = edge('first', W.starts(data.scene.id), data.scene.prev, W.beforeIt);
    box.classList.add('scened'); box.replaceChildren(first, scale, edge('last', W.ends(data.scene.id), data.scene.next, W.nextOne));
    if (placed !== `${id}|${fit}` && box.clientWidth) {      // opens on the drawn part, or where they last were
      placed = `${id}|${fit}`; const t = audio.currentTime;
      box.scrollLeft = fit === 'whole' ? 0 : scale.offsetLeft + (t > 0.5 ? t : a) * per - (t > 0.5 ? wide / 3 : 12);
    } else box.scrollLeft = keep;
  }
  function sceneSum() {
    const s = data.scene, out = el('div', 'scsum'), left = s.news.filter((i) => !verdicts[i]?.verdict).length;
    out.append(el('span', null, s.shots ? W.sceneSum(s.shots, s.drawn, s.lines) : W.noPictures(s.lines)));
    const all = window.SCENE.news(s.id) + left;      // this scene's count is the fresher one
    if (left || all) out.append(el('b', 'nws', W.newsLeft(left, Math.max(all, left))));
    const k = button('btn small', fit === 'whole' ? W.drawnPart : W.wholeScene, () => { fit = fit === 'whole' ? 'drawn' : 'whole'; renderBoard(); });
    out.append(k);
    return out;
  }
  let ruler = null;
  function narrowBlocks() {
    ruler ||= el('canvas').getContext('2d');
    $('bTime').querySelectorAll('.bline').forEach((b) => {
      const span = b.querySelector('span'); ruler.font = getComputedStyle(span).font;
      const longest = Math.max(...span.textContent.split(/\s+/).map((w) => ruler.measureText(w).width));
      b.classList.toggle('bare', longest > b.clientWidth - 12);
    });
  }
  // 3. the words under the rows are always whole: room for the longest shot, so nothing jumps either
  function textRoom() {
    const box = $('bText'); box.style.height = 'auto';
    let most = 0; const all = shotsAt().map((a) => String(a.s.id));
    for (const x of data.lines) { const ids = (x.shots || []).map(String).filter(onBoard); if (ids.length > 1) { underKey = ''; under(ids); most = Math.max(most, box.scrollHeight); } }
    for (const id of all) { underKey = ''; under([id]); most = Math.max(most, box.scrollHeight); }
    box.style.height = `${most}px`;
  }
  // drawing on the picture, as on a film: the note goes to the shot on screen
  function tools() {
    wireDir(); paintDirState();
    const tc = $('toolcol'), stick = $('bStick');
    if (tc) {
      if (stick && tc.parentElement !== stick) stick.insertBefore(tc, $('bQuiet'));
      tc.hidden = false;
      if (tc.dataset.mode !== 'scene') {
        window.RETAKE_TOOLS.build(tc, {
          pt: PT, active: () => tool, color: () => color,
          onTool: (t) => { tool = t; }, onColor: (c) => { color = c; }, onUndo: () => { strokes.pop(); ink(); },
        });
        tc.dataset.mode = 'scene';
      }
      tc._sync?.();
    }
    const c = $('bDraw'), at = (e) => { const r = c.getBoundingClientRect(); return [+Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)).toFixed(4), +Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)).toFixed(4)]; };
    c.onpointerdown = (e) => {
      audio.pause(); if (sceneFilmView()) { const v = filmVideo(); if (v && !v.paused) v.pause(); }
      ensureFullCurrent(); const shot = stageKey.split('|')[0], x = pics.find((p) => String(p.shot.id) === shot);
      if (x && openId !== x.id) { const keep = audio.currentTime; openLine(x); seek(keep); }
      c.setPointerCapture(e.pointerId); const p = at(e); drawing = tool === 'pen' ? { type: 'pen', color, pts: [p] } : { type: tool, color, a: p, b: p };
    };
    c.onpointermove = (e) => { if (!drawing) return; if (drawing.pts) drawing.pts.push(at(e)); else drawing.b = at(e); ink(); };
    c.onpointerup = () => { if (drawing && (drawing.pts ? drawing.pts.length > 2 : Math.hypot(drawing.b[0] - drawing.a[0], drawing.b[1] - drawing.a[1]) > 0.015)) strokes.push(drawing); drawing = null; ink(); };
    $('bPic').onload = ink; new ResizeObserver(ink).observe($('bStage'));
    $('bStage').ondblclick = (e) => {
      if (!boarded() || !audio.paused || !shownToken || !shownNow) return;
      e.preventDefault();
      ensureFullCurrent().then(() => server().big({ kind: 'picture' }, fullShotUrl(shownToken))).catch(() => {});
    };
  }

  // ---------------------------------------------------------------- directing notes on the picture and the playing camera
  const DIR_KEYS = ['size', 'angle', 'lens', 'camera', 'moves', 'layers', 'staging', 'acting', 'into', 'why', 'rather'];
  const hasDir = (s) => !!s && DIR_KEYS.some((k) => s[k] != null && s[k] !== '' && !(Array.isArray(s[k]) && !s[k].length));
  function dirVisible() { return boarded() && !sceneFilmView() && dirOn && audio.paused && shownNow && hasDir(shownNow.s); }
  function toggleDir(force) {
    if (!boarded()) return;
    const next = force != null ? !!force : (audio.paused ? !dirOn : true);
    dirOn = next;
    if (dirOn && !audio.paused) audio.pause();
    paintDirState(); drawDir(); applyCamera(shownNow);
  }
  function paintDirState() {
    const b = $('bDirBtn'), q = $('bDirQ');
    if (!b || !q) return;
    b.hidden = q.hidden = !boarded();
    const on = boarded() && dirOn && audio.paused;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.textContent = W.dirNotes; b.title = `${W.dirNotes} (N)`;
    if (!on && $('bDirHelp')) $('bDirHelp').hidden = true;
  }
  function dirHelp() {
    const box = $('bDirHelp'); if (!box) return;
    if (!box.firstChild) {
      const h = el('h4', null, W.dirNotes), ul = el('ul');
      for (const [a, b] of W.dirHelp) { const li = el('li'); li.append(el('b', null, a), ` — ${b}`); ul.append(li); }
      box.append(h, ul);
    }
    box.hidden = !box.hidden;
  }
  function wireDir() {
    if (dirWired) return; dirWired = true;
    if ($('bDirBtn')) $('bDirBtn').onclick = () => toggleDir();
    if ($('bDirQ')) $('bDirQ').onclick = (e) => { e.stopPropagation(); dirHelp(); };
    if ($('bDirHelp')) $('bDirHelp').onclick = (e) => e.stopPropagation();
  }
  function resetCamera() {
    for (const id of ['bPic', 'bPicNext', 'bClip', 'bFilm', 'bDraw']) { const e = $(id); if (e) { e.style.transform = ''; e.style.transformOrigin = ''; } }
  }
  function applyCamera(now) {
    if (!boarded() || !now || !now.s) { resetCamera(); return; }
    const s = now.s, cam = s.camera;
    if (audio.paused || !cam || !cam.from || !cam.to || cam.move === 'hold') { resetCamera(); return; }
    const dur = Math.max(0.01, (cam.at?.[1] ?? (now.end - now.t)) - (cam.at?.[0] ?? 0));
    const local = (audio.currentTime - now.t) - (cam.at?.[0] ?? 0);
    let p = Math.max(0, Math.min(1, local / dur));
    if (cam.ease === 'in-out') p = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    const A = cam.from, B = cam.to, mix = (i) => (+A[i] || 0) + ((+B[i] || 0) - (+A[i] || 0)) * p;
    const x = mix(0), y = mix(1), w = Math.max(0.01, mix(2)), h = Math.max(0.01, mix(3));
    const tr = `translate(${(-x / w) * 100}%, ${(-y / h) * 100}%) scale(${1 / w}, ${1 / h})`;
    for (const id of ['bPic', 'bClip', 'bFilm', 'bDraw']) { const e = $(id); if (e) { e.style.transformOrigin = '0 0'; e.style.transform = tr; } }
  }
  function svgEl(tag, attrs = {}) { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; }
  function drawDir() {
    const svg = $('bDir'), txtBox = $('bDirText');
    if (!svg) return;
    svg.replaceChildren();
    const on = dirVisible();
    const s = shownNow?.s;
    const hasText = on && s && (s.staging || s.acting || s.into || s.why) && !sceneLayout();
    if (txtBox) {
      txtBox.replaceChildren();
      if (hasText) {
        const line = (label, text) => { if (!text) return; const p = el('p'); p.append(el('b', null, label), ` ${text}`); txtBox.append(p); };
        line(W.dirStaging, s.staging); line(W.dirActing, s.acting);
        if (s.into || s.why) { const p = el('p', 'extra'); p.textContent = [s.into, s.why].filter(Boolean).join(' · '); txtBox.append(p); }
        txtBox.hidden = false;
      } else txtBox.hidden = true;
    }
    if (!on || !s) { svg.style.display = 'none'; return; }
    const r = { x: 0, y: 0, w: $('bStage').clientWidth, h: $('bStage').clientHeight };
    if (!r.w || !r.h) { svg.style.display = 'none'; return; }
    svg.style.display = 'block'; svg.setAttribute('viewBox', `0 0 ${r.w} ${r.h}`);
    const P = (x, y) => [r.x + (+x || 0) * r.w, r.y + (+y || 0) * r.h];
    const fs = Math.max(10, Math.min(15, Math.min(r.w, r.h) * 0.026));
    const chip = (x, y, text, color = '#fff', bg = 'rgba(18,18,20,.82)', align = 'left', parent = svg) => {
      const pad = fs * 0.5, w = text.length * fs * 0.56 + pad * 2, h = fs * 1.55;
      let px = x, py = y;
      if (align === 'right') px -= w; else if (align === 'center') px -= w / 2;
      px = Math.max(r.x + 4, Math.min(r.x + r.w - w - 4, px));
      py = Math.max(r.y + 4, Math.min(r.y + r.h - h - 4, py));
      parent.append(svgEl('rect', { x: px, y: py, width: w, height: h, rx: 4, fill: bg }));
      const t = svgEl('text', { x: px + pad, y: py + h * 0.7, fill: color, 'font-size': fs, 'font-family': 'system-ui, sans-serif', 'font-weight': 600 });
      t.textContent = text; parent.append(t); return [px, py, w, h];
    };
    const head = (x1, y1, x2, y2, color, width = 2.6, dash = '', parent = svg, hl = Math.max(9, fs * 0.65)) => {
      if (Math.hypot(x2 - x1, y2 - y1) < 2) return;
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const bx = x2 - Math.cos(ang) * hl, by = y2 - Math.sin(ang) * hl;
      const line = (col, w) => svgEl('line', { x1, y1, x2: bx, y2: by, stroke: col, 'stroke-width': w, 'stroke-linecap': 'round', ...(dash ? { 'stroke-dasharray': dash } : {}) });
      parent.append(line('rgba(255,255,255,.9)', width + 2.4), line(color, width));
      const nx = -Math.sin(ang), ny = Math.cos(ang), hw = hl * 0.46;
      const pts = [[x2, y2], [bx + nx * hw, by + ny * hw], [bx - nx * hw, by - ny * hw]];
      parent.append(svgEl('polygon', { points: pts.map((p) => p.map((v) => +v.toFixed(1)).join(',')).join(' '), fill: color, stroke: 'rgba(255,255,255,.95)', 'stroke-width': 1.5 }));
    };
    const cam = s.camera;
    if (cam && cam.from && cam.to && cam.move !== 'hold') {
      const A = cam.from, B = cam.to, fr = (a) => [r.x + a[0] * r.w, r.y + a[1] * r.h, a[2] * r.w, a[3] * r.h];
      for (const [a, strong] of [[A, true], [B, false]]) {
        if (!a) continue; const [x, y, w, h] = fr(a), col = strong ? '#3AD1FF' : 'rgba(58,209,255,.55)';
        const rect = (stroke, sw_) => svgEl('rect', { x, y, width: w, height: h, fill: 'none', stroke, 'stroke-width': sw_, 'stroke-dasharray': strong ? `${fs * 0.6} ${fs * 0.4}` : `${fs * 0.3} ${fs * 0.4}`, rx: 2 });
        svg.append(rect('rgba(255,255,255,.85)', strong ? 4.2 : 3), rect(col, strong ? 2.4 : 1.5));
      }
      for (const [cx, cy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const ax = r.x + (A[0] + cx * A[2]) * r.w, ay = r.y + (A[1] + cy * A[3]) * r.h;
        const bx = r.x + (B[0] + cx * B[2]) * r.w, by = r.y + (B[1] + cy * B[3]) * r.h;
        head(ax, ay, bx, by, '#3AD1FF', 2.2);
      }
    }
    const layerY = (l, i) => {
      const t = String(l.what || '').toLowerCase();
      let y = 0.58;
      if (/(water|lake|river|sea|wave|rapids|stream|white water|reflection|hull)/.test(t)) y = 0.78;
      else if (/(hill|mountain|mist|cloud|sky|rain|forest|tree|roof|horizon|far)/.test(t)) y = 0.31;
      else if (/(ground|earth|road|path|floor|bank|grass|field|gravel|shore)/.test(t)) y = 0.72;
      else if (/(fire|smoke|lamp|light|ember)/.test(t)) y = 0.52;
      return Math.max(0.12, Math.min(0.88, y + (i % 2 ? 0.08 : 0) - (i > 2 ? 0.06 : 0)));
    };
    const placed = [];
    const overlaps = (a, b, m = 4) => !(a[0] + a[2] + m <= b[0] || b[0] + b[2] + m <= a[0] || a[1] + a[3] + m <= b[1] || b[1] + b[3] + m <= a[1]);
    const figureWords = /\b(anya|grandmother|grandfather|father|mother|uncle|aunt|sister|brother|man|woman|boy|girl|baby|child|children|people|person|figure|someone|soldier|men|women|villager|boatman|she|he|they|him|her)\b/i;
    const placeMoveLabel = (text, x1, y1, x2, y2, isFigure) => {
      const pad = fs * 0.5, w = text.length * fs * 0.56 + pad * 2, h = fs * 1.55;
      const ang = Math.atan2(y2 - y1, x2 - x1), cx0 = Math.cos(ang), sy0 = Math.sin(ang);
      const away = [-cx0, -sy0], p1 = [-sy0, cx0], p2 = [sy0, -cx0];
      const dirs = [away, p1, p2, [away[0] * 0.7 + p1[0] * 0.7, away[1] * 0.7 + p1[1] * 0.7], [away[0] * 0.7 + p2[0] * 0.7, away[1] * 0.7 + p2[1] * 0.7], [p1[0] * 0.7 + cx0 * 0.7, p1[1] * 0.7 + sy0 * 0.7], [p2[0] * 0.7 + cx0 * 0.7, p2[1] * 0.7 + sy0 * 0.7]];
      const gaps = isFigure ? [50, 66, 84, 102, 118] : [12, 20, 32, 45, 110, 120];
      for (const gap of gaps) for (const [dx, dy] of dirs) {
        const len = Math.hypot(dx, dy); if (len < 0.2) continue;
        const nx = dx / len, ny = dy / len, ext = Math.abs(nx) * w / 2 + Math.abs(ny) * h / 2;
        const cx = x1 + nx * (gap + ext), cy = y1 + ny * (gap + ext), box = [cx - w / 2, cy - h / 2, w, h];
        if (box[0] < r.x + 4 || box[1] < r.y + 4 || box[0] + w > r.x + r.w - 4 || box[1] + h > r.y + r.h - 4) continue;
        if (placed.some((b) => overlaps(box, b))) continue;
        placed.push(box); return { box, gap };
      }
      const cx = Math.max(r.x + 4 + w / 2, Math.min(r.x + r.w - 4 - w / 2, x1 + 16)), cy = Math.max(r.y + 4 + h / 2, Math.min(r.y + r.h - 4 - h / 2, y1));
      const box = [cx - w / 2, cy - h / 2, w, h]; placed.push(box); return { box, gap: 16 };
    };
    for (const m of s.moves || []) {
      if (!m || !m.from || !m.to) continue;
      const [x1, y1] = P(m.from[0], m.from[1]), [x2, y2] = P(m.to[0], m.to[1]);
      const g = svgEl('g');
      const ttl = svgEl('title'); ttl.textContent = [m.who, m.how].filter(Boolean).join(': ') || W.dirStart; g.append(ttl);
      head(x1, y1, x2, y2, '#FF4D3A', 3.4, '', g, 18);
      g.append(svgEl('circle', { cx: x1, cy: y1, r: 4.5, fill: '#FF4D3A', stroke: '#fff', 'stroke-width': 1.5 }));
      const dur = Math.max(0, (+(m.at?.[1] ?? 0)) - (+(m.at?.[0] ?? 0)));
      const text = `${W.dirStart}${dur > 0 ? ` · ${dur.toFixed(1)} s` : ''}`;
      const isFigure = figureWords.test(String(m.who || ''));
      const { box, gap } = placeMoveLabel(text, x1, y1, x2, y2, isFigure);
      chip(box[0], box[1], text, '#fff', 'rgba(255,77,58,.92)', 'left', g);
      if (isFigure || gap > 26) {
        const ex = Math.max(box[0], Math.min(box[0] + box[2], x1));
        const ey = Math.max(box[1], Math.min(box[1] + box[3], y1));
        const seg = (col, w) => svgEl('line', { x1: ex, y1: ey, x2: x1, y2: y1, stroke: col, 'stroke-width': w, 'stroke-linecap': 'round' });
        g.append(seg('rgba(255,255,255,.75)', 2.6), seg('#74777c', 1.2));
      }
      svg.append(g);
    }
    (s.layers || []).forEach((l, i) => {
      if (!l) return; const dir = String(l.to || 'right').toLowerCase();
      const sp = `${l.what || ''} ${l.speed != null ? `${l.speed} %/s` : ''}`.trim();
      const pad = fs * 0.5, tw = sp.length * fs * 0.56 + pad * 2, th = fs * 1.55, margin = 8, ahl = Math.max(8, fs * 0.55);
      if (dir === 'left' || dir === 'right') {
        const y = r.y + r.h * layerY(l, i);
        const right = dir === 'right';
        const bx = right ? r.x + r.w - margin - tw : r.x + margin;
        const by = Math.max(r.y + margin, Math.min(r.y + r.h - margin - th, y - th / 2));
        const cy = by + th / 2, ar = Math.max(16, fs * 1.4);
        chip(bx, by, sp, '#fff', 'rgba(18,18,20,.82)', 'left');
        if (right) head(bx - ar - 4, cy, bx - 4, cy, '#FFD23F', 2.2, '', svg, ahl);
        else head(bx + tw + 4, cy, bx + tw + ar + 4, cy, '#FFD23F', 2.2, '', svg, ahl);
      } else if (dir === 'up' || dir === 'down') {
        const down = dir === 'down';
        const x = r.x + r.w * (0.18 + 0.16 * (i % 4));
        const bx = Math.max(r.x + margin, Math.min(r.x + r.w - margin - tw - 24, x - tw / 2));
        const by = down ? r.y + r.h - margin - th : r.y + margin;
        const cy = by + th / 2, ar = Math.max(16, fs * 1.4), ax = bx + tw + 8;
        chip(bx, by, sp, '#fff', 'rgba(18,18,20,.82)', 'left');
        if (down) head(ax, cy - ar / 2, ax, cy + ar / 2, '#FFD23F', 2.2, '', svg, ahl);
        else head(ax, cy + ar / 2, ax, cy - ar / 2, '#FFD23F', 2.2, '', svg, ahl);
      }
    });
    const dur = Number(shownNow.end - shownNow.t) || Number(s.secs) || 0;
    const parts = [s.size, s.angle, s.lens, cam?.move, dur ? `${dur.toFixed(1)} s` : ''].map((v) => String(v || '').trim()).filter(Boolean);
    if (parts.length) chip(r.x + fs * 0.7, r.y + r.h - fs * 2.25, parts.join(' · '), '#fff', 'rgba(18,18,20,.82)');
  }

  function render() {
    if (!data) return;
    if (boarded()) { renderBoard(); counts(); return panel(); }
    const list = $('sLines'), keep = $('sScroll').scrollTop; list.replaceChildren(); rows.length = 0;
    let scene = null;
    data.lines.forEach((x, i) => {
      if (x.scene !== scene) { scene = x.scene; const s = data.scenes?.find((s) => s.id === scene); if (s) list.append(el('h2', 'scene', s.name)); }
      if (clean() && x.kind === 'cut' && verdicts[x.id]?.verdict !== 'old') return;
      const d = row(x, i); rows.push({ line: x, el: d }); list.append(d);
    });
    for (const [box, way] of [[$('sPrevPart'), 'prev'], [$('sNextPart'), 'next']]) {
      box.hidden = !parts[way]; box.textContent = way === 'prev' ? W.prevPart : W.nextPart;
      box.onclick = () => { audio.pause(); hush(); location.hash = `#/${parts[way]}`; };
    }
    $('sScroll').scrollTop = keep; current = -1; counts(); panel(); tick(); draw();
  }

  // ---------------------------------------------------------------- the player
  // scrubbing a little sound: only a line already made is heard, a short piece at a time; no voice is asked
  const scrubAudio = new Audio(); let scrubStop = 0, scrubAt = 0, scrubTick = 0, scrubPending = null;
  function scrubHush() { clearTimeout(scrubStop); clearTimeout(scrubTick); scrubPending = null; try { scrubAudio.pause(); } catch {} }
  function scrubPlay(t) {
    scrubAt = performance.now(); clearTimeout(scrubStop);
    try { scrubAudio.pause(); } catch {}
    let url = '', off = 0;
    if (audio === live) {
      const s = live.segs.find((x) => x.t0 <= t && t < x.t0 + x.dur + (x.gap || 0));
      if (!s || !s.url || !s.say) return;
      off = Math.max(0, Math.min(s.dur - 0.02, t - s.t0));
      if (off >= s.dur - 0.01) return;
      url = s.url;
    } else if (audio?.src) { url = audio.currentSrc || audio.src; off = t; }
    else return;
    try {
      if (scrubAudio.src !== url) scrubAudio.src = url;
      scrubAudio.playbackRate = +$('sSpeed').value || 1;
      if (scrubAudio.readyState >= 1) scrubAudio.currentTime = off; else scrubAudio.onloadedmetadata = () => { scrubAudio.currentTime = off; };
      scrubAudio.play().catch(() => {});
      scrubStop = setTimeout(() => { try { scrubAudio.pause(); } catch {} }, 130);
    } catch {}
  }
  function scrubHear(t) {
    const now = performance.now();
    if (now - scrubAt < 80) {
      scrubPending = t; clearTimeout(scrubTick);
      scrubTick = setTimeout(() => { if (scrubPending != null) { const p = scrubPending; scrubPending = null; scrubPlay(p); } }, 80 - (now - scrubAt) + 5);
      return;
    }
    scrubPlay(t);
  }
  function openNote(n) {
    const x = home(n);
    if (x) openLine(x, { scroll: true, note: n });
    else { const sp = noteSpot(n); seek(sp?.t ?? n.t ?? 0); }
  }
  const dur = () => audio.duration || wave?.peaks.length / wave?.rate || Math.max(0, ...data.lines.map((x) => x.t1 || 0));
  const when = (n) => lineOf(n.line_id)?.t0 ?? n.t;
  const seek = (t) => { if (sceneFilmView()) return filmSeek(t, true); pin = null; audio.currentTime = Math.max(0, Math.min(t, tlDur() || t)); tick(); schedulePrefetch(true); };
  const play = () => {
    if (switchingLanguage || (data?.translation && !voice)) return;
    if (audio === live) unlock(); hush();
    listFollowPausedUntil = 0; lastFollowScrollAt = 0;
    const p = audio.play().catch(() => {});
    if (boarded()) pumpBoard();
    if (sceneLayout()) { followSceneRow(lastSceneShot, true); $('scriptView').classList.remove('bstopped'); }
    return p;
  };
  const toggle = () => (audio.paused ? play() : audio.pause());
  function lineNow(t) { let at = -1; data.lines.forEach((x, i) => { if (x.kind !== 'cut' && x.t0 != null && x.t0 <= t + 0.02) at = i; }); return at; }
  function place(d, smooth) {      // a third of the way down the reading area
    const box = $('sScroll'), y = d.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - box.clientHeight / 3;
    box.scrollTo({ top: y, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  }
  function tick() {
    if (!data) return;
    if (sceneFilmView()) { tickFilm(); return; }
    if (boarded()) {
      if (!audio.paused) pumpBoard();
      const t = audio.currentTime;
      if (server().playAllActive?.()) { const left = total() - t; if (left >= 0 && left < Math.min(20, Math.max(5, total() * 0.25))) server().prefetchNext?.(); }
      $('sTime').replaceChildren(clock(t), el('span', 'of', ` / ${clock(total())}`)); $('sTime').dataset.total = String(total()); $('sPlay').classList.toggle('playing', !audio.paused); $('sNow').textContent = '';
      ensureClip(t); screen(); if (openId == null && !$('sTxt').value.trim()) loadBox(boxLine()); else label(lineOf(boxFor));
      if (sceneLayout()) {
        const bp = $('bPlay'); if (bp) { bp.classList.toggle('playing', !audio.paused); bp.setAttribute('aria-pressed', !audio.paused); }
        const bt = $('bTimeNow'); if (bt) bt.replaceChildren(clock(t), el('span', 'of', ` / ${clock(total())}`));
        $('scriptView').classList.toggle('bstopped', audio.paused);
        const bs = $('bSpeed'), ss = $('sSpeed'); if (bs && ss && bs.value !== ss.value) bs.value = ss.value;
        if (!audio.paused && performance.now() >= listFollowPausedUntil) followSceneRow(lastSceneShot);
        renderChangedNav();
      }
      draw();
      cancelAnimationFrame(frame); if (!audio.paused) frame = requestAnimationFrame(tick);
      return;
    }
    const t = audio.currentTime, at = lineNow(t);
    if (data.bilingual && !audio.paused) pump();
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
  live.addEventListener('ended', () => { if (server().playAllActive?.()) server().playAllEnded?.(data?.scene?.id); });
  function unfollow() { if (!follow) return; follow = false; $('sFollow').hidden = false; }
  function jump(dir) {
    if (sceneFilmView()) return filmJump(dir);
    const t = audio.currentTime, list = data.lines.map((x, i) => ({ x, i })).filter(({ x }) => asks(x) && !(clean() && x.kind === 'cut'));
    const from = openId != null ? data.lines.indexOf(lineOf(openId)) : cursor;
    const next = from >= 0 ? (dir > 0 ? list.find((c) => c.i > from) : [...list].reverse().find((c) => c.i < from))
      : dir > 0 ? list.find((c) => (c.x.t0 ?? 0) >= t - 0.02) : [...list].reverse().find((c) => (c.x.t0 ?? 0) < t - 0.5);
    if (!next) { const on = data.scene && window.SCENE.nextNews(data.scene.id, dir); if (on) location.hash = `#/${on}`; return; }
    cursor = next.i;
    if (!clean()) return openLine(next.x, { scroll: true, hear: true });
    follow = true; $('sFollow').hidden = true; seek(next.x.t0 ?? 0);
    const r = rows.find((r) => r.line === next.x); if (r) place(r.el, true);
  }
  // the timeline, drawn the way a film's is: ruler, scenes where shots are, marks, the sound, the playhead
  const noteColour = (n) => ({ open: '#2F6BFF', still_there: '#FF3B30', fixed: '#FFB020', approved: '#34C759' }[n.status] || getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
  function draw() {
    if (sceneLayout()) { drawBar(); return; }
    const c = $('sWave'); if (!c) return;
    const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight, d = data && tlDur();
    if (!w || !h || !d) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    clampTL();
    const span = tlSpan(), a0 = tlZoom.a;
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const cs = getComputedStyle(document.documentElement), v = (n) => cs.getPropertyValue(n).trim(), ink = v('--text'), fill = v('--fill'), muted = v('--muted'), acc = v('--accent');
    const PAD = 8, X = (t) => PAD + ((t - a0) / span) * (w - 2 * PAD), head = audio.currentTime, px = X(head), tall = h > 80, RULE = tall ? 20 : 0, BAND = tall ? 20 : 0;
    g.font = `13px ${v('--font') || 'sans-serif'}`; g.textBaseline = 'middle';
    if (tall) {
      const step = [15, 30, 60, 120, 300].find((s) => (s / span) * w >= 64) || 600;
      g.fillStyle = muted;
      for (let t = Math.floor(a0 / step) * step; t <= a0 + span; t += step) {
        if (t < 0) continue;
        const x = X(t); if (x < PAD - 1 || x > w - PAD + 1) continue;
        g.fillRect(x, RULE - 5, 1, 5); const label = clock(t); if (X(t) + 3 + g.measureText(label).width < w) g.fillText(label, Math.abs(px - X(t) - 12) < 22 ? px + 10 : X(t) + 3, RULE / 2);
      }
      const scenes = boarded() && data.scene ? [{ t: 0, name: data.scene.id }] : (data.scenes || []).filter((s) => s.t != null);
      scenes.forEach((s, i) => {
        const x0 = X(s.t), x1 = X(scenes[i + 1]?.t ?? d), now = head >= s.t && head < (scenes[i + 1]?.t ?? d + 1);
        if (x1 < PAD || x0 > w - PAD) return;
        const right = Math.min(w - PAD, x1), left = Math.max(PAD, x0);
        g.fillStyle = now ? acc : fill; g.globalAlpha = now ? 0.22 : i % 2 ? 0.7 : 1; g.fillRect(left + 1, RULE + 1, Math.max(1, right - left - 2), BAND - 2); g.globalAlpha = 1;
        const letters = [...s.name]; let n = letters.length; const cut = () => letters.slice(0, n).join('') + (n < letters.length ? '…' : '');
        while (n > 3 && g.measureText(cut()).width > right - left - 9) n--;
        if (g.measureText(cut()).width <= right - left - 9) { g.fillStyle = ink; g.fillText(cut(), left + 5, RULE + BAND / 2 + 1); }
      });
    }
    const markY = RULE + BAND + 8, top = markY + 6, mid = top + (h - top) / 2, amp = Math.max(6, (h - top) / 2 - 3);
    const bar = (x, p) => { const a = Math.max(1, Math.min(1, p) * amp); g.fillStyle = ink; g.globalAlpha = x <= px ? 0.62 : 0.24; g.fillRect(x, mid - a, 1.4, a * 2); };
    if (audio === live) for (const s of live.segs) {      // made: its own shape; not yet: a flat pale line
      if (!s.say) continue;
      const x0 = X(s.t0), x1 = X(s.t0 + s.dur);
      if (x1 < PAD || x0 > w - PAD) continue;
      if (!s.peaks) { g.fillStyle = fill; g.fillRect(Math.max(PAD, x0), mid - 1, Math.max(1, Math.min(w - PAD, x1) - Math.max(PAD, x0) - 1), 2); continue; }
      const xa = Math.max(PAD, Math.floor(x0)), xb = Math.min(w - PAD, x1);
      for (let x = xa; x < xb; x += 2) {
        const ta = a0 + ((x - PAD) / (w - 2 * PAD)) * span, tb = a0 + ((x + 2 - PAD) / (w - 2 * PAD)) * span;
        const k0 = Math.max(0, Math.floor(((ta - s.t0) / s.dur) * s.peaks.length)), k1 = Math.min(s.peaks.length, Math.max(k0 + 1, Math.ceil(((tb - s.t0) / s.dur) * s.peaks.length)));
        let p = 0; for (let k = k0; k < k1; k++) p = Math.max(p, s.peaks[k]);
        bar(x, p * 1.4);
      }
    } else if (wave?.peaks.length) for (let x = PAD; x < w - PAD; x += 2) {
      const ta = a0 + ((x - PAD) / (w - 2 * PAD)) * span, tb = a0 + ((x + 2 - PAD) / (w - 2 * PAD)) * span;
      const i0 = Math.floor(ta * wave.rate), i1 = Math.max(i0 + 1, Math.floor(tb * wave.rate));
      let p = 0; for (let i = i0; i < i1 && i < wave.peaks.length; i++) p = Math.max(p, wave.peaks[i] || 0);
      bar(x, p / 100);
    }
    g.globalAlpha = 1;
    const mark = (x, r, full, colour) => { g.beginPath(); g.arc(x, markY, r, 0, Math.PI * 2); g.lineWidth = 1.5; if (full) { g.fillStyle = colour; g.fill(); } else { g.strokeStyle = colour; g.stroke(); } };
    if (!clean() && !boarded()) {
      if (w < 600) for (const x of changes()) { g.fillStyle = looked(x) ? '#2E9E5B' : '#E08E00'; g.fillRect(X(x.t0 ?? 0), markY - 3, 1.5, 6); }
      else for (const x of changes()) if (!talk(x).length) mark(X(x.t0 ?? 0), openId === x.id ? 5 : 3, looked(x), looked(x) ? '#2E9E5B' : '#E08E00');
      for (const x of data.lines) if (talk(x).length) mark(X(x.t0 ?? 0), openId === x.id ? 7 : 5, open(x), acc);
    }
    if (!clean() && boarded()) {
      for (const m of sceneNoteMarks()) {
        const x = X(m.t); if (x < PAD - 8 || x > w - PAD + 8) continue;
        const sel = openId != null && home(m.n)?.id === openId;
        const col = noteColour(m.n), full = m.n.status === 'open' || m.n.status === 'still_there';
        g.globalAlpha = m.gone ? 0.5 : 1;
        mark(x, sel ? 7 : 5, full, col);
        if (!full) { if (m.n.status === 'approved') { g.fillStyle = col; g.fillText('✓', x - 4, markY + 1); } }
        g.globalAlpha = 1;
      }
    }
    g.fillStyle = acc; g.fillRect(px - 1, 0, 2, h);
    g.beginPath(); g.moveTo(px - 7, 0); g.lineTo(px + 7, 0); g.lineTo(px + 7, 7); g.lineTo(px, 14); g.lineTo(px - 7, 7); g.closePath(); g.fill();
  }
  // ---------------------------------------------------------------- wiring
  function accept() {      // Enter: the one heard last, else the marked one, else the new one
    let x = openId != null ? lineOf(openId) : null;
    if (x?.kind === 'shot') return false;
    if (!x) { const spoken = boxLine(); if (!spoken || !asks(spoken) || looked(spoken)) return false; x = spoken; }
    const vs = versions(x), v = vs.find((v) => same(v.words) === same(heardLast) && heardLast) || vs.find((v) => chosen(x, v)) || vs.find((v) => v.key === 'new') || vs[0];
    if (!v) return false;
    choose(x, v); return true;
  }
  function wire() {
    const c = $('sWave'); let down = null, scrubT = null, wasPlaying = false;
    const touches = new Map(); let pinch = 0;
    const local = (e) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, r }; };
    const timeAt = (x) => { const w = c.clientWidth, PAD = 8; return Math.max(0, Math.min(tlDur(), tlZoom.a + ((x - PAD) / Math.max(1, w - 2 * PAD)) * tlSpan())); };
    const xAt = (t) => { const w = c.clientWidth, PAD = 8; return PAD + ((t - tlZoom.a) / (tlSpan() || 1)) * (w - 2 * PAD); };
    const markAt = (e) => {
      if (!data || clean()) return null;
      const { x, y } = local(e), h = c.clientHeight, markY = (h > 80 ? 40 : 0) + 8;
      if (Math.abs(y - markY) > 9) return null;
      const cand = boarded() ? sceneNoteMarks().map((m) => ({ kind: 'note', t: m.t, n: m.n }))
        : data.lines.filter((x) => talk(x).length).map((line) => ({ kind: 'line', t: line.t0 ?? 0, line }));
      return cand.map((m) => ({ ...m, dx: Math.abs(xAt(m.t) - x) })).filter((m) => m.dx < 9).sort((a, b) => a.dx - b.dx)[0] || null;
    };
    c.addEventListener('pointerdown', (e) => {
      if (!data || !tlDur()) return;
      const { x } = local(e), t = timeAt(x); touches.set(e.pointerId, x);
      if (touches.size === 2) { down = null; scrubT = null; scrubHush(); const [a, b] = [...touches.values()]; pinch = Math.abs(a - b) || 1; return; }
      if (touches.size > 2) return;
      c.setPointerCapture(e.pointerId);
      wasPlaying = !audio.paused;
      down = { x, t, mark: markAt(e), moved: false };
      audio.pause(); hush(); scrubHush(); shut(); follow = true; $('sFollow').hidden = true; cursor = -1; current = -1;
      if (!down.mark) { seek(t); scrubHear(t); }
    });
    c.addEventListener('pointermove', (e) => {
      const { x } = local(e);
      if (touches.has(e.pointerId)) touches.set(e.pointerId, x);
      if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.abs(a - b) || 1; const mid = timeAt((a + b) / 2); if (pinch) zoomTL(mid, d / pinch); pinch = d; return; }
      if (!down) return;
      if (Math.abs(e.clientX - down.x) > 4) down.moved = true;
      if (down.moved) { down.mark = null; scrubT = timeAt(x); seek(scrubT); scrubHear(scrubT); }
    });
    const up = (e) => {
      touches.delete(e.pointerId);
      if (!down) return;
      const d = down; down = null;
      scrubHush();
      if (!d.moved && d.mark) { d.mark.kind === 'note' ? openNote(d.mark.n) : openLine(d.mark.line, { scroll: true }); return; }
      if (scrubT != null) { seek(scrubT); if (wasPlaying) play(); }
      scrubT = null; wasPlaying = false;
    };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', (e) => { touches.delete(e.pointerId); down = null; scrubT = null; scrubHush(); });
    c.addEventListener('wheel', (e) => {
      if (!data || !tlDur()) return;
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); const { x } = local(e); zoomTL(timeAt(x), Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.01)); }
    }, { passive: false });
    const toggleAll = () => { if (!data || switchingLanguage || (data.translation && !voice)) return; stopAt = null; tried(); shut(); toggle(); };
    $('sPlay').onclick = toggleAll; $('sPlay').title = W.play; $('sPlay').setAttribute('aria-label', W.play);
    $('sPrev').textContent = W.earlier; $('sNext').textContent = W.later; $('sPrev').title = W.prev; $('sNext').title = W.next;
    $('sPrev').onclick = () => jump(-1); $('sNext').onclick = () => jump(1);
    $('sSpeed').onchange = (e) => { recorded.playbackRate = live.playbackRate = live.el.playbackRate = side.playbackRate = +e.target.value; }; $('sSpeed').title = W.speed;
    wireSceneBar();
    $('sFollow').textContent = W.follow; $('sFollow').onclick = () => { follow = true; $('sFollow').hidden = true; const r = rows.find((r) => r.line === data.lines[current]); if (r) place(r.el, true); };
    $('sRest').onclick = rest;
    const t = $('sTxt'), ask = $('sAskBtn');
    t.oninput = typed;
    t.onfocus = () => { if (openId == null && boxLine()) { resumeAfterNote = !!server().playAllActive?.() && !audio.paused; openLine(boxLine(), { keep: true }); } };
    const sendBox = async () => { const x = lineOf(boxFor), words = t.value.trim(); if (!x || !words) return t.focus(); ask.disabled = true; try { if (await send(x, words)) emptyBox(); } finally { ask.disabled = false; } };
    server().ways(ask, $('sAskAlt'), ask, sendBox);
    t.onkeydown = (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') (e.shiftKey ? $('sAskAlt') : ask).click(); if (e.key === 'Escape') { t.blur(); shut(); } };
    const box = $('sScroll');      // a hand on the text stops the following
    box.addEventListener('wheel', unfollow, { passive: true }); box.addEventListener('touchmove', unfollow, { passive: true });
    box.addEventListener('click', (e) => { if (!e.target.closest('.sl,button')) shut(); });
    new ResizeObserver(draw).observe(c);
    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'z') {
        const t = e.target;
        if (/TEXTAREA|INPUT|SELECT/.test(t.tagName || '') || t.isContentEditable) return;      // inside a text box: the browser's own undo
        if (!data || switchingLanguage || $('scriptView').hidden || document.querySelector('dialog[open]')) return;
        if (openId == null) return;
        e.preventDefault(); undoRedo(!e.shiftKey); return;
      }
      if (!data || switchingLanguage || $('scriptView').hidden || /TEXTAREA|INPUT|SELECT/.test(e.target.tagName) || e.target.isContentEditable || e.target.closest('.languages') || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
      const k = e.key.toLowerCase();
      if (e.code === 'Space' || k === 'k') { if (e.target.closest('button')) e.target.blur(); e.preventDefault(); toggleAll(); }
      else if (k === 'n') { e.preventDefault(); if (boarded()) toggleDir(); else jump(1); }
      else if (k === 'p') { e.preventDefault(); jump(-1); }
      else if (boarded() && tracks().some((t) => t.id === k)) useTrack(k);
      else if (k === 's') server().fold();
      else if (k === 'escape') { const p = pauseAt != null && lineOf(pauseAt); if ($('bDirHelp') && !$('bDirHelp').hidden) $('bDirHelp').hidden = true; else if (p) showPause(p); else shut(); }
      else if (/^[1-9]$/.test(k)) { const b = $('sVers').querySelectorAll('.ver .pl')[+k - 1]; if (b) { e.preventDefault(); b.click(); } }
      // Enter keeps the version heard last, also with the player's buttons or a version's ▶ still focused
      else if (e.key === 'Enter' && (!e.target.closest('button,a') || e.target.closest('.splayer, .ver .pl'))) { if (accept()) e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); if (boarded()) { e.shiftKey ? seek(audio.currentTime - 1) : stepPicture(-1); } else seek(audio.currentTime - (e.shiftKey ? 1 : 3)); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); if (boarded()) { e.shiftKey ? seek(audio.currentTime + 1) : stepPicture(1); } else seek(audio.currentTime + (e.shiftKey ? 1 : 3)); }
      else if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) unfollow();
    });
  }
  let wired = false;
  function leaveAll() {
    if (data?.scene && audio.currentTime > 0.5) try { localStorage.setItem(`retake-at-${id}${data.translation ? '-en' : ''}`, `${audio.currentTime}`); } catch {}
    visit++; voiceRequests.abort(); voiceRequests = new AbortController(); again.clear(); pending = null;
    placed = null; fit = 'drawn'; clipLoaded = ''; clipArmed = false; boardReady = false; cachedShapes = new Map();
    if ($('sWave')) delete $('sWave').dataset.shapes;
    if ($('bFilm')) $('bFilm').pause();
    if ($('bClip')) $('bClip').pause();
    audio.pause(); hush(); live.clear(); openId = null; carriedNotes = []; pointed = null; pin = null; loadedFilm = false;
    shownNow = null; shownToken = ''; showKind = 'none'; wantStillKey = ''; wantStillSeq++; fullKey = ''; fullPromise = null;
    resetCamera();
    if ($('bDir')) { $('bDir').replaceChildren(); $('bDir').style.display = 'none'; }
    if ($('bDirText')) { $('bDirText').hidden = true; }
    if ($('bDirHelp')) $('bDirHelp').hidden = true;
    prefetchMap.clear(); nextSceneStarted = false; if (prefetchTimer) { clearTimeout(prefetchTimer); prefetchTimer = null; }
    made = new Map(); board = ''; stageKey = ''; strokes = []; pauseAt = stopAt = null; boxFor = null; data = null; id = null;
    allOf.clear(); allTalk.clear(); settledShown.clear(); sigs = {}; verdictSigs = {}; hist = {}; tlZoom = { z: 1, a: 0 }; scrubHush(); for (const i of ['sBox', 'sVers', 'bBar', 'bList', 'bQuiet', 'bQuietPanel']) { const e = $(i); if (e && i.startsWith('b')) e.hidden = true; else if (e) e.hidden = true; }
    sceneRows = new Map(); lastSceneShot = ''; lastQuietShot = ''; listFollowPausedUntil = 0; barMarks = []; filmData = null; filmWave = null; filmRows = []; renderChangedNav.key = ''; $('scriptView')?.classList.remove('filmview');
  }
  const scriptUrl = (key, lang) => {
    const q = new URLSearchParams(); if (lang === 'eng') q.set('script_lang', 'en');
    if (key.startsWith('scene-') && hashBoard()) q.set('board', hashBoard());
    return `/api/script/${key}${q.size ? '?' + q : ''}`;
  };
  const peaksUrl = (key, language) => {
    const q = new URLSearchParams(); if (language === 'eng') q.set('script_lang', 'en');
    if (key.startsWith('scene-') && hashBoard()) q.set('board', hashBoard());
    return `/api/peaks/${key}${q.size ? '?' + q : ''}`;
  };
  const canTranslate = (item) => /^(script-part-[1-9]|scene-[a-z0-9-]+)$/.test(item);
  function notesUrl(language, include = pendingNote) {
    const params = new URLSearchParams();
    if (canTranslate(vid)) {
      params.set('script_lang', language === 'eng' ? 'en' : 'vi');
      if (include != null) params.set('include_note', include);
      if (vid.startsWith('scene-') && hashBoard()) params.set('board', hashBoard());
    }
    return `/api/notes/${vid}${params.size ? '?' + params : ''}`;
  }
  function showLanguage(video, version) {
    const box = $('vers');
    box.hidden = !data.bilingual;
    box.replaceChildren();
    if (data.bilingual) box.append(server().languageTabs(['vie', 'eng'], data.translation ? 'eng' : 'vie', (l) => switchLanguage(video, version, l)));
  }
  async function switchLanguage(video, version, language) {
    if (switchingLanguage || !data) return;
    switchingLanguage = true;
    const at = visit, key = id, playing_ = !audio.paused, t = audio.currentTime;
    const selected = openId == null ? null : lineOf(openId);
    const line = selected || live.segs[live.index]?.line || data.lines[lineNow(t)];
    const cell = boarded() ? shotNow(t) : null;
    const keeping = [...carriedNotes, ...(selected ? talk(selected) : [])];
    const keep = { line: line?.id, open: openId, notes: [...new Map(keeping.map((n) => [n.id, n])).values()],
      board, track, shot: cell?.s.id, into: cell ? t - cell.t : 0, playing: playing_, allTalk: [...allTalk], scroll: $('sScroll').scrollTop };
    audio.pause(); hush(); voiceRequests.abort(); voiceRequests = new AbortController();
    try {
      await pending?.();
      if (visit !== at) return;
      const response = await server().api(scriptUrl(key, language));
      if (visit !== at) return;
      if (!response.script.bilingual || response.script.lang !== (language === 'eng' ? 'en' : 'vi')) throw new Error(W.loading);
      server().rememberLang(language);
      await window.SCRIPT.open(video, version, keep, response);
      $('vers').querySelector('.on')?.focus({ preventScroll: true });
    } catch (e) {
      if (id === key) server().toast(e.message, { warn: true });
    } finally {
      switchingLanguage = false;
      if (id === key && keep.playing) play();
    }
  }

  window.SCRIPT = {
    sceneFilmAvailable() { return data?.scene ? !!data.scene.film : null; },
    async open(video, version, keep, response) {
      if (!wired) { wired = true; wire(); }
      $('scriptView').hidden = false; $('sBox').hidden = false;
      const key = `${video.id}/${version.v}`;
      const boardNow = hashBoard(), filmNow = /\/film\b/.test(location.hash || '');
      if (key === id && loadedBoard === boardNow && loadedFilm === filmNow && !keep) {
        if (!data) return;
        showLanguage(video, version);
        const back = server().goLine; server().goLine = null;
        return back != null && lineOf(back) ? openLine(lineOf(back), { scroll: true }) : panel();
      }
      const want = pendingNote; leaveAll(); pendingNote = want; $('sBox').hidden = false; lockStage();
      audio = recorded; own = {}; voice = false; trouble(''); $('sMade').textContent = '';
      const at = visit;
      id = key; loadedBoard = boardNow; loadedFilm = filmNow; vid = video.id; ver = version.v; notes = []; verdicts = {}; wave = null; follow = true; current = -1; cursor = -1;
      $('sFollow').hidden = true; $('sLines').textContent = W.loading; $('sCount').textContent = ''; $('sRest').hidden = true; $('sPrevPart').hidden = $('sNextPart').hidden = true; $('sScroll').scrollTop = 0; $('notes').replaceChildren(); $('nonotes').hidden = true;
      const language = canTranslate(vid) ? server().preferredLang() : '';
      const pre = !response && vid.startsWith('scene-') ? server().takePrefetch?.(vid, language) : null;
      const peaksP = pre?.peaks || (vid.startsWith('scene-') ? (server().earlyPeaks?.(vid, language) || server().api(peaksUrl(vid, language)).catch(() => null)) : Promise.resolve(null));
      if (!keep && vid.startsWith('scene-')) server().loadList().then(() => { if (visit === at && data) renderBoard(); }).catch(() => {});
      const early = pre ? { script: pre.script, notes: pre.notes } : (!response ? server().earlyData?.(vid, language) : null);
      let [s, n, peaksR] = await Promise.all([response || early?.script || server().api(scriptUrl(key, language)), early?.notes || server().api(notesUrl(language)), peaksP]);
      if (visit !== at) return;
      if (!s) s = await (response || server().api(scriptUrl(key, language)));
      if (!s || visit !== at) return;
      if (!n) n = await server().api(notesUrl(language));
      if (visit !== at) return;
      if (!s.script.bilingual && canTranslate(vid)) n = await server().api(`/api/notes/${vid}`);
      if (visit !== at) return;
      data = s.script; if (s.version) ver = s.version; agent = s.agent || ''; parts = { prev: s.prev, next: s.next }; verdicts = s.verdicts; moved = s.moved || {}; notes = n.notes; own = s.wording || {}; voice = s.voice;
      if (data.scene?.view) applyView(data.scene.view); else applyView(null);
      if (sceneFilmView()) { $('bStage').style.aspectRatio = '16 / 9'; $('scriptView').style.setProperty('--ratio', '1.7778'); }
      if (sceneFilmView()) {
        const film = data.scene.film;
        const [fd, wv] = await Promise.all([
          server().api(`/api/film/${film.id}/${film.v}`).catch(() => null),
          server().api(`/api/wave/${film.id}/${film.v}${film.a ? `?a=${film.a}` : ''}`).catch(() => null),
        ]);
        if (visit !== at) return;
        filmData = (data.translation ? (fd?.en || fd?.vi) : fd?.vi) || null; filmWave = wv || null;
      }
      sigs = s.sigs || {}; verdictSigs = s.verdict_sigs || sigs; hist = s.history || {};
      workId = data.wording_item || vid;
      edits.clear(); try { for (const [k, t] of JSON.parse(localStorage.getItem(`retake-edits-${langKey()}`) || '[]')) edits.set(k, t); } catch {}
      seen = {}; try { seen = JSON.parse(localStorage.getItem(`retake-seen-${langKey()}`) || '{}'); } catch {}
      showLanguage(video, version);
      if (data.scene) window.SCENE?.header?.();
      const noVoice = !!data.translation && !voice, playButton = $('sPlay');
      playButton.disabled = noVoice;
      playButton.title = noVoice ? 'Voice unavailable' : W.play;
      playButton.setAttribute('aria-label', playButton.title);
      playButton.querySelector('.no-voice')?.remove();
      if (noVoice) playButton.append(el('span', 'no-voice', 'Voice unavailable'));
      $('sTxt').placeholder = W.box(helper()); $('sAskBtn').textContent = W.askWho(helper());
      pics = (data.shots || []).map((s) => ({ id: `shot:${s.id}`, kind: 'shot', shot: s, text: s.title || '' }));
      migrateDrafts();
      const reading = boarded() || !data.lines.some((x) => x.kind === 'say' && x.t0 != null);      // no recording: read it now
      if (reading) {
        audio = live; if (!data.shots?.length) { live.load(data.lines); live.retime(own); }
        let t = 0; for (const x of data.lines) { if (x.kind === 'cut') x.t0 = t; else t = x.t1; }
        data.lines.forEach((x, k) => { if (x.kind === 'cut') x.t0 = data.lines.slice(k + 1).find((y) => y.kind !== 'cut')?.t0 ?? t; });
        place_again(); if (!voice) trouble(W.none);
      } else { audio.src = `${server().base}/media/${key}`; }
      audio.playbackRate = +$('sSpeed').value;
      $('scriptView').classList.toggle('boarded', boarded()); $('reviewView').classList.toggle('kind-board', boarded()); $('scriptView').classList.toggle('scene', !!data.scene);
      if (!data.scene) { const tc = $('toolcol'); if (tc) tc.hidden = true; }
      if (boarded()) {
        applyShapes(peaksR);
        boards().flatMap((b) => shotsAt(b.id)).forEach((a) => { const p = pics.find((p) => p.shot === a.s); if (p) p.t0 = a.t; });      // every board's
        if (!data.bilingual) data.shots.forEach((s) => (s.images || []).forEach((f) => (new Image().src = shotUrl(f))));
        board = keep?.board ?? boards()[0].id; $('sLines').textContent = ''; $('sRest').hidden = true; tools(); audio = live;
        // the first picture is ready before the scene is shown: no empty pane at the start, even on a slow network
        const firstA = shotsAt(board)[0], firstTok = firstA?.s.images?.[0];
        if (firstTok && visit === at) await preloadFirstPicture(firstA, firstTok);
        let from = 0; if (data.scene) try { from = +localStorage.getItem(`retake-at-${id}${data.translation ? '-en' : ''}`) || drawnSpan()[0]; } catch {}
        useTrack(keep?.track ?? tracks()[0].id, from);
        if ($('sWave')) $('sWave').dataset.shapes = 'ready';
        counts(); panel(); loadBox(boxLine());
      } else { render(); loadBox(boxLine()); pump(); }
      if (keep) {
        const line = keep.line && lineOf(keep.line);
        const cell = boarded() && shotsAt().find((a) => a.s.id === (line?.shot?.id || keep.shot));
        const time = boarded() ? timing(track).find((r) => r.x === line)?.start ?? (cell ? Math.min(cell.end - 0.01, cell.t + keep.into) : 0) : line?.t0;
        if (time != null) seek(time);
        if (keep.open != null && lineOf(keep.open)) {
          openLine(lineOf(keep.open), { scroll: true }); carriedNotes = keep.notes;
          for (const x of keep.allTalk) allTalk.add(x);
          cards();
        } else if (!boarded()) $('sScroll').scrollTop = keep.scroll;
      }
      $('sAsk').replaceChildren();
      for (const item of [data.see, data.replaces?.tracks, data.replaces?.board].filter((i) => i && server().has(i))) {
        const k = button('see-item', W.oldNotes(server().titleOf(item), server().notesOf(item)), () => { try { sessionStorage.setItem('retake-back', JSON.stringify({ hash: location.hash, line: null, item })); } catch {} location.hash = `#/${item}`; });
        $('sAsk').append(k);
      }
      const back = server().goLine; server().goLine = null;
      if (back != null && lineOf(back)) openLine(lineOf(back), { scroll: true });
      toNote();
      if (!reading) try { wave = await server().api(`/api/wave/${key}`); draw(); } catch {}
      if (visit === at) unlockStage();
      if (visit === at && data?.scene) {
        const here = window.SCENE?.all?.().find((s) => `scene-${String(s.id).toLowerCase()}` === vid);
        if (here?.lock === 'not yet') focusNote();
      }
      clipArmed = true;
      if (visit === at && boarded()) { prefetchFirstFive(); schedulePrefetch(true); prefetchNextScene(); }
      if (visit === at && data?.scene && server().playAllReady) server().playAllReady(data.scene.id);
    },
    async note(n) {
      pendingNote = n;
      if (!data) return;
      if (data.bilingual && !notes.some((m) => m.id === n || m.num === n)) {
        const at = visit;
        const result = await server().api(notesUrl(data.translation ? 'eng' : 'vie', n)).catch(() => null);
        if (!result || visit !== at || pendingNote !== n) return;
        notes = result.notes;
      }
      toNote();
    },
    close() { if (id === null) return; leaveAll(); $('scriptView').hidden = true; },
    toggleDir, renderChangedNav, startPlay() { if (!data) return; if (sceneFilmView()) { const v = filmVideo(); if (v) { if (v.ended || v.currentTime >= filmDur() - 0.05) v.currentTime = 0; v.play().catch(() => {}); tickFilm(); } return; } if (audio?.play) play(); },
    isOpen() { return !!data; },
    unlock() { unlock(); },
    prefetchVoice,
    prefetchPic: (url, priority = 1) => enqueuePrefetch(url, priority),
    focusNote,
    cards,
    render,
    async refresh(force = false) {      // replies, taps and script changes made elsewhere
      if (!data) return;
      const language = data.translation ? 'eng' : 'vie';
      const at = visit, [s, n] = await Promise.all([server().api(scriptUrl(id, language)), server().api(data.bilingual ? notesUrl(language) : `/api/notes/${vid}`)]);
      if (visit !== at) return;
      const oldLines = [...data.lines];
      const state_ = (x) => JSON.stringify([verdicts[x.id], own[x.id], talk(x)]);
      const beforeState = new Map(oldLines.map((x) => [String(x.id), state_(x)]));
      const beforeSaid = new Map(oldLines.map((x) => [String(x.id), JSON.stringify(nowSaid(x))]));
      const beforeScript = new Map(oldLines.map((x) => [String(x.id), JSON.stringify([x.text || '', x.parts || null, x.earlier || null, x.kind || ''])]));
      const fresh = (s.script && s.script.lines) || [];
      const oldById = new Map(oldLines.map((x) => [String(x.id), x]));
      const sameShape = fresh.length === oldLines.length && fresh.every((x, i) => String(x.id) === String(oldLines[i].id));
      const merged = fresh.map((nx) => {
        const ox = oldById.get(String(nx.id));
        if (!ox) return nx;
        const keep = { t0: ox.t0, t1: ox.t1 };
        for (const k of Object.keys(ox)) if (!(k in nx) && !['t0', 't1', 'shots'].includes(k)) delete ox[k];
        Object.assign(ox, nx);
        if (!('t0' in nx) && keep.t0 !== undefined) ox.t0 = keep.t0;
        if (!('t1' in nx) && keep.t1 !== undefined) ox.t1 = keep.t1;
        return ox;
      });
      if (sameShape) data.lines.forEach((x, i) => Object.assign(x, merged[i]));
      else data.lines = merged;
      if (s.version) ver = s.version;
      sigs = s.sigs || sigs; verdictSigs = s.verdict_sigs || sigs; hist = s.history || hist;
      verdicts = s.verdicts; notes = n.notes; own = s.wording || {};
      // a half-typed draft stays on the words it was typed into; if they are gone, it follows the line
      for (const x of data.lines) {
        if (beforeScript.get(String(x.id)) === JSON.stringify([x.text || '', x.parts || null, x.earlier || null, x.kind || ''])) continue;
        const cand = [x.text || '', oldWords(x), ...((own[x.id]?.earlier) || [])];
        for (const [k, text] of [...edits]) {
          if (!k.startsWith(`${x.id}|`)) continue;
          if (cand.some((w) => same(w) === same(k.slice(String(x.id).length + 1)))) continue;
          edits.delete(k);
          const nk = `${x.id}|${x.text || ''}`;
          if (!edits.has(nk)) edits.set(nk, text);
        }
      }
      keepEdits();
      toNote();
      if (audio === live) retime();
      if (!sameShape) {
        const keep = $('sScroll').scrollTop;
        render(); $('sScroll').scrollTop = keep;
        return;
      }
      data.lines.forEach((x) => {
        const id = String(x.id);
        const scriptChanged = beforeScript.get(id) !== JSON.stringify([x.text || '', x.parts || null, x.earlier || null, x.kind || '']);
        const stateChanged = beforeState.get(id) !== state_(x);
        if (!force && !scriptChanged && !stateChanged) return;
        const saidChanged = beforeSaid.get(id) !== JSON.stringify(nowSaid(x));
        if (saidChanged) { live.stale(x); pump(); }
        redraw(x);
      });
      if (force && openId != null) versionsCard(true);
    },
  };
})();

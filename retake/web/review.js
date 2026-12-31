/* Retake review page: the person pauses, marks a point or draws on the frame, writes, and the note lands as JSON
   next to the video (see retake/store.py). No build step, no dependencies. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const CFG = window.RETAKE || { base: '', title: 'Retake', owner: false };

  // ---------------------------------------------------------------- words (English + Portuguese)
  const WORDS = {
    en: {
      back: 'All videos', help: 'How it works', close: 'Close', videos: 'videos', lead: 'Pick a video, pause where something should change, mark the spot and write. Your notes reach the editor right away.',
      emptyListQ: 'No videos here yet.', emptyListA: 'They show up here as soon as they are added to the project.',
      emptyOwnerQ: 'Put the videos in this folder:', emptyOwnerA: (f, v, base) => `They show up here by themselves. ${f} becomes version ${v} of “${base}”.`, loadFailed: 'Could not open this project. The link may be off. Trying again…',
      preparing: 'Preparing a light copy of this video. It will play in a moment.',
      tPin: 'Point', tPen: 'Pen', tArrow: 'Arrow', tBox: 'Box', tCircle: 'Circle', cRed: 'Red', cYellow: 'Yellow', cBlue: 'Blue', undo: 'Undo last drawing (⌘Z)',
      playPause: 'Play / pause (space)', back1s: 'Back 1 second (shift ←)', back1f: 'Back 1 frame (←)', fwd1f: 'Forward 1 frame (→)', fwd1s: 'Forward 1 second (shift →)', speed: 'Speed', loop: 'Repeat the marked range (\\)',
      tlHint: 'Tap or drag to move · dots are notes', notePh: 'What should change here? E.g. the caption covers the face; the cut comes too early.',
      rangeStart: 'Range start', rangeEnd: 'Range end', add: 'Add note', at: 'at', notes: 'Notes', fPending: 'To do', fFixed: 'Fixed', fAll: 'All', notRight: 'still not right', before: 'before', noneForYou: 'Nothing for you here.', onIt2: (who, n) => `${who} is on it: ${n}`,
      nameQ: 'What is your name?', nameWhy: 'It shows on your notes, so the editor knows who asked.', namePh: 'Your name', continue: 'Continue',
      helpTitle: 'How it works', frame: 'frame', range: 'range', drawing: 'drawing', drawings: 'drawings', point: 'point', remove: 'Remove',
      edit: 'Edit', saveChange: 'Save change', changing: (i) => `Changing note ${i}`, onIt: (w) => `${w} is on it`, gone: (v) => `This shot isn't in v${v}`, stillLoading: 'The picture is still loading. Try again in a moment.',
      waiting: 'Waiting for you', nothing: 'Nothing is waiting.', older: (n) => `Older (${n})`, openN: (n) => `${n} open note${n === 1 ? '' : 's'}`, toCheck: (n) => `${n} fixed`, isNew: 'new', seen: 'seen', took: 'Taken, being worked on', saved1: 'Answer saved', lockIt: 'lock it', notYet: 'not yet', locked: 'locked', lockedCount: (n, t) => `${n} of ${t} locked`, undoOne: 'Undo', k_film: 'film', k_picture: 'picture', k_sound: 'sound', k_question: 'question', fit: 'Fit width', show: 'Show', tMove: 'Move', picHint: 'Drag to draw. Scroll to move, pinch or ⌘ + scroll to zoom. On a phone: one finger moves until you pick a tool; two fingers move and zoom.', soundHint: 'Tap for a moment, drag for a stretch.',
      whatPh: 'What should change here?', end: 'end', closeAsk: 'Close', fitAll: 'Fit', foldTitle: 'Hide or show the notes (S)', filmTop: 'Watch the film', playAll: 'Play all from here', playAllTop: 'Play all', needsHead: 'Needs your answer', questionsHead: 'Open story questions',
      film: 'Film', openFilm: 'Open the film', answered: 'Answered', change: 'change', notesLine: (a, b, c) => `${a} note${a === 1 ? '' : 's'}${b ? `: ${b} to do` : ''}${c ? `${b ? ', ' : ': '}${c} fixed, check them` : ''}`,
      loadingV: (v) => `Loading v${v}…`, failedV: (v) => `Can't load v${v}`,
      earlier: (n) => `${n} earlier`, fewer: 'fewer', keptUnsent: 'Kept. Not sent yet.', discard: 'Discard', why: 'Why (optional)', bringBack: 'Bring back', s_discarded: 'discarded', discardedN: (n) => `Discarded (${n})`, sendNow: 'Send now', addQueue: 'Add to queue', notSent: (n) => `${n} note${n === 1 ? '' : 's'} not sent`, send: 'Send', waitingMark: 'not sent', sentRound: (r, n) => `Sent · round ${r}, ${n} items`, sentBut: (r, n, f) => `Round ${r}: ${n} sent, ${f} could not be`, qKind: { discard: 'discard', verdict: 'verdict', answer: 'answer', choose: 'choice', wording: 'words', tried: 'heard, not chosen', status: 'state', note: 'note', reply: 'reply' }, whichWords: 'Which words?', whichPictures: 'Which pictures?', theBoard: 'The board', script: (n) => `Script · ${n} lines`, newAnswer: 'new answer', noteNo: (n) => `note ${n}`, atTime: (t) => `at ${t}`, playOne: 'Play', backThere: '‹ back to the line', newApp: "There's a new version of this page: reload", reload: 'Reload',
      s_open: 'Open', s_fixed: 'Fixed, check it', s_approved: 'Approved', s_still_there: 'Still there',
      approve: 'Approve', stillThere: 'Still there', markFixed: 'Mark fixed', reopen: 'Reopen', reply: 'Reply', send: 'Send', replyPh: 'Write a reply',
      checkFixes: (n) => `Check ${n} fix${n === 1 ? '' : 'es'}`, checking: (i, n) => `Checking fix ${i} of ${n}`, playHere: 'Play here', skip: 'Skip', stop: 'Stop', compareAB: 'Before ⇄ now',
      pendingOf: (p, n) => `${p} to do of ${n}`, noNotes: 'No notes yet. Pause where something should change, tap the video to mark the spot, write and add.', noneHere: 'No notes in this filter.',
      writeFirst: 'Write the note first', saved: 'Saved. The editor already has it.', notSaved: 'Not saved: the link stopped working. Tell the person who sent it.', imageFailed: 'Note saved, but not the picture of the frame',
      updated: 'Notes updated', newVersion: (v) => `Version ${v} arrived`, open: 'Open', allChecked: 'Done, all checked', startFirst: 'Mark the start first', markRange: 'Mark start and end to repeat',
      compare: (v) => `Compare with v${v}`, comparing: (v) => `Comparing with v${v}`, now: 'now', before: 'before', latest: 'latest', fixedIn: (v) => `fixed in v${v}`, onV: (v) => `on v${v}`,
      deleteQ: 'Tap again to delete', tooFast: 'Too many notes in a short time. Wait a minute and try again.', mutedOn: 'Sound off', mutedOff: 'Sound on', speedTo: (s) => `Speed ${s}×`, you: 'you', version: 'Version',
      steps: ['Pick a video. The newest version opens first.', 'Pause where something should change. Tap the video to mark the spot, or draw with the pen, arrow, box or circle.', 'If the problem lasts a while, mark the start and the end of the range.', 'Write what should change and tap <b>Add note</b>. It is saved right away, with a picture of the frame.', 'When the editor fixes something, the note turns <b>Fixed</b>. Tap <b>Check fixes</b> to see each one, and approve it or say it is still there. Use <b>Compare</b> and drag the white line to see before and after.'],
      keys: [['space / K', 'play / pause'], ['← →', 'one frame back / forward'], ['↑ ↓', 'previous / next cut'], ['S', 'hide / show the notes'], ['⌘ scroll', 'zoom the timeline'], ['shift + ← →', 'one second'], ['[ ]', 'slower / faster'], [', .', 'previous / next note'], ['I O', 'range start / end · \\ repeat it'], ['N', 'write a note at this frame'], ['V P A R E', 'point, pen, arrow, box, circle'], ['⌘ Z', 'undo the last drawing'], ['Esc', 'drop the point, drawing and range'], ['B', 'comparing: show only before / now'], ['Y', 'checking fixes: approve and go to the next'], ['M · F', 'sound · full screen'], ['?', 'this help']],
      ago: { now: 'just now', m: 'min ago', h: 'h ago', d: 'd ago' },
    },
    pt: {
      back: 'Todos os vídeos', help: 'Como funciona', close: 'Fechar', videos: 'vídeos', lead: 'Escolha um vídeo, pause onde algo deve mudar, marque o lugar e escreva. Suas notas chegam na hora para quem edita.',
      emptyListQ: 'Ainda não há vídeos aqui.', emptyListA: 'Eles aparecem aqui assim que entram no projeto.',
      emptyOwnerQ: 'Coloque os vídeos nesta pasta:', emptyOwnerA: (f, v, base) => `Eles aparecem aqui sozinhos. ${f} vira a versão ${v} de “${base}”.`, loadFailed: 'Não consegui abrir este projeto. O link pode estar desligado. Tentando de novo…',
      preparing: 'Preparando uma cópia leve deste vídeo. Já já ele toca.',
      tPin: 'Ponto', tPen: 'Caneta', tArrow: 'Seta', tBox: 'Caixa', tCircle: 'Círculo', cRed: 'Vermelho', cYellow: 'Amarelo', cBlue: 'Azul', undo: 'Desfazer o último desenho (⌘Z)',
      playPause: 'Tocar / pausar (espaço)', back1s: 'Voltar 1 segundo (shift ←)', back1f: 'Voltar 1 quadro (←)', fwd1f: 'Avançar 1 quadro (→)', fwd1s: 'Avançar 1 segundo (shift →)', speed: 'Velocidade', loop: 'Repetir o trecho marcado (\\)',
      tlHint: 'Toque ou arraste para ir · bolinhas são notas', notePh: 'O que mudar aqui? Ex.: a legenda cobre o rosto; o corte vem cedo demais.',
      rangeStart: 'Início do trecho', rangeEnd: 'Fim do trecho', add: 'Adicionar nota', at: 'em', notes: 'Notas', fPending: 'A fazer', fFixed: 'Corrigidas', fAll: 'Todas', notRight: 'ainda não está certo', before: 'antes', noneForYou: 'Nada para você aqui.', onIt2: (who, n) => `${who} está vendo: ${n}`,
      nameQ: 'Qual é o seu nome?', nameWhy: 'Ele aparece nas suas notas, para quem edita saber quem pediu.', namePh: 'Seu nome', continue: 'Continuar',
      helpTitle: 'Como funciona', frame: 'quadro', range: 'trecho', drawing: 'desenho', drawings: 'desenhos', point: 'ponto', remove: 'Tirar',
      edit: 'Editar', saveChange: 'Salvar mudança', changing: (i) => `Mudando a nota ${i}`, onIt: (w) => `${w} está nisso`, gone: (v) => `Este plano não está na v${v}`, stillLoading: 'A imagem ainda está carregando. Tente de novo.',
      waiting: 'Esperando você', nothing: 'Nada esperando.', older: (n) => `Antigos (${n})`, openN: (n) => `${n} nota${n === 1 ? '' : 's'} aberta${n === 1 ? '' : 's'}`, toCheck: (n) => `${n} corrigidas, confira`, isNew: 'novo', seen: 'visto', took: 'Já em andamento', saved1: 'Resposta salva', lockIt: 'travar', notYet: 'ainda não', locked: 'travada', lockedCount: (n, t) => `${n} de ${t} travadas`, undoOne: 'Desfazer', k_film: 'filme', k_picture: 'imagem', k_sound: 'som', k_question: 'pergunta', fit: 'Largura', show: 'Ver', tMove: 'Mover', picHint: 'Arraste para desenhar. Role para mover, pinça ou ⌘ + rolar para zoom. No celular: um dedo move até escolher uma ferramenta; dois dedos movem e dão zoom.', soundHint: 'Toque para um momento, arraste para um trecho.',
      whatPh: 'O que mudar aqui?', end: 'fim', closeAsk: 'Fechar', fitAll: 'Tudo', foldTitle: 'Esconder ou mostrar as notas (S)', filmTop: 'Ver o filme', playAll: 'Reproduzir tudo daqui', playAllTop: 'Reproduzir tudo', needsHead: 'Precisa da sua resposta', questionsHead: 'Perguntas abertas da história',
      film: 'Filme', openFilm: 'Abrir o filme', answered: 'Respondidas', change: 'mudar', notesLine: (a, b, c) => `${a} nota${a === 1 ? '' : 's'}${b ? `: ${b} a fazer` : ''}${c ? `${b ? ', ' : ': '}${c} corrigidas, confira` : ''}`,
      loadingV: (v) => `Carregando v${v}…`, failedV: (v) => `Não consegui carregar a v${v}`,
      earlier: (n) => `${n} anteriores`, fewer: 'menos', keptUnsent: 'Guardado. Ainda não enviado.', discard: 'Descartar', why: 'Por quê (opcional)', bringBack: 'Trazer de volta', s_discarded: 'descartado', discardedN: (n) => `Descartados (${n})`, sendNow: 'Enviar agora', addQueue: 'Pôr na fila', notSent: (n) => `${n} nota${n === 1 ? '' : 's'} não enviada${n === 1 ? '' : 's'}`, send: 'Enviar', waitingMark: 'não enviado', sentRound: (r, n) => `Enviado · rodada ${r}, ${n} itens`, sentBut: (r, n, f) => `Rodada ${r}: ${n} enviados, ${f} não deu`, qKind: { discard: 'descartar', verdict: 'veredito', answer: 'resposta', choose: 'escolha', wording: 'texto', tried: 'ouvido, não escolhido', status: 'estado', note: 'nota', reply: 'resposta' }, whichWords: 'Qual texto?', whichPictures: 'Quais imagens?', theBoard: 'O quadro', script: (n) => `Texto · ${n} falas`, newAnswer: 'resposta nova', noteNo: (n) => `nota ${n}`, atTime: (t) => `em ${t}`, playOne: 'Tocar', backThere: '‹ voltar à linha', newApp: 'Há uma versão nova desta página: recarregue', reload: 'Recarregar',
      s_open: 'Aberta', s_fixed: 'Corrigida, confira', s_approved: 'Aprovada', s_still_there: 'Ainda está lá',
      approve: 'Aprovar', stillThere: 'Ainda está lá', markFixed: 'Marcar corrigida', reopen: 'Reabrir', reply: 'Responder', send: 'Enviar', replyPh: 'Escreva uma resposta',
      checkFixes: (n) => `Conferir ${n} correç${n === 1 ? 'ão' : 'ões'}`, checking: (i, n) => `Conferindo correção ${i} de ${n}`, playHere: 'Tocar aqui', skip: 'Pular', stop: 'Sair', compareAB: 'Antes ⇄ agora',
      pendingOf: (p, n) => `${p} a fazer de ${n}`, noNotes: 'Nenhuma nota ainda. Pause onde algo deve mudar, toque no vídeo para marcar o lugar, escreva e adicione.', noneHere: 'Nenhuma nota neste filtro.',
      writeFirst: 'Escreva a nota primeiro', saved: 'Salvo. Quem edita já recebeu.', notSaved: 'Não salvou: o link parou de funcionar. Avise quem mandou.', imageFailed: 'A nota foi salva, mas a foto do quadro não',
      updated: 'Notas atualizadas', newVersion: (v) => `Chegou a versão ${v}`, open: 'Abrir', allChecked: 'Pronto, todas conferidas', startFirst: 'Marque o início antes do fim', markRange: 'Marque início e fim para repetir',
      compare: (v) => `Comparar com v${v}`, comparing: (v) => `Comparando com v${v}`, now: 'agora', before: 'antes', latest: 'mais nova', fixedIn: (v) => `corrigida na v${v}`, onV: (v) => `na v${v}`,
      deleteQ: 'Toque de novo para apagar', tooFast: 'Muitas notas em pouco tempo. Espere um minuto e tente de novo.', mutedOn: 'Sem som', mutedOff: 'Com som', speedTo: (s) => `Velocidade ${s}×`, you: 'você', version: 'Versão',
      steps: ['Escolha um vídeo. A versão mais nova abre primeiro.', 'Pause onde algo deve mudar. Toque no vídeo para marcar o lugar, ou desenhe com caneta, seta, caixa ou círculo.', 'Se o problema dura um tempo, marque o início e o fim do trecho.', 'Escreva o que mudar e toque em <b>Adicionar nota</b>. Fica salvo na hora, com a foto do quadro.', 'Quando quem edita corrigir, a nota vira <b>Corrigida</b>. Toque em <b>Conferir correções</b> para ver cada uma e aprovar ou dizer que ainda está lá. Use <b>Comparar</b> e arraste a linha branca para ver antes e depois.'],
      keys: [['espaço / K', 'tocar / pausar'], ['← →', 'um quadro para trás / para frente'], ['↑ ↓', 'corte anterior / próximo'], ['S', 'esconder / mostrar as notas'], ['⌘ scroll', 'zoom na linha do tempo'], ['shift + ← →', 'um segundo'], ['[ ]', 'mais devagar / mais rápido'], [', .', 'nota anterior / próxima'], ['I O', 'início / fim do trecho · \\ repetir'], ['N', 'escrever nota neste quadro'], ['V P A R E', 'ponto, caneta, seta, caixa, círculo'], ['⌘ Z', 'desfazer o último desenho'], ['Esc', 'descartar ponto, desenho e trecho'], ['B', 'comparando: só antes / agora'], ['Y', 'conferindo: aprovar e ir para a próxima'], ['M · F', 'som · tela cheia'], ['?', 'esta ajuda']],
      ago: { now: 'agora', m: 'min atrás', h: 'h atrás', d: 'd atrás' },
    },
  };
  const qlang = new URLSearchParams(location.search).get('lang');
  const LANG = qlang && WORDS[qlang] ? qlang : ((navigator.language || 'en').toLowerCase().startsWith('pt') ? 'pt' : 'en');
  const W = WORDS[LANG];
  document.documentElement.lang = LANG === 'pt' ? 'pt-BR' : 'en';
  document.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = W[el.dataset.i18n]));
  document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = W[el.dataset.i18nTitle]; el.setAttribute('aria-label', W[el.dataset.i18nTitle]); });
  document.querySelectorAll('[data-i18n-label]').forEach((el) => el.setAttribute('aria-label', W[el.dataset.i18nLabel]));
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => (el.placeholder = W[el.dataset.i18nPh]));

  // ---------------------------------------------------------------- state
  const T = window.TIMING;
  const v = $('v'), v2 = $('v2'), stage = $('stage'), ov = $('ov'), tl = $('tl'), txt = $('txt');
  let project = null, video = null, ver = null, cmpVer = null;
  let notes = [], notesMtime = 0;
  let author = '';
  try { author = localStorage.getItem('retake-author') || ''; } catch {}
  // a random id kept by this browser: only the browser that wrote a note can delete it (the server keeps a hash)
  let browserId = '';
  try { browserId = localStorage.getItem('retake-browser') || ''; } catch {}
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(browserId)) {
    const b = new Uint8Array(16); crypto.getRandomValues(b);
    browserId = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    try { localStorage.setItem('retake-browser', browserId); } catch {}
  }
  let tool = 'arrow', color = '#FF4D3A';
  let draft = { pin: null, shapes: [] }, live = null;
  let range = { a: null, b: null }, loopOn = false, selected = null;
  let cmp = { x: 0.5, solo: false };
  let tour = null, filter = 'pend', wave = null;
  const STCOL = () => { const s = getComputedStyle(document.documentElement); return { open: s.getPropertyValue('--accent').trim() || '#2F6BFF', fixed: '#1D1D1F', approved: '#34C759', still_there: '#FF3B30' }; };

  const fps = () => (ver && ver.fps) || 30;
  const pad = (x, n = 2) => String(x).padStart(n, '0');
  const fmt = (t) => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = t - m * 60; return `${pad(m)}:${pad(s.toFixed(2), 5)}`; };
  const frameOf = (t) => T.frameOf(t, fps());
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ago = (iso) => {
    const d = (Date.now() - new Date(iso).getTime()) / 1000; if (!isFinite(d)) return '';
    if (d < 60) return W.ago.now; if (d < 3600) return `${Math.floor(d / 60)} ${W.ago.m}`; if (d < 86400) return `${Math.floor(d / 3600)} ${W.ago.h}`; return `${Math.floor(d / 86400)} ${W.ago.d}`;
  };
  const X_ICON = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  let toastT = null;
  function toast(msg, opts = {}) {
    if (justQueued && (msg === W.saved || msg === W.saved1)) msg = W.keptUnsent;
    const el = $('toast'); el.className = 'toast' + (opts.warn ? ' warn' : ''); el.innerHTML = ''; el.append(document.createTextNode(msg));
    if (opts.action) { const b = document.createElement('button'); b.textContent = opts.action[0]; b.onclick = () => { el.hidden = true; opts.action[1](); }; el.append(b); }
    el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (el.hidden = true), opts.ms || 2600);
  }

  // ---------------------------------------------------------------- server
  const getCache = new Map();
  const clone = (x) => (typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));
  async function api(path, body) {
    const who = { 'X-Retake-Browser': browserId, 'X-Retake-Name': encodeURIComponent(author) };
    if (!body) {
      const prev = getCache.get(path);
      if (prev) who['If-None-Match'] = prev.etag;
      const r = await fetch(CFG.base + path, { cache: 'no-store', headers: who });
      if (r.status === 304 && prev) return clone(prev.json);
      const j = await r.json().catch(() => ({}));
      if (r.status === 429) throw new Error(W.tooFast);
      if (!r.ok) throw Object.assign(new Error(j.error || r.status), { status: r.status, body: j });
      const etag = r.headers.get('ETag');
      if (etag) getCache.set(path, { etag, json: j });
      return j;
    }
    const r = await fetch(CFG.base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429) throw new Error(W.tooFast);
    if (!r.ok) throw Object.assign(new Error(j.error || r.status), { status: r.status, body: j });
    return j;
  }
  // which sound: the language code is remembered, the track number is looked up in each version
  let lang = '';
  try { lang = localStorage.getItem('retake-lang') || ''; } catch {}
  const LANGS = { vie: 'Tiếng Việt', eng: 'English' };
  function rememberLang(l) {
    lang = l;
    try { localStorage.setItem('retake-lang', l); } catch {}
  }
  function languageTabs(languages, active, select) {
    const tabs = document.createElement('div'); tabs.className = 'tabs languages'; tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', 'Language');
    for (const l of languages) {
      const b = document.createElement('button'), on = l === active; b.textContent = LANGS[l] || l; b.className = on ? 'on' : ''; b.setAttribute('aria-pressed', on);
      b.onclick = () => { if (!on) select(l); };
      tabs.append(b);
    }
    return tabs;
  }
  const track = (vid, n) => Math.max(0, (project?.videos.find((x) => x.id === vid)?.versions.find((y) => y.v === n)?.langs || []).indexOf(lang));
  const curLang = () => (ver?.langs || [])[track(video.id, ver.v)];
  const mediaUrl = (vid, n) => `${CFG.base}/media/${vid}/${n}` + (track(vid, n) ? `?a=${track(vid, n)}` : '');
  let switching = false;
  // the new file shows black until it has sought: hold the old picture, and take no drawing or note meanwhile
  function setLang(l) {
    if (switching || l === curLang()) return;
    rememberLang(l);
    const t = v.currentTime, playing = !v.paused, rate = v.playbackRate, hold = document.createElement('canvas');
    v.pause(); switching = true; updateAdd();
    hold.className = 'hold'; hold.width = v.videoWidth; hold.height = v.videoHeight; hold.getContext('2d').drawImage(v, 0, 0);
    hold.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain';
    hold.style.transformOrigin = '0 0'; hold.style.transform = v.style.transform; stage.insertBefore(hold, ov); ov.style.pointerEvents = 'none';
    const done = () => { switching = false; updateAdd(); hold.remove(); ov.style.pointerEvents = ''; if (playing) v.play().catch(() => {}); };
    v.addEventListener('loadedmetadata', () => { v.playbackRate = rate; v.addEventListener('seeked', () => requestAnimationFrame(done), { once: true }); v.currentTime = t; }, { once: true });
    v.src = mediaUrl(video.id, ver.v); loadWave(); renderVers();
  }
  const thumbUrl = (vid, n) => `${CFG.base}/thumb/${vid}/${n}`;

  async function loadProject() {
    project = await api('/api/project');
    loadInbox().catch(() => {});
    $('eyebrow').innerHTML = '<b>Retake</b>';
    document.title = `${project.title} · Retake`;
    return project;
  }

  // ---------------------------------------------------------------- the film's shots and lines; the same moment in another version
  const films = {}, maps = {};     // by "video/version" and "video/from/to"
  const keyOf = (x) => project.videos.find((y) => y.id === video.id).versions.find((y) => y.v === x);
  async function loadFilm() {
    const vid = video.id, ids = video.versions.map((y) => y.v);
    const want = ids.filter((n) => keyOf(n)?.film);
    await Promise.all([
      ...want.filter((n) => !films[`${vid}/${n}`]).map(async (n) => { films[`${vid}/${n}`] = await api(`/api/film/${vid}/${n}`); }),
      ...want.flatMap((a) => want.filter((b) => a !== b && !maps[`${vid}/${a}/${b}`]).map(async (b) => { maps[`${vid}/${a}/${b}`] = (await api(`/api/map/${vid}/${a}/${b}`)).segments; })),
    ]);
  }
  // the time of t (in version a) in version b; the same second when a version has no json; null when the shot is gone
  function moved(t, a, b) {
    if (a === b) return t;
    const segs = video && maps[`${video.id}/${a}/${b}`];
    return segs ? T.mapT(segs, t, fps()) : t;
  }
  // where a note is in the version on screen: where the fix was said to show, else the same moment
  const here = (n) => (n.look && n.look.t != null && n.look.v === ver.v ? n.look.t : moved(n.t, n.version, ver.v) ?? n.t);
  const posterUp = () => !$('poster').hidden;
  function showPoster() {
    const on = ver.poster != null;
    $('poster').hidden = !on; if (on) $('poster').src = `${CFG.base}/poster/${video.id}/${ver.v}`;
    if (on) tick();
  }
  const hidePoster = () => { if ($('poster').hidden) return; $('poster').hidden = true; tick(); };
  // a tap on the poster goes to that very picture, so what is drawn on is what gets saved
  function leavePoster() { if (!posterUp()) return; const t = ver.poster; v.addEventListener('seeked', hidePoster, { once: true }); v.currentTime = t; }
  v.addEventListener('play', hidePoster);
  v.addEventListener('seeking', () => { if (posterUp() && Math.abs(v.currentTime - ver.poster) > 0.01) hidePoster(); });
  function showNow() {
    const code = curLang() === 'eng' ? 'en' : 'vi';
    const f = video && ver && films[`${video.id}/${ver.v}`], d = f && (f[code] || f.vi);
    $('now').hidden = !d; if (!d) return;
    const t = posterUp() ? ver.poster : v.currentTime;
    let shot = ''; for (const [s, name] of d.shots) if (s <= t + 0.001) shot = name.replace(/^\d+ /, '');
    const k = d.lines.findIndex(([a, b]) => t >= a && t <= b + 0.3), line = k < 0 ? '' : d.texts[k];
    if ($('nowShot').textContent !== shot) $('nowShot').textContent = shot;
    if ($('nowLine').textContent !== line) $('nowLine').textContent = line;
    lightLine(k);
  }
  // the film of a scene has its words beside it: a tap goes there
  function showLines() {
    const d = filmNow(), box = $('filmLines'), on = !!d?.texts?.length && !!window.SCENE.sceneOf()?.films.includes(video.id);
    box.hidden = !on; if (!on) return;
    const key = `${video.id}/${ver.v}/${curLang()}`; if (box.dataset.key === key) return; box.dataset.key = key;
    $('filmLinesSum').textContent = W.script(d.texts.length);
    $('filmLinesList').replaceChildren(...d.texts.map((t, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.title = fmt(d.lines[i][0]); b.onclick = () => { hidePoster(); seekTo(T.mid(d.lines[i][0] + 0.001, fps())); }; return b; }));
    litLine = -1; showNow();
  }
  let litLine = -1;
  function lightLine(k) {
    if (k === litLine || $('filmLines').hidden) return; litLine = k;
    const list = $('filmLinesList'); list.querySelector('.on')?.classList.remove('on');
    const b = k >= 0 && list.children[k]; if (!b) return;
    b.classList.add('on'); list.scrollTop = b.offsetTop - list.offsetTop - list.clientHeight / 3;
  }
  { const box = $('filmLines'); try { box.open = localStorage.getItem('retake-lines') !== '0' && !matchMedia('(max-width: 900px)').matches; } catch {} $('filmLinesSum').onclick = () => { try { localStorage.setItem('retake-lines', box.open ? '0' : '1'); } catch {} }; }
  // the picture can only be saved once the file has it: wait for loading and seeking to finish
  async function settle() {
    if (isPic()) { try { await pic.decode(); return true; } catch { toast(W.stillLoading, { warn: true }); return false; } }
    if (posterUp()) leavePoster();
    for (let i = 0; i < 300; i++) { if (!switching && T.ready(v)) return true; await new Promise((r) => setTimeout(r, 100)); }
    toast(W.stillLoading, { warn: true, ms: 5000 }); return false;
  }

  // ---------------------------------------------------------------- name
  // the sheets are modal <dialog>s: the browser keeps the focus inside, closes on Esc and gives the focus back
  document.querySelectorAll('dialog').forEach((d) => (d.onclick = (e) => { if (e.target === d) d.close(); }));
  function askName(then) {
    $('nameIn').value = author; $('nameSheet').showModal();
    $('nameForm').onsubmit = (e) => {
      e.preventDefault(); const n = $('nameIn').value.trim(); if (!n) return;
      author = n; try { localStorage.setItem('retake-author', n); } catch {}
      $('nameSheet').close(); showWho(); if (video) loadNotes(true); if (then) then();      // notes brought over are yours by name
    };
  }
  function showWho() { const b = $('whoBtn'); b.hidden = !author; b.textContent = author; b.title = W.nameQ; }
  $('whoBtn').onclick = () => askName();

  // ---------------------------------------------------------------- routing (#/<video>/<version>)
  const opened = {};
  // #/item/note/N: the item with that note open and in view
  let wantNote = null;
  function toNote() {
    if (!wantNote || !video || video.id !== wantNote.item) return;
    if (!ver) { const n = wantNote.n; wantNote = null; return window.SCRIPT.note(n); }
    const note = notes.find((x) => x.id === wantNote.n); if (!note) return;      // not loaded yet
    wantNote = null;
    if (!visible(note)) document.querySelector('#filt [data-f=all]').click();
    shownSel = null; goNote(note);
    if (!isPic() && v.readyState < 1) v.addEventListener('loadedmetadata', () => goNote(note), { once: true });
  }
  function route() {
    window.SCENE.header();
    openThingFor(location.hash);
    const m = location.hash.match(/^#\/([a-z0-9-]+)(?:\/v(\d+))?(?:\/note\/(-?\d+))?/), film = window.SCENE.filmFor(location.hash);
    if (m && film) m[1] = film;      // a scene that shows its film: the film's own page, notes and all
    wantNote = m?.[3] ? { item: m[1], n: +m[3] } : null;
    const hs = (location.hash.match(/^#\/(scene-[a-z0-9-]+)/) || [])[1];
    if (playAll && !playAllPending && playAllScene && hs && hs !== playAllScene) playAllCancel();
    if (m && project) {
      // bring the file in if it changed, and remember it was seen
      if (!opened[location.hash] || Date.now() - opened[location.hash] > 5000) {
        const at = location.hash; opened[at] = Date.now();
        const sceneHere = (location.hash.match(/^#\/(scene-[a-z0-9-]+)/) || [])[1];
        const opens = [api(`/api/open/${m[1]}`)];
        if (sceneHere && sceneHere !== m[1]) opens.push(api(`/api/open/${sceneHere}`).catch(() => {}));
        Promise.all(opens).then(async () => { project = await api('/api/project'); await loadInbox(); if (location.hash === at) route(); }).catch(() => {});
        if (!project.videos.some((x) => x.id === m[1])) return;
      }
      const vid = project.videos.find((x) => x.id === m[1]);
      if (vid) { openVideo(vid, m[2] ? +m[2] : null); return toNote(); }
    }
    if (m && !project) return;
    showList();
  }
  window.addEventListener('hashchange', route);
  $('back').onclick = () => { location.hash = ''; };

  // ---------------------------------------------------------------- list of videos
  function showList() {
    const tc = $('toolcol'); if (tc) tc.hidden = true;
    const sm = $('sceneMenu'); if (sm) sm.hidden = true;
    video = null; ver = null; tour = null; v.pause(); v.removeAttribute('src'); v.load(); window.SCRIPT.close();
    document.body.classList.remove('reviewing'); $('foldBtn').hidden = true; $('tip').hidden = true;
    $('listView').hidden = false; $('reviewView').hidden = true; $('back').hidden = true; $('vers').hidden = true;
    $('h1').textContent = W.waiting; if (project) $('eyebrow').textContent = project.title;
    document.title = `${W.waiting} · Retake`;
    const at = listAt;
    listKey = ''; renderList(); showHome(); window.scrollTo(0, at);
    loadInbox().then(async () => { project = await api('/api/project'); if (!video) { listKey = ''; renderList(); showHome(); window.scrollTo(0, at); } }).catch(() => {});
  }
  let inbox = null, listKey = '';
  const rowOf = (id) => inbox && [...(inbox.main ? [inbox.main] : []), ...inbox.items, ...inbox.older, ...(inbox.replaced || []), ...(inbox.discarded || [])].find((x) => x.id === id);
  const answeredBoard = (r) => !!r.questions && r.questions.every((q) => rowOf(q.id)?.answer);
  let listTurn = 0;
  // an answer given while the list is on its way wins over it
  async function loadInbox() { const n = ++listTurn, x = await api('/api/list'); if (n === listTurn) inbox = x; return inbox; }
  function choiceButtons(r, own) {
    const box = document.createElement('div'); box.className = 'choices';
    const taken = r.answer && r.answer.taken;
    for (const c of r.choices) {
      const b = document.createElement('button'), on = r.answer && r.answer.choice === c;
      b.className = 'btn small' + (on ? ' on' : '') + (on && r.answer.queued ? ' queued' : ''); b.textContent = c; b.disabled = !!taken; b.setAttribute('aria-pressed', !!on);
      b.onclick = (e) => { e.stopPropagation(); choose(r, c); };
      box.append(b);
    }
    if (taken) { const s = document.createElement('small'); s.textContent = W.took; box.append(s); }
    if (own && !r.discarded) box.append(discarder(r.id));
    return box;
  }
  async function choose(r, c) {
    if (!author) { askName(() => choose(r, c)); return; }
    // the list may have been loaded again since this button was drawn: write on the row that's there now, and at once
    const was = r.answer, set = (x) => { listTurn++; r.answer = x; const now = rowOf(r.id); if (now) now.answer = x; };
    const draw = () => { listKey = ''; if (video) renderAsk(); else renderList(); };
    changing.delete(r.id); set({ ...was, choice: c }); draw();
    try { set((await post(`/api/answer/${r.id}`, { choice: c, author })).answer); toast(W.saved1); } catch { set(was); await loadInbox().catch(() => {}); }
    draw();
  }
  async function answerAsk(a, choice, row) {
    if (!author) return askName(() => answerAsk(a, choice, row));
    row.querySelectorAll('.choices button').forEach((k) => { k.disabled = true; k.classList.toggle('on', k.textContent === choice); });
    try { await post(`/api/choose/${a.id}`, { note: a.note, reply: a.reply, choice, author }); toast(W.saved1); } catch {}
    await loadInbox().catch(() => {}); listKey = ''; renderList();
  }
  // the main film: always on top, whatever is newer
  function hero(r) {
    const d = document.createElement('div'); d.className = 'hero'; d.dataset.id = r.id;
    d.innerHTML = `<button class="pic0" tabindex="-1" aria-hidden="true"></button><div class="b"><div class="ti"></div><div class="me"></div><div class="nn"></div><button class="btn primary go"></button></div>`;
    d.querySelector('.ti').textContent = r.title; d.querySelector('.me').textContent = [r.version && `v${r.version}`, r.text].filter(Boolean).join(' · ');
    d.querySelector('.nn').textContent = r.total ? W.notesLine(r.total, r.open, r.fixed) : '';
    const x = project.videos.find((y) => y.id === r.id), ver0 = x?.versions.find((y) => y.v === r.version);
    if (ver0) d.querySelector('.pic0').style.backgroundImage = `url("${encodeURI(ver0.poster != null ? `${CFG.base}/poster/${r.id}/${r.version}` : thumbUrl(r.id, r.version))}")`;
    d.querySelector('.go').textContent = x && x.kind !== 'film' ? W.open : W.openFilm;
    if (r.choices.length) d.querySelector('.b').append(choiceButtons(r, true));
    d.querySelector('.go').onclick = d.querySelector('.pic0').onclick = () => { location.hash = `#/${r.id}`; };
    return d;
  }
  // an answered item is one line: what, and what was said; a tap on the answer brings the buttons back
  const changing = new Set();
  function folded(r) {
    const d = document.createElement('div'); d.className = 'done-i'; d.dataset.id = r.id;
    const t = document.createElement(r.kind === 'question' ? 'span' : 'a'); t.className = 'ti'; t.textContent = r.title; if (r.kind !== 'question') t.href = `#/${r.id}`;
    const said = document.createElement('button'); said.className = 'said'; said.textContent = `${r.answer.choice}${r.answer.taken ? ' ✓' : ''}`; said.title = r.answer.taken ? W.took : W.change;
    said.onclick = () => { changing.has(r.id) ? changing.delete(r.id) : changing.add(r.id); listKey = ''; renderList(); };
    d.append(t, said); if (changing.has(r.id)) d.append(choiceButtons(r));
    return d;
  }
  function clockOf(t) { const m = Math.floor((t || 0) / 60), sec = Math.floor((t || 0) % 60); return `${m}:${String(sec).padStart(2, '0')}`; }
  function isDupAsk(a) { return a && a.id === 'script-part-2' && (a.note === 46 || a.note === 47); }
  function versionOf(id) {
    const pv = project?.videos?.find((x) => x.id === id); if (!pv) return null;
    const vv = [...(pv.versions || [])].reverse().find((y) => y.v === pv.latest) || (pv.versions || []).at(-1);
    return vv ? { vv, v: vv.v } : null;
  }
  const smallUrl = (h) => `${CFG.base}/small/${h}`;
  function sceneLabelFor(o) {
    if (!o) return '';
    const sid = o.id || o.scene || o.page || '';
    const m0 = String(sid).match(/^(?:scene-)?(S\d+[a-z]?)\b/i) || String(o.page || '').match(/^scene-(s\d+[a-z]?)\b/i);
    if (m0) return m0[1].toUpperCase();
    const text = [o.title, o.text, o.pic, o.picture, o.shot].filter(Boolean).join(' ');
    const m = text.match(/\bS(\d+[a-z]?)[-\s]/i);
    return m ? `S${m[1].toUpperCase()}` : '';
  }
  function withPic(th, src, ph, alt = '', cover = false) {
    if (ph) { const p = document.createElement('span'); p.className = 'ph'; p.textContent = ph; th.append(p); }
    if (!src) return;
    const im = new Image(); im.alt = alt; im.decoding = 'async';
    if (!cover) im.loading = 'lazy';
    const show = () => im.classList.add('ready');
    im.onload = show;
    im.onerror = () => im.classList.remove('ready');
    im.src = src;
    if (im.complete && im.naturalWidth) show();
    th.append(im);
  }
  async function lockScene(sceneId, choice) {
    if (!author) return askName(() => lockScene(sceneId, choice));
    const id = `scene-${String(sceneId).toLowerCase()}`;
    const scenes = (inbox?.film?.parts || []).flatMap((p) => p.scenes || []);
    const sc = scenes.find((s) => `scene-${String(s.id).toLowerCase()}` === id);
    const prev = sc?.lock || '';
    const draw = (val) => {
      for (const s of scenes) if (`scene-${String(s.id).toLowerCase()}` === id) s.lock = val;
      window.SCENE?.markLock?.(sceneId, val);
      listKey = ''; renderList();
    };
    draw(choice);
    toast(W.saved1, { action: [W.undoOne, () => lockScene(sceneId, prev || 'not yet')], ms: 4000 });
    if (choice === 'not yet' && window.SCENE?.sceneOf?.()?.id === sceneId) window.SCRIPT?.focusNote?.();
    try {
      const r = await api(`/api/answer/${id}`, { choice, author });
      draw((r.answer && r.answer.choice) || choice);
      await loadQueue();
    } catch (e) { draw(prev); toast(e.message || W.notSaved, { warn: true }); }
  }
  function renderFilm() {
    const box = $('filmNow'), list = $('filmRows'), film = inbox?.film;
    if (!box || !list) return;
    const scenes = (film?.parts || []).flatMap((p) => p.scenes || []);
    box.hidden = !scenes.length;
    if (!scenes.length) { list.replaceChildren(); if ($('lockCount')) $('lockCount').textContent = ''; return; }
    $('filmHead').textContent = W.filmTop;
    if ($('lockCount')) $('lockCount').textContent = W.lockedCount(scenes.filter((s) => s.lock === 'locked').length, scenes.length);
    const top = $('playAllTop');
    top.textContent = `▶ ${W.playAllTop}`;
    top.onclick = () => { if (scenes[0]) playAllFrom(scenes[0].id); };
    const E = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
    list.replaceChildren(...scenes.map((sc) => {
      const sid = `scene-${String(sc.id).toLowerCase()}`;
      const href = `#/${sid}`;
      const locked = sc.lock === 'locked';
      const row = E('div', `filmrow${locked ? ' locked' : ''}`); row.dataset.scene = sc.id; row.tabIndex = 0; row.setAttribute('role', 'link');
      row.setAttribute('aria-label', `${sc.id} · ${sc.title || ''}${sc.seen ? ` · ${W.seen}` : ` · ${W.isNew}`}${locked ? ` · ${W.locked}` : ''}`);
      const th = E('span', 'fthumb');
      let src = sc.small ? smallUrl(sc.small) : '';
      if (!src && sc.first) src = `${CFG.base}/shot/${sid}/1/${encodeURIComponent(sc.first)}`;
      else if (!src && sc.films?.length) {
        const fv = versionOf(sc.films[0]);
        if (fv) src = fv.vv?.poster != null ? `${CFG.base}/poster/${sc.films[0]}/${fv.v}` : `${CFG.base}/thumb/${sc.films[0]}/${fv.v}`;
      }
      withPic(th, src, sc.id);
      if (locked) th.append(E('span', 'flockmark', W.locked));
      const meta = E('span', 'fmeta');
      meta.append(E('b', 'fname', `${sc.id} · ${sc.title || ''}`));
      const sub = E('span', 'fsub');
      sub.append(E('span', 'flen', sc.secs ? clockOf(sc.secs) : ''), E('span', `fmark ${sc.seen ? 'seen' : 'new'}`, sc.seen ? W.seen : W.isNew));
      meta.append(sub);
      const lock = E('span', 'flock');
      for (const [val, label] of [['locked', W.lockIt], ['not yet', W.notYet]]) {
        const b = E('button', `flockbtn${sc.lock === val ? ' on' : ''}`, sc.lock === val ? `✓ ${label}` : label); b.type = 'button';
        b.setAttribute('aria-pressed', sc.lock === val); b.disabled = sc.lock === val;
        b.onclick = (e) => { e.stopPropagation(); e.preventDefault(); if (sc.lock !== val) lockScene(sc.id, val); };
        lock.append(b);
      }
      meta.append(lock);
      row.append(th, meta);
      const go = () => { playAllCancel(); location.hash = href; };
      row.onclick = (e) => { if (e.target.closest('button')) return; go(); };
      row.onkeydown = (e) => { if (e.key === 'Enter' && e.target === row) go(); };
      return row;
    }));
  }
  function askTitle(a) {
    const generic = (c) => /^(yes|no|yeah|nope|good|almost|not yet|not|maybe|done|ok|a|b|c|d|1|2|3|sim|não|bom|quase|ainda não|feito)$/i.test(String(c).trim());
    const ch = (a.choices || []).map((x) => String(x).trim()).filter(Boolean);
    if (ch.length >= 2 && !ch.slice(0, 2).some(generic) && ch[0].length + ch[1].length <= 62) {
      const t = `${ch[0]} or ${ch[1]}`; return t.charAt(0).toUpperCase() + t.slice(1);
    }
    const q = String(a.question || a.text || '').replace(/\s+/g, ' ').trim();
    const first = q.split(/(?<=[.?!])\s/)[0] || q;
    return first.length > 80 ? `${first.slice(0, 77).trimEnd()}…` : first;
  }
  function itemCardMedia(row, mediaRow) {
    const r = mediaRow || row;
    if (r.picture) return { type: 'img', src: r.small ? smallUrl(r.small) : `${CFG.base}/${r.picture}`, ph: sceneLabelFor(r) || sceneLabelFor(row), alt: row.title || '' };
    const fv = versionOf(row.id);
    if (row.kind === 'film' && fv) return { type: 'video', src: `${CFG.base}/media/${row.id}/${fv.v}`, poster: fv.vv?.poster != null ? `${CFG.base}/poster/${row.id}/${fv.v}` : thumbUrl(row.id, fv.v), ph: sceneLabelFor(row) };
    if (row.kind === 'picture' && fv) return { type: 'img', src: r.small ? smallUrl(r.small) : `${CFG.base}/media/${row.id}/${fv.v}`, ph: sceneLabelFor(row), alt: row.title || '' };
    if (row.thumb && fv) return { type: 'bg', src: thumbUrl(row.id, fv.v), ph: sceneLabelFor(row) };
    return null;
  }
  function askCardMedia(a) {
    const atts = a.attach || [];
    const pic = atts.find((x) => x.kind === 'picture');
    if (pic) return { type: 'img', src: `${CFG.base}/attach/${a.id}/${encodeURIComponent(pic.file)}`, ph: sceneLabelFor(a) };
    const film = atts.find((x) => x.kind === 'film');
    if (film) return { type: 'video', src: `${CFG.base}/attach/${a.id}/${encodeURIComponent(film.file)}`, poster: null, ph: sceneLabelFor(a) };
    if (a.picture) return { type: 'img', src: a.small ? smallUrl(a.small) : `${CFG.base}/${a.picture}`, ph: sceneLabelFor(a) };
    if (a.thumb) return { type: 'bg', src: thumbUrl(a.id, a.version), ph: sceneLabelFor(a) };
    return null;
  }
  function makeCard(o) {
    const d = document.createElement('article');
    d.className = `needcard ${o.cls || ''}`;
    if (o.id != null) d.dataset.id = o.id;
    d.dataset.href = o.href;
    const media = o.media;
    if (media) {
      const th = document.createElement('div'); th.className = 'th';
      const ph = media.ph || sceneLabelFor(o);
      if (media.type === 'img') withPic(th, media.src, ph, media.alt || o.title || '', false);
      else if (media.type === 'video') {
        if (ph) { const p = document.createElement('span'); p.className = 'ph'; p.textContent = ph; th.append(p); }
        const vv = document.createElement('video'); vv.controls = true; vv.playsInline = true; vv.preload = 'metadata'; if (media.poster) vv.poster = media.poster; vv.onloadeddata = () => vv.classList.add('ready'); vv.src = media.src; th.append(vv);
      } else if (media.type === 'bg') {
        if (ph) { const p = document.createElement('span'); p.className = 'ph'; p.textContent = ph; th.append(p); }
        const im = new Image(); im.alt = ''; im.onload = () => { th.style.backgroundImage = `url("${encodeURI(media.src)}")`; th.classList.add('bg', 'ready'); }; im.src = media.src;
      }
      if (media.type !== 'video') th.onclick = (e) => { e.stopPropagation(); if (o.href) { playAllCancel(); location.hash = o.href; } };
      d.append(th);
    }
    const b = document.createElement('div'); b.className = 'b';
    const a = document.createElement('a'); a.className = 'ti needtitle'; a.href = o.href; a.textContent = o.title; a.onclick = () => playAllCancel();
    b.append(a);
    if (o.text) { const li = document.createElement('div'); li.className = 'li'; li.textContent = o.text; b.append(li); }
    if (o.meta) { const me = document.createElement('div'); me.className = 'me'; me.textContent = o.meta; b.append(me); }
    if (o.choices?.length) {
      const box = document.createElement('div'); box.className = 'choices';
      for (const c of o.choices) {
        const k = document.createElement('button'); k.type = 'button'; k.className = 'btn small' + (o.answer?.choice === c ? ' on' : ''); k.textContent = c; k.disabled = !!o.answer?.taken; k.setAttribute('aria-pressed', o.answer?.choice === c);
        k.onclick = (e) => { e.stopPropagation(); o.onChoose(c, d); };
        box.append(k);
      }
      b.append(box);
    }
    d.append(b);
    d.onclick = (e) => { if (e.target.closest('button,a,video,input,select,textarea')) return; if (o.href) { playAllCancel(); location.hash = o.href; } };
    return d;
  }
  function renderNeeds() {
    const box = $('needs'), list = $('needsCards'); if (!box || !list) return;
    const cards = [];
    const usedAsk = new Set();
    for (const r of inbox.items || []) {
      if (r.kind === 'question' && !r.choices?.length) continue;
      if (r.choices?.length && !r.answer) {
        cards.push(makeCard({ cls: `row-i ${r.kind}`, id: r.id, title: r.title, text: r.text, href: `#/${r.id}/ask`, media: itemCardMedia(r, r), choices: r.choices, answer: r.answer, onChoose: (c) => choose(r, c) }));
      }
      for (const q of r.questions || []) {
        const old = rowOf(q.id);
        if (!old || !old.choices?.length || old.answer) continue;
        cards.push(makeCard({ cls: `row-i ${old.kind || 'question'}`, id: old.id, title: old.title, text: old.text, href: `#/${old.id}/ask`, media: itemCardMedia(old, r), choices: old.choices, answer: old.answer, onChoose: (c) => choose(old, c) }));
      }
    }
    for (const a of inbox.asks || []) {
      if (isDupAsk(a)) continue;
      const k = `${a.id}#${a.note}.${a.reply}`; if (usedAsk.has(k)) continue; usedAsk.add(k);
      const meta = !a.page && (a.kind === 'film' || a.kind === 'sound') && a.t != null ? W.atTime(`${Math.floor(a.t / 60)}:${pad(Math.floor(a.t % 60))}`) : '';
      cards.push(makeCard({ cls: `ask-i ${a.kind || ''}`, id: `${a.id}#${a.note}`, title: askTitle(a), text: a.question, meta, href: a.page ? `#/${a.page}/note/${a.note}` : `#/${a.id}/note/${a.note}`, media: askCardMedia(a), choices: a.choices, onChoose: (c, d) => answerAsk(a, c, d) }));
    }
    list.replaceChildren(...cards);
    box.hidden = !cards.length;
    if (cards.length) $('needsHead').textContent = W.needsHead;
  }
  function renderQuestions() {
    const box = $('questions'), list = $('questionList'); if (!box || !list) return;
    const rows = (inbox.items || []).filter((r) => r.kind === 'question' && !r.choices?.length && !r.answer);
    list.replaceChildren(...rows.map((r) => {
      const d = document.createElement('div'); d.className = 'storyq'; d.dataset.id = r.id;
      d.append(Object.assign(document.createElement('b'), { textContent: r.title }));
      if (r.text) d.append(Object.assign(document.createElement('span'), { textContent: r.text }));
      d.onclick = () => { d.classList.toggle('open'); };
      return d;
    }));
    box.hidden = !rows.length;
    if (rows.length) $('questionsHead').textContent = W.questionsHead;
  }
  function rowEl(r) {
    const d = document.createElement('div'); d.className = `row-i ${r.kind}`; d.dataset.id = r.id;
    const open = r.kind !== 'question';
    d.innerHTML = `<div class="th" aria-hidden="true">${r.kind === 'question' ? '?' : ''}</div><div class="b"><div class="ti"></div><div class="li"></div><div class="me"></div></div>`;
    d.querySelector('.ti').textContent = r.title; d.querySelector('.li').textContent = r.text;
    const me = d.querySelector('.me'), add = (t, cls) => { const s = document.createElement('span'); s.textContent = t; if (cls) s.className = cls; me.append(s); };
    if (open) add(r.seen ? W.seen : W.isNew, r.seen ? '' : 'new');
    add(W['k_' + r.kind] || r.kind);
    if (r.open) add(W.openN(r.open)); if (r.fixed) add(W.toCheck(r.fixed));
    if (r.thumb) d.querySelector('.th').style.backgroundImage = `url("${encodeURI(thumbUrl(r.id, r.version))}")`;
    if (r.picture) d.querySelector('.th').style.backgroundImage = `url("${encodeURI(r.small ? smallUrl(r.small) : `${CFG.base}/${r.picture}`)}")`;
    for (const q of r.questions || []) {
      const old = rowOf(q.id); if (!old?.choices.length) continue;
      const line = choiceButtons(old), name = document.createElement('small'); name.textContent = q.what === 'tracks' ? W.whichWords : q.what === 'boards' ? W.whichPictures : W.theBoard; line.prepend(name);
      d.querySelector('.b').append(line);
    }
    if (r.choices.length) d.querySelector('.b').append(choiceButtons(r, true));
    else if (r.questions?.length) d.querySelector('.b').append(r.id.startsWith('scene-') ? discarder(r.questions.at(-1).id, null, true) : discarder(r.id));
    if (open) { d.tabIndex = 0; d.setAttribute('role', 'link'); d.onclick = () => { location.hash = `#/${r.id}`; }; d.onkeydown = (e) => { if (e.key === 'Enter' && e.target === d) d.onclick(); }; }
    else { d.querySelector('.li').title = r.text; d.style.cursor = 'default'; d.onclick = () => { const l = d.querySelector('.li'); l.style.whiteSpace = l.style.whiteSpace ? '' : 'normal'; }; }
    return d;
  }
  function renderOlder() {
    const details = $('older'); if (!details) return;
    const items = inbox.items || [], older = inbox.older || [];
    const needsIds = new Set();
    for (const r of items) {
      if (r.choices?.length && !r.answer) needsIds.add(r.id);
      for (const q of r.questions || []) { const old = rowOf(q.id); if (old?.choices?.length && !old.answer) needsIds.add(r.id); }
    }
    const rest = items.filter((r) => r.kind !== 'question' && !needsIds.has(r.id));
    const done = items.filter((r) => r.answer && !r.questions);
    $('hero').replaceChildren(...(inbox.main ? [hero(inbox.main)] : []));
    $('inbox').replaceChildren(...rest.map(rowEl));
    $('answered').replaceChildren(...(done.length ? [Object.assign(document.createElement('h2'), { textContent: W.answered }), ...done.map(folded)] : []));
    $('olderList').replaceChildren(...older.map(rowEl));
    const n = rest.length + done.length + older.length;
    details.hidden = !(inbox.main || n);
    if ($('olderSum')) $('olderSum').textContent = W.older(n + (inbox.main ? 1 : 0));
    const out = inbox.discarded || [];
    $('discarded').hidden = !out.length; if ($('discardedSum')) $('discardedSum').textContent = W.discardedN(out.length);
    $('discardedList').replaceChildren(...out.map((r) => {
      const d = document.createElement('div'); d.className = 'done-i'; d.dataset.id = r.id;
      const t = document.createElement(r.kind === 'question' ? 'span' : 'a'); t.className = 'ti'; t.textContent = r.title; if (r.kind !== 'question') t.href = `#/${r.scene || r.id}`;
      const why = document.createElement('span'); why.className = 'gonewhy'; why.textContent = r.discarded.why;
      const k = document.createElement('button'); k.className = 'said'; k.textContent = W.bringBack; k.onclick = () => bringBack(r.id);
      d.append(t, why, k); if (r.discarded.queued) d.classList.add('queued');
      return d;
    }));
  }
  function renderList() {
    if (!inbox) return;
    const key = JSON.stringify(inbox); if (key === listKey) return; listKey = key;      // don't rebuild under a finger
    renderFilm();
    renderNeeds();
    renderQuestions();
    renderOlder();
    $('lead').hidden = true;
    $('listEmpty').hidden = !!(inbox.film?.parts?.length || (inbox.items || []).length || (inbox.older || []).length || inbox.main || (inbox.asks || []).length);
  }
  const closed = (() => { try { return JSON.parse(localStorage.getItem('retake-ask-closed')) || {}; } catch { return {}; } })();
  function renderAsk() {
    const r = video && rowOf(video.id), el = $('ask');
    el.hidden = !r || (!r.text && !r.choices.length) || closed[video.id] === video.latest; if (el.hidden) return;
    const open = el.classList.contains('open') && el.dataset.of === video.id;
    el.className = 'ask card' + (open ? ' open' : ''); el.dataset.of = video.id;
    const words = document.createElement('div'); words.className = 'words'; words.textContent = r.text; words.title = r.text;
    words.onclick = () => el.classList.toggle('open');
    const x = document.createElement('button'); x.className = 'shut'; x.innerHTML = X_ICON; x.title = W.closeAsk; x.setAttribute('aria-label', W.closeAsk);
    x.onclick = () => { closed[video.id] = video.latest; try { localStorage.setItem('retake-ask-closed', JSON.stringify(closed)); } catch {} el.hidden = true; };
    el.replaceChildren(words, x);
    if (r.choices.length) el.append(choiceButtons(r, true));
  }
  function showHome() {
    const m = inbox && inbox.main;
    $('toMain').hidden = !m || (video && video.id === m.id); $('toMain').textContent = W.film;
    $('homeMark').title = m ? m.title : ''; $('homeMark').setAttribute('aria-label', m ? m.title : W.back);
  }
  $('toMain').onclick = $('homeMark').onclick = () => { if (inbox?.main) location.hash = `#/${inbox.main.id}`; else location.hash = ''; };
  // Back returns to the same place in the list
  let listAt = 0;
  history.scrollRestoration = 'manual';
  window.addEventListener('scroll', () => { if (!video && !$('listView').hidden) listAt = window.scrollY; }, { passive: true });
  setInterval(async () => {
    if (document.hidden || !project || video) return;
    try { const p = await api('/api/project'); project = p; await loadInbox(); renderList(); } catch {}
  }, 10000);

  // ---------------------------------------------------------------- a card or a link opens the thing itself, large
  let thingKey = '', thingBusy = false;
  function closeThing() { const el = $('thing'); if (el) el.remove(); thingKey = ''; }
  function thingShell(key, title, text, mediaEls, choices, onChoose, extra) {
    closeThing(); thingKey = key;
    const back = document.createElement('div'); back.className = 'thing'; back.id = 'thing'; back.setAttribute('role', 'dialog'); back.setAttribute('aria-modal', 'true');
    const card = document.createElement('div'); card.className = 'thingcard';
    const x = document.createElement('button'); x.type = 'button'; x.className = 'thingclose iconbtn'; x.innerHTML = X_ICON; x.title = W.close; x.setAttribute('aria-label', W.close);
    x.onclick = closeThing;
    const h = document.createElement('h2'); h.className = 'thingtitle'; h.textContent = title;
    card.append(x, h);
    if (mediaEls?.length) {
      const box = document.createElement('div'); box.className = 'thingmedia';
      const big = document.createElement('div'); big.className = 'thingbig'; big.append(mediaEls[0]);
      box.append(big);
      if (mediaEls.length > 1) { const more = document.createElement('div'); more.className = 'thingatts'; mediaEls.slice(1).forEach((m) => more.append(m)); box.append(more); }
      card.append(box);
    }
    if (text) { const p = document.createElement('p'); p.className = 'thingtext'; p.textContent = text; card.append(p); }
    if (extra) { const p = document.createElement('p'); p.className = 'thingreply'; p.textContent = extra; card.append(p); }
    if (choices?.length) {
      const row = document.createElement('div'); row.className = 'choices thingchoices';
      for (const c of choices) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (c.chosen ? ' on' : ''); b.textContent = c.chosen ? `✓ ${c.label}` : c.label; b.disabled = !!c.taken; b.setAttribute('aria-pressed', !!c.chosen);
        b.onclick = async () => { if (b.disabled) return; if (!author) return askName(() => b.click()); b.disabled = true; try { await onChoose(c.label, row); } catch { b.disabled = false; } };
        row.append(b);
      }
      card.append(row);
    }
    back.append(card); back.onclick = (e) => { if (e.target === back) closeThing(); };
    document.body.append(back);
  }
  function noteMediaEls(note, page, scriptDoc) {
    const out = [], last = [...(note.replies || [])].reverse().find((r) => (r.attach || []).length);
    for (const a of last?.attach || []) {
      if (a.kind === 'picture') { const im = new Image(); im.alt = a.label || ''; im.src = `${CFG.base}/attach/${note.item || page}/${encodeURIComponent(a.file)}`; out.push(im); }
      else if (a.kind === 'film') { const vv = document.createElement('video'); vv.controls = true; vv.playsInline = true; vv.preload = 'metadata'; vv.src = `${CFG.base}/attach/${note.item || page}/${encodeURIComponent(a.file)}`; out.push(vv); }
    }
    if (out.length) return out;
    if (note.image) { const im = new Image(); im.alt = ''; im.src = `${CFG.base}/img/${note.item || page}/${note.id}.jpg`; return [im]; }
    const cells = scriptDoc?.shots || [];
    let cell = cells.find((c) => (c.images || []).some((f) => String(f).split('~').pop() === note.pic || String(f) === note.pic));
    if (!cell && note.shot != null) cell = cells.find((c) => String(c.name) === String(note.shot).split('~').pop() || String(c.id) === String(note.shot));
    if (!cell) cell = cells.find((c) => (c.lines || []).some((l) => String(l) === String(note.line_id)) && (c.images || []).length);
    if (!cell) cell = cells.find((c) => (c.images || []).length);
    if (cell) {
      const f = note.pic ? (cell.images || []).find((x) => String(x).split('~').pop() === note.pic || String(x) === note.pic) : null;
      const img = f || (cell.images || [])[0];
      if (img) { const im = new Image(); im.alt = ''; im.src = `${CFG.base}/shot/${page}/1/${encodeURIComponent(img)}`; out.push(im); }
    }
    return out;
  }
  async function openThingFor(hash) {
    const askM = hash.match(/^#\/([a-z0-9-]+)\/ask\/?$/);
    const noteM = hash.match(/^#\/(scene-[a-z0-9-]+)\/note\/(-?\d+)/);
    if (!askM && !noteM) { closeThing(); return; }
    const key = askM ? `ask:${askM[1]}` : `note:${noteM[1]}:${noteM[2]}`;
    if (thingKey === key && $('thing')) return;
    closeThing(); thingKey = key;
    if (!askM) {
      const sceneVid = noteM[1], nid = +noteM[2], l = lang === 'eng' ? 'en' : 'vi';
      try {
        const [nr, sr] = await Promise.all([
          api(`/api/notes/${sceneVid}?script_lang=${l}`),
          api(`/api/script/${sceneVid}/1${lang === 'eng' ? '?script_lang=en' : ''}`).catch(() => null),
        ]);
        if (location.hash !== hash || thingKey !== key) return;
        const note = (nr.notes || []).find((n) => n.id === nid || n.num === nid);
        if (!note) return;
        const replies = note.replies || [], ri = replies.findLastIndex((r) => r.choices?.length), last = ri >= 0 ? replies[ri] : replies.at(-1);
        const choices = (last?.choices || []).map((c) => ({ label: c, chosen: last.chosen === c, taken: note.taken_at && !last.chosen }));
        const title = askTitle({ choices: last?.choices || [], question: note.text });
        const text = note.text || '', extra = ri >= 0 && last?.text && last.text !== note.text ? last.text : '';
        const media = noteMediaEls(note, sceneVid, sr?.script);
        thingShell(key, title, text, media, choices, async (c) => {
          await post(`/api/choose/${sceneVid}`, { note: note.id, reply: ri >= 0 ? ri : 0, choice: c, author });
          toast(W.saved1); choiceState(key, c);
          await loadInbox().catch(() => {}); listKey = ''; renderList();
        }, extra);
      } catch { if (thingKey === key) thingKey = ''; }
      return;
    }
    const id = askM[1];
    if (!inbox) await loadInbox().catch(() => null);
    if (location.hash !== hash || thingKey !== key) return;
    if (!inbox) { thingKey = ''; return; }
    const row = rowOf(id); if (!row) { thingKey = ''; return; }
    if (row.kind !== 'sound' && versionOf(row.id)) { thingKey = ''; return; }      // it has its own page with the same buttons: no window on top
    const host = (inbox.items || []).find((r) => (r.questions || []).some((q) => q.id === id));
    let media = itemCardMedia(row, host && !row.picture ? host : row);
    const fv = versionOf(row.id);
    if (!media && fv && row.kind === 'sound') {
      try {
        const sr = await api(`/api/script/${row.id}/${fv.v}`);
        const cell = (sr?.script?.shots || []).find((c) => (c.images || []).length);
        if (cell) media = { type: 'img', src: `${CFG.base}/shot/${row.id}/${fv.v}/${encodeURIComponent(cell.images[0])}` };
      } catch {}
    }
    if (location.hash !== hash || thingKey !== key) return;
    let mediaNode = null;
    if (media?.type === 'img') { const im = new Image(); im.alt = row.title || ''; im.src = media.src; mediaNode = im; }
    else if (media?.type === 'video') { const vv = document.createElement('video'); vv.controls = true; vv.playsInline = true; vv.preload = 'metadata'; if (media.poster) vv.poster = media.poster; vv.src = media.src; mediaNode = vv; }
    else if (media?.type === 'bg') { const im = new Image(); im.alt = row.title || ''; im.src = media.src; mediaNode = im; }
    const choices = (row.choices || []).map((c) => ({ label: c, chosen: row.answer?.choice === c, taken: row.answer?.taken }));
    thingShell(key, row.title, row.text, mediaNode ? [mediaNode] : [], choices, async (c) => {
      if (!author) return askName(() => {});
      const r = await post(`/api/answer/${row.id}`, { choice: c, author });
      row.answer = r.answer || { choice: c }; toast(W.saved1); choiceState(key, c);
      await loadInbox().catch(() => {}); listKey = ''; renderList();
    });
  }
  function choiceState(key, choice) {
    if (thingKey !== key) return;
    document.querySelectorAll('#thing .thingchoices button').forEach((b) => {
      const on = b.textContent.replace(/^✓\s*/, '') === choice;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.disabled = false;
      if (on) b.textContent = `✓ ${choice}`;
    });
  }
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('thing')) { e.stopPropagation(); closeThing(); } }, true);

  // ---------------------------------------------------------------- one video
  function showToolsColumn(kind) {
    const tc = $('toolcol'); if (!tc) return;
    if (kind === 'sound') { tc.hidden = true; return; }
    const player = document.querySelector('#reviewView > .player');
    if (player) { const ctrl = player.querySelector('.controls'); if (tc.parentElement !== player || tc.nextElementSibling !== ctrl) player.insertBefore(tc, ctrl); }
    tc.hidden = false;
    if (tc.dataset.mode !== 'review') {
      tc.dataset.mode = 'review';
      window.RETAKE_TOOLS?.build(tc, {
        pt: document.documentElement.lang.startsWith('pt'), active: () => tool, color: () => color,
        onTool: (t) => setTool(t), onColor: (c) => { color = c; setSwatch(); }, onUndo: () => undoShape(),
      });
    }
    tc._sync?.();
  }
  function openVideo(x, n) {
    if (!$('listView').hidden) listAt = window.scrollY;
    const changed = !video || video.id !== x.id;
    video = x;
    const target = x.versions.find((y) => y.v === n) || x.versions[x.versions.length - 1];
    const read = target.script, kind = $('reviewView').classList;
    kind.toggle('kind-script', !!read);
    if (read) {
      v.pause(); v.removeAttribute('src'); v.load(); ver = null; cmpVer = null; tour = null; notes = []; selected = null;
      const title = rowOf(x.id)?.title || x.title;
      $('h1').textContent = title; $('eyebrow').textContent = project?.title || CFG.title; document.title = `${title} · Retake`;
      $('listView').hidden = true; $('reviewView').hidden = false; $('back').hidden = false; $('vers').hidden = true;
      document.body.classList.add('reviewing'); $('foldBtn').hidden = false; showHome(); window.scrollTo(0, 0);
      const sm0 = $('sceneMenu'); if (sm0) sm0.hidden = true;
      renderAsk();
      window.SCRIPT.open(x, target).catch((e) => toast(e.message || W.loadFailed, { warn: true }));
      return;
    }
    window.SCRIPT.close();
    $('listView').hidden = true; $('reviewView').hidden = false; $('back').hidden = false; $('vers').hidden = false;
    window.SCRIPT.close();
    const title = rowOf(x.id)?.title || x.title;
    $('h1').textContent = title; $('eyebrow').textContent = project?.title || CFG.title;
    document.title = `${title} · Retake`;
    $('reviewView').className = `review kind-${x.kind}`;
    document.body.classList.add('reviewing'); $('foldBtn').hidden = false; showHome(); showToolsColumn(x.kind);
    if (changed) window.scrollTo(0, 0);
    renderAsk();
    if (changed) { notes = []; notesMtime = 0; selected = null; tour = null; cmpVer = null; editing = null; clearDraft(); try { txt.value = localStorage.getItem(`retake-note-${x.id}`) || ''; } catch {} }
    if (!changed && ver && ver.v === target.v && v.getAttribute('src')) return renderVers();      // already on it: don't load it again
    setVersion(target.v, !changed);
    loadFilm().then(() => render()).catch(() => {});
    if (changed) loadNotes(true);
  }
  function renderVers() {
    const el = $('vers'); el.innerHTML = '';
    if ((ver.langs || []).length > 1) el.append(languageTabs(ver.langs, curLang(), setLang));
    if (video.versions.length > 1) {
      const tabs = document.createElement('div'); tabs.className = 'tabs'; tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', W.version);
      for (const y of video.versions) {
        const b = document.createElement('button'); b.textContent = `v${y.v}`; b.className = y.v === ver.v ? 'on' : ''; b.setAttribute('aria-pressed', y.v === ver.v);
        b.title = `${W.version} ${y.v}${y.v === video.latest ? ' · ' + W.latest : ''}`;
        b.onclick = () => { location.hash = `#/${video.id}/v${y.v}`; };
        tabs.append(b);
      }
      el.append(tabs);
      const prev = cmpVer || [...video.versions].reverse().find((y) => y.v < ver.v)?.v || video.versions.find((y) => y.v !== ver.v)?.v;
      const c = document.createElement('button'); c.className = 'cmp' + (cmpVer ? ' on' : '');
      c.innerHTML = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 3v18"/></svg><span></span>';
      c.querySelector('span').textContent = cmpVer ? W.comparing(cmpVer) : W.compare(prev);
      c.onclick = () => setCompare(cmpVer ? null : prev);
      el.append(c);
    }
  }
  let shownPic = null;
  function setVersion(n, keepTime) {
    const old = ver && ver.v, was = keepTime ? v.currentTime : 0;
    ver = video.versions.find((y) => y.v === n) || video.versions[video.versions.length - 1];
    const t = old && was ? moved(was, old, ver.v) ?? was : was;      // stay on the same moment
    if (cmpVer === ver.v) cmpVer = null;
    zoom.z = 1; zoom.a = 0; lens.z = 1; lens.x = lens.y = 0; $('vFit').hidden = true; for (const el of stage.querySelectorAll('video, .poster')) el.style.transform = '';
    pic.hidden = !isPic(); v.hidden = isPic(); v2.hidden = true; $('wrap2').hidden = true;
    const mv = document.querySelector('[data-tool=move]'); if (mv) mv.hidden = !isPic(); $('zoombar').hidden = !isPic();
    if (!isPic() && tool === 'move') setTool('arrow');
    $('wait').hidden = ver.ready !== false;
    wave = null;
    if (isPic()) {
      v.removeAttribute('src'); v.load(); hidePoster(); if (tool === 'pin') setTool('arrow');
      if (shownPic !== video.id && matchMedia('(pointer: coarse)').matches) setTool('move');
      shownPic = video.id;
      pic.src = mediaUrl(video.id, ver.v); if (cmpVer) setCompare(cmpVer);
      $('dur').textContent = ''; document.querySelector('.tlhint span').textContent = W.tlHint; renderVers(); layoutCmp(); render(); return;
    }
    setAspect(ver.width, ver.height);
    document.querySelector('.tlhint span').textContent = isSound() ? W.soundHint : W.tlHint;
    v.src = mediaUrl(video.id, ver.v);
    if (t) hidePoster(); else showPoster();
    if (t) v.addEventListener('loadedmetadata', () => { v.currentTime = Math.min(t, v.duration || t); }, { once: true });
    renderVers(); layoutCmp(); if (cmpVer) setCompare(cmpVer);
    loadWave();
    render();
  }

  function setAspect(w, h) {
    if (!w || !h) { w = 16; h = 9; }
    stage.style.setProperty('--ar', `${w} / ${h}`); stage.style.setProperty('--arn', (w / h).toFixed(4));
    requestAnimationFrame(() => { drawOv(); drawTL(); });
  }

  // ---------------------------------------------------------------- notes: load, poll, save
  async function loadNotes(force) {
    if (!video) return;
    try {
      const r = await api(`/api/notes/${video.id}`);
      if (force || Math.abs((r.mtime || 0) - notesMtime) > 0.0005) {
        const first = !notesMtime && !force;
        notes = r.notes || []; notesMtime = r.mtime || 0; render(); toNote();
        if (!force && !first) toast(W.updated);
      }
    } catch {}
  }
  setInterval(() => { if (!document.hidden && video && ver) loadNotes(false); }, 3000);
  // the page itself changed on the server: say so, and let the reader choose the moment
  let appSeen = null;
  function seenApp(p) {
    if (!p?.app) return;
    if (!appSeen) { appSeen = p.app; return; }
    if (p.app === appSeen || $('newApp')) return;
    const bar = document.createElement('div'); bar.id = 'newApp'; bar.className = 'newapp'; bar.setAttribute('role', 'status'); bar.append(document.createTextNode(W.newApp));
    const b = document.createElement('button'); b.className = 'btn small primary'; b.textContent = W.reload; b.onclick = () => location.reload(); bar.append(b); document.body.append(bar);
  }
  // new versions or videos: check every 15 s
  setInterval(async () => {
    if (document.hidden || !project) return;
    try {
      const old = project; await loadInbox().catch(() => {}); const p = await api('/api/project'); project = p; seenApp(p); window.SCENE.load();
      if (video && !ver) video = p.videos.find((x) => x.id === video.id) || video;      // a script page
      else if (video) {
        const nv = p.videos.find((x) => x.id === video.id);
        if (nv) {
          const oldLatest = video.latest; video = nv; ver = nv.versions.find((y) => y.v === ver.v) || ver;
          loadFilm().then(() => { showNow(); drawTL(); }).catch(() => {});
          if (ver.poster != null && !v.currentTime && v.paused && !posterUp()) showPoster();
          if (nv.latest > oldLatest) toast(W.newVersion(nv.latest), { action: [W.open, () => { location.hash = `#/${nv.id}/v${nv.latest}`; }], ms: 10000 });
          if (ver.ready !== false && !$('wait').hidden) { $('wait').hidden = true; v.src = mediaUrl(video.id, ver.v); }
          renderVers();
        }
      } else if (JSON.stringify(old.videos) !== JSON.stringify(p.videos)) renderList();
    } catch {}
  }, 15000);

  // "Send now" or "Add to queue". The last way used is the main button; with something waiting, the queue is.
  let waiting = [], forced = null;
  const lastWay = () => { try { return localStorage.getItem('retake-way') === 'queue' ? 'queue' : 'now'; } catch { return 'now'; } };
  const mainWay = () => (waiting.length ? 'queue' : lastWay());
  function use(way) { forced = way; try { localStorage.setItem('retake-way', way); } catch {} }
  const WAYS = [];      // pairs of buttons to keep labelled
  function paintWays() {
    for (const [main, alt, label] of WAYS) {
      const q = mainWay() === 'queue';
      if (!editing) label.textContent = q ? W.addQueue : W.sendNow;
      alt.textContent = q ? W.sendNow : W.addQueue;
    }
  }
  function ways(main, alt, label, run) {
    for (let i = WAYS.length - 1; i >= 0; i--) if (!WAYS[i][0].isConnected) WAYS.splice(i, 1);
    WAYS.push([main, alt, label]);
    main.addEventListener('click', () => { if (!forced) use(mainWay()); }, true);
    main.onclick = run;
    alt.onclick = () => { use(mainWay() === 'queue' ? 'now' : 'queue'); run(); paintWays(); };
    paintWays();
  }
  const queueable = (path, body) => /^\/api\/(notes|verdict|wording|discard)\//.test(path) && !body?.undo && !['edit', 'delete', 'fixed'].includes(body?.action);
  let justQueued = false;      // the last write waits: don't say it has been delivered
  async function post(path, body) {
    if (queueable(path, body)) {
      if ((forced || mainWay()) === 'queue') body = { ...body, queue: true };
      forced = null;
      justQueued = !!body.queue;
    }
    try { const r = await api(path, body); if (r.mtime) notesMtime = r.mtime; setTimeout(loadQueue); return r; }
    catch (e) { if (e.status !== 409) toast(String(e.message || '').length > 3 && !/^\d+$/.test(e.message) ? e.message : W.notSaved, { warn: true, ms: 5000 }); throw e; }
  }
  async function act(n, body) {
    const r = await post(`/api/notes/${video.id}/${n.id}`, { author, browser: browserId, ...body });
    if (r.note) Object.assign(n, r.note); else notes = notes.filter((x) => x.id !== n.id);
    render();
  }

  // ---------------------------------------------------------------- what waits, on every page
  let queueOpen = false, queueKey = '';
  async function loadQueue() {
    if (!author) return;
    try { waiting = (await api('/api/queue')).items; } catch { return; }
    showQueue();
  }
  setInterval(() => { if (!document.hidden) loadQueue(); }, 4000);
  async function changeQueued(body) {
    try { waiting = (await api('/api/queue/item', { author, ...body })).items; } catch (e) { toast(e.message || W.notSaved, { warn: true }); }
    showQueue(); refreshAll();
  }
  function refreshAll() {
    if (video && ver) loadNotes(true); else if (video) window.SCRIPT.refresh().catch(() => {}); else loadInbox().then(() => { listKey = ''; renderList(); }).catch(() => {});
  }
  let sendingQueue = false;
  async function sendQueued() {
    if (sendingQueue) return;
    sendingQueue = true;
    try {
      const r = await api('/api/queue/send', { author });
      toast(r.failed.length ? W.sentBut(r.round, r.sent, r.failed.length) : W.sentRound(r.round, r.sent), { warn: !!r.failed.length, ms: 6000 });
    } catch (e) { toast(e.message || W.notSaved, { warn: true }); }
    finally { sendingQueue = false; }
    queueOpen = false; await loadQueue(); refreshAll();
  }
  function showQueue() {
    let bar = $('queueBar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'queueBar'; bar.className = 'queuebar'; document.body.append(bar); }
    const key = JSON.stringify([waiting, queueOpen]);
    bar.hidden = !waiting.length; paintWays();
    if (key === queueKey || bar.contains(document.activeElement) && document.activeElement.matches('textarea')) return;
    queueKey = key;
    const mk = (cls, text, go) => { const k = document.createElement('button'); k.className = cls; k.textContent = text; k.onclick = go; return k; };
    const head = document.createElement('div'); head.className = 'qhead';
    const count = mk('qcount', W.notSent(waiting.length), () => { queueOpen = !queueOpen; showQueue(); }); count.setAttribute('aria-expanded', queueOpen);
    const sep = document.createElement('span'); sep.className = 'qsep'; sep.textContent = '·';
    head.append(count, sep, mk('btn small primary qsend', W.send, sendQueued));
    bar.replaceChildren(head);
    if (!queueOpen || !waiting.length) return;
    const list = document.createElement('ul'); list.className = 'qlist';
    for (const x of waiting) {
      const li = document.createElement('li'), a = document.createElement('a');
      a.href = x.note != null ? `#/${x.item}/note/${x.note}` : `#/${x.item}`; a.textContent = [x.title, x.where].filter(Boolean).join(' · '); a.onclick = () => { queueOpen = false; showQueue(); };
      if (x.kind === 'discard') a.textContent = `${W.discard}: ${a.textContent}`;
      const what = document.createElement(x.editable ? 'textarea' : 'span'); what.className = 'qtext';
      if (x.editable) { what.value = x.text; what.rows = 1; what.setAttribute('aria-label', W.edit); if (x.kind === 'discard') what.placeholder = W.why; what.onchange = () => changeQueued({ id: x.id, text: what.value }); } else what.textContent = `${W.qKind[x.tried ? 'tried' : x.kind] || x.kind}: ${x.text}`;
      const del = mk('qdel', '×', () => changeQueued({ id: x.id, delete: true })); del.title = W.remove; del.setAttribute('aria-label', W.remove);
      li.append(a, what, del); list.append(li);
    }
    bar.append(list);
  }

  // ---------------------------------------------------------------- discard: "we don't do this, stop"
  function discarder(iid, note = null, question = false) {
    const open = document.createElement('button'); open.type = 'button'; open.className = 'discard'; open.textContent = W.discard;
    open.onclick = (e) => {
      e.stopPropagation();
      if (!author) return askName(() => open.click());
      const f = document.createElement('form'); f.className = 'why'; f.onclick = (e) => e.stopPropagation(); f.onsubmit = (e) => e.preventDefault();
      const why = document.createElement('input'); why.maxLength = 600; why.placeholder = W.why; why.setAttribute('aria-label', W.why);
      const alt = document.createElement('button'), main = document.createElement('button'), label = document.createElement('span');
      alt.type = 'button'; alt.className = 'btn small'; main.type = 'button'; main.className = 'btn small primary'; main.append(label);
      f.append(why, alt, main); open.replaceWith(f); why.focus();
      const go = async () => {
        main.disabled = alt.disabled = true;
        try { await post(`/api/discard/${iid}`, { note, why: why.value.trim(), author, ...(question ? { question } : {}) }); } catch { main.disabled = alt.disabled = false; return; }
        f.replaceWith(open); queueKey = ''; await loadInbox().catch(() => {}); refreshAll(); renderDiscard();
      };
      ways(main, alt, label, go);
      why.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); ((e.metaKey || e.ctrlKey) && e.shiftKey ? alt : main).click(); } if (e.key === 'Escape') f.replaceWith(open); };
    };
    return open;
  }
  async function bringBack(iid, note = null) {
    if (!author) return askName(() => bringBack(iid, note));
    try { await post(`/api/discard/${iid}`, { note, undo: true, author }); } catch { return; }
    await loadInbox().catch(() => {}); refreshAll(); renderDiscard();
  }
  // on an item's page: next to its choices where it has them, else by its title
  function renderDiscard() {
    const id = video?.id?.startsWith('scene-') ? null : video?.id, r = id && rowOf(id);
    let at = $('itemGone');
    if (!at) { at = document.createElement('div'); at.id = 'itemGone'; $('vers').before(at); }
    const beside = !r?.discarded && (document.querySelector('#bAsk:not(:empty)')?.offsetParent || document.querySelector('#ask:not([hidden]) .choices'));
    const key = JSON.stringify([id, r?.discarded, !!beside, !r]);
    if (at.dataset.key === key) return;
    at.dataset.key = key; at.replaceChildren();
    if (!r) return;
    if (r.discarded) {
      const s = document.createElement('span'); s.className = 'gone'; s.textContent = [W.s_discarded, r.discarded.queued && W.waitingMark, r.discarded.why].filter(Boolean).join(' · '); s.title = s.textContent;
      const k = document.createElement('button'); k.className = 'btn small'; k.textContent = W.bringBack; k.onclick = () => bringBack(id);
      at.append(s, k);
    } else if (!beside) at.append(discarder(id));
  }
  setInterval(renderDiscard, 700);

  // ---------------------------------------------------------------- compare (before / after)
  function setCompare(n) {
    cmpVer = n && n !== ver.v ? n : null;
    if (cmpVer && isPic()) { pic2.src = `${CFG.base}/media/${video.id}/${cmpVer}`; cmp.solo = false; cmp.x = 0.5; }
    else if (cmpVer) {
      v2.src = `${CFG.base}/media/${video.id}/${cmpVer}`;      // silent: no need for the other language
      v2.hidden = false; cmp.solo = false; cmp.x = 0.5;
      v2.addEventListener('loadedmetadata', () => syncCmp(true), { once: true });
    } else { v2.hidden = true; v2.removeAttribute('src'); $('wrap2').hidden = true; pic2.removeAttribute('src'); }
    layoutCmp(); renderVers(); renderTour();
  }
  function layoutCmp() {
    const on = !!cmpVer;
    $('wrap2').hidden = !on || !isPic();
    cover();
    if (on && isPic()) $('wrap2').style.clipPath = cmp.solo ? 'none' : `inset(0 0 0 ${cmp.x * 100}%)`;
    $('wipe').hidden = !on || cmp.solo; $('tagL').hidden = !on || cmp.solo; $('tagR').hidden = !on;
    if (!on) return;
    if (isPic()) v2.style.clipPath = 'none';
    const newer = ver.v > cmpVer;     // the newer version is "now", whichever side it is on
    $('tagL').textContent = `${newer ? W.now : W.before} · v${ver.v}`;
    $('tagR').textContent = `${newer ? W.before : W.now} · v${cmpVer}`;
    cover();
    if (cmp.solo) v2.style.clipPath = 'none';
    else { v2.style.clipPath = `inset(0 0 0 ${((cmp.x * stage.clientWidth - lens.x) / lens.z / stage.clientWidth) * 100}%)`; $('wipe').style.left = cmp.x * 100 + '%'; }
  }
  function otherTime(t) {
    const n = selected != null && notes.find((x) => x.id === selected);
    if (n && n.version === cmpVer && Math.abs(t - here(n)) < 0.6) return Math.max(0, n.t + (t - here(n)));     // "before" = the note's own picture
    return moved(t, ver.v, cmpVer) ?? t;
  }
  // the older side never shows the newer picture in its place: until its own picture is there, say so
  let otherBad = false;
  function cover() {
    const on = !!cmpVer && !isPic(), el = $('other');
    const lost = on && moved(v.currentTime, ver.v, cmpVer) == null;
    const say = !on ? '' : otherBad ? W.failedV(cmpVer) : v2.readyState < 2 ? W.loadingV(cmpVer) : lost ? W.gone(cmpVer) : '';
    el.hidden = !say; if (!say) return;
    el.firstChild.textContent = say;
    el.style.left = cmp.solo ? '0' : `${cmp.x * 100}%`;
  }
  ['loadstart', 'emptied', 'loadeddata', 'canplay', 'seeked', 'waiting'].forEach((e) => v2.addEventListener(e, cover));
  v2.addEventListener('error', () => { otherBad = true; cover(); });
  v2.addEventListener('loadstart', () => { otherBad = false; cover(); });
  v2.addEventListener('loadeddata', () => syncCmp(true));
  const syncCmp = (force) => {
    if (!cmpVer || !v2.duration) return cover();
    const t = T.mid(Math.min(otherTime(v.currentTime), v2.duration), keyOf(cmpVer)?.fps || fps());
    if (force || (!v2.seeking && Math.abs(v2.currentTime - t) > 0.08)) v2.currentTime = t;
    if (!v.paused && v2.paused && v2.readyState >= 2) v2.play().catch(() => {});
    cover();
    const lost = moved(v.currentTime, ver.v, cmpVer) == null;
    $('tagL').textContent = `${ver.v > cmpVer ? W.now : W.before} · v${ver.v} · ${fmt(v.currentTime)}`;
    $('tagR').textContent = lost ? W.gone(cmpVer) : `${ver.v > cmpVer ? W.before : W.now} · v${cmpVer} · ${fmt(v2.currentTime)}`;
  };
  v.addEventListener('play', () => { if (cmpVer) { syncCmp(true); v2.playbackRate = v.playbackRate; v2.play().catch(() => {}); } });
  v.addEventListener('pause', () => { if (cmpVer) { v2.pause(); syncCmp(true); } });
  v.addEventListener('seeked', () => syncCmp(true));
  v2.addEventListener('seeked', () => { if (cmpVer) syncCmp(false); });
  {
    let drag = false; const w = $('wipe');
    w.addEventListener('pointerdown', (e) => { drag = true; w.setPointerCapture(e.pointerId); e.stopPropagation(); });
    w.addEventListener('pointermove', (e) => { if (!drag) return; const r = stage.getBoundingClientRect(); cmp.x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); layoutCmp(); });
    w.addEventListener('pointerup', () => (drag = false)); w.addEventListener('pointercancel', () => (drag = false));
  }
  const toggleAB = () => { if (!cmpVer) return; cmp.solo = !cmp.solo; layoutCmp(); };

  // ---------------------------------------------------------------- player
  function tick() {
    if (!video || !ver) return;      // the film element still reports after its page is left
    const t = v.currentTime;
    if (loopOn && range.a != null && range.b != null && !v.paused && t >= range.b) v.currentTime = range.a;
    if (playAll && !v.paused && dur() && dur() - t < Math.min(20, Math.max(5, dur() * 0.25))) prefetchNext();
    const seen = posterUp() ? ver.poster : t;      // the clock names the picture on the screen
    $('tc').innerHTML = `${fmt(seen)} <span>· ${W.frame} ${frameOf(seen)}</span>`;
    showMoment();
    $('icPlay').hidden = !v.paused; $('icPause').hidden = v.paused;
    if (!v.paused) syncCmp(false);
    drawOv(); drawTL(); markCurrent(); showNow();
    if (!v.paused) requestAnimationFrame(tick);
  }
  ['play', 'pause', 'seeked', 'loadedmetadata', 'timeupdate'].forEach((ev) => v.addEventListener(ev, tick));
  v.addEventListener('ended', () => { if (playAll && video?.kind === 'film') playAllEnded(window.SCENE.sceneOf()?.id); });
  const playFilmAll = () => {
    if (!playAll || !playAllPending || video?.kind !== 'film') return;
    const sid = window.SCENE.sceneOf()?.id;
    if (sid && String(playAllPending).toLowerCase() === String(sid).toLowerCase()) {
      playAllPending = null; playAllScene = `scene-${String(sid).toLowerCase()}`;
      v.play().catch(() => {});
    }
  };
  v.addEventListener('loadedmetadata', playFilmAll);
  v.addEventListener('canplay', playFilmAll);
  v.addEventListener('loadedmetadata', () => {
    if (v.videoWidth) setAspect(v.videoWidth, v.videoHeight);
    $('dur').textContent = `${fmt(v.duration)} · ${fps()} fps`; render();
  });
  const toggle = () => { if (!v.src || switching) return; v.paused ? v.play() : v.pause(); };
  const seekTo = (t) => { v.pause(); v.currentTime = Math.max(0, Math.min(v.duration || 0, t)); };
  // step exactly one frame: land in the middle of the frame so browsers show the right one
  const stepFrames = (k) => { const f = Math.max(0, frameOf(v.currentTime) + k); seekTo((f + 0.5) / fps()); };
  const seekBy = (d) => seekTo(v.currentTime + d);
  $('play').onclick = toggle;
  $('b1').onclick = () => seekBy(-1); $('f1').onclick = () => seekBy(1);
  $('bf').onclick = () => stepFrames(-1); $('ff').onclick = () => stepFrames(1);
  const setSpeed = (s) => { v.playbackRate = s; v2.playbackRate = s; $('speed').value = String(s); };
  $('speed').onchange = (e) => setSpeed(+e.target.value);
  const stepSpeed = (d) => { const o = [...$('speed').options].map((x) => +x.value); const i = Math.max(0, Math.min(o.length - 1, o.indexOf(v.playbackRate) + d)); setSpeed(o[i]); toast(W.speedTo(o[i])); };
  const setLoop = (on) => { loopOn = on; $('loop').classList.toggle('on', on); if (on && (range.a == null || range.b == null)) toast(W.markRange); };
  $('loop').onclick = () => setLoop(!loopOn);

  // the wave comes ready-made from the server: the page never has to download the film twice
  async function loadWave() {
    wave = null; drawTL();
    if (ver.audio === false) return;
    const id = `${video.id}/${ver.v}`, i = track(video.id, ver.v);
    try { const w = await api(`/api/wave/${id}${i ? `?a=${i}` : ''}`); if (id === `${video.id}/${ver.v}`) { wave = w; drawTL(); } } catch {}
  }

  // ---------------------------------------------------------------- pictures: a window that zooms and moves over the sheet
  const pic = $('pic'), pic2 = $('pic2');
  const isPic = () => video?.kind === 'picture', isSound = () => video?.kind === 'sound';
  const view = { s: 1, x: 0, y: 0, fitted: true };
  const picW = () => pic.naturalWidth || ver?.width || 16, picH = () => pic.naturalHeight || ver?.height || 9;
  function place() {
    const Wd = stage.clientWidth, H = stage.clientHeight, w = picW() * view.s, h = picH() * view.s;
    view.x = w <= Wd ? (Wd - w) / 2 : Math.min(0, Math.max(Wd - w, view.x));
    view.y = h <= H ? (H - h) / 2 : Math.min(0, Math.max(H - h, view.y));
    for (const el of [pic, pic2]) { el.style.width = picW() + 'px'; el.style.height = picH() + 'px'; el.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.s})`; }
    $('zPct').textContent = Math.round(view.s * 100) + '%';
    drawOv();
  }
  function fit() {
    if (!isPic()) return;
    const Wd = stage.clientWidth;
    view.s = Wd / picW(); view.x = view.y = 0; view.fitted = true;
    place();
  }
  function zoomAt(cx, cy, k) {
    const min = Math.min(stage.clientWidth / picW(), stage.clientHeight / picH()), s = Math.min(8, Math.max(min, view.s * k));
    view.x = cx - (cx - view.x) * (s / view.s); view.y = cy - (cy - view.y) * (s / view.s); view.s = s; view.fitted = false; place();
  }
  const zoomMid = (k) => zoomAt(stage.clientWidth / 2, stage.clientHeight / 2, k);
  const pan = (dx, dy) => { view.x += dx; view.y += dy; view.fitted = false; place(); };
  pic.onload = () => { fit(); layoutCmp(); };
  $('vFit').textContent = W.fitAll;
  $('zFit').textContent = W.fit; $('zFit').onclick = fit; $('zIn').onclick = () => zoomMid(1.5); $('zOut').onclick = () => zoomMid(1 / 1.5);
  // a film zooms too: the video elements are scaled inside the stage, the drawing layer follows contentRect()
  const lens = { z: 1, x: 0, y: 0 };
  function placeFilm() {
    const Wd = stage.clientWidth, H = stage.clientHeight;
    lens.z = Math.max(1, Math.min(8, lens.z));
    lens.x = Math.min(0, Math.max(Wd - Wd * lens.z, lens.x)); lens.y = Math.min(0, Math.max(H - H * lens.z, lens.y));
    const on = lens.z > 1.001, css = on ? `translate(${lens.x}px, ${lens.y}px) scale(${lens.z})` : '';
    for (const el of stage.querySelectorAll('video, .poster, canvas.hold')) { el.style.transformOrigin = '0 0'; el.style.transform = css; }
    $('vFit').hidden = !on; const mvb = document.querySelector('[data-tool=move]'); if (mvb) mvb.hidden = isPic() ? false : !on;
    if (!on && !isPic() && tool === 'move') setTool('arrow');
    layoutCmp(); drawOv();
  }
  const unzoom = () => { lens.z = 1; lens.x = lens.y = 0; placeFilm(); };
  $('vFit').onclick = unzoom;
  const bigger = () => (isPic() ? picW() * view.s > stage.clientWidth + 1 || picH() * view.s > stage.clientHeight + 1 : lens.z > 1.001);
  function zoomBy(cx, cy, k) {
    if (isPic()) return zoomAt(cx, cy, k);
    const z = Math.max(1, Math.min(8, lens.z * k));
    lens.x = cx - (cx - lens.x) * (z / lens.z); lens.y = cy - (cy - lens.y) * (z / lens.z); lens.z = z; placeFilm();
  }
  function moveBy(dx, dy) {
    if (isPic()) return pan(dx, dy);
    lens.x += dx; lens.y += dy; placeFilm();
  }
  // as in any picture viewer: a scroll moves, a pinch (the browser sends it with ctrl) or ctrl/cmd + wheel zooms
  stage.addEventListener('wheel', (e) => {
    if (!video || isSound()) return;
    e.preventDefault();      // never scroll the page behind, never swipe back in history
    const r = stage.getBoundingClientRect(), unit = e.deltaMode === 1 ? 16 : 1;
    let dx = e.deltaX * unit, dy = e.deltaY * unit;
    if (e.ctrlKey || e.metaKey) return zoomBy(e.clientX - r.left, e.clientY - r.top, Math.exp(-Math.max(-60, Math.min(60, dy)) * 0.01));
    if (e.shiftKey && !dx) { dx = dy; dy = 0; }
    if (bigger()) moveBy(-dx, -dy);
  }, { passive: false });
  const fingers = new Map(); let hold = null, spaceDown = false, grip = null, pinWas = null;
  const pinchNow = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const at = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  // true when the touch was for moving or zooming, not for drawing
  function gripDown(e) {
    if (isSound()) return false;
    ov.setPointerCapture(e.pointerId); fingers.set(e.pointerId, at(e));
    if (fingers.size === 2) { live = null; draft.pin = pinWas; grip = 'pinch'; hold = pinchNow(); refreshDraft(); drawOv(); return true; }
    if (fingers.size > 2) return true;
    if (tool === 'move' || ((spaceDown || e.button !== 0) && bigger())) { grip = 'pan'; hold = at(e); return true; }
    grip = null; pinWas = draft.pin; return false;      // a second finger undoes what the first began
  }
  function gripMove(e) {
    if (!fingers.has(e.pointerId)) return false;
    fingers.set(e.pointerId, at(e));
    if (grip === 'pinch') { if (fingers.size < 2) return true; const n = pinchNow(); moveBy(n.x - hold.x, n.y - hold.y); zoomBy(n.x, n.y, n.d / hold.d); hold = n; return true; }
    if (grip === 'pan') { const n = at(e); moveBy(n.x - hold.x, n.y - hold.y); hold = n; return true; }
    return false;
  }
  const gripUp = (e) => { fingers.delete(e.pointerId); if (!fingers.size) grip = null; };
  ov.addEventListener('pointerup', gripUp); ov.addEventListener('pointercancel', gripUp);
  document.addEventListener('keyup', (e) => { if (e.code === 'Space') spaceDown = false; });
  // put a note's mark in the middle of the window
  function focusMark(n) {
    const pts = (n.drawing || []).flatMap((s) => s.pts || [s.a, s.b]).concat(n.pin ? [n.pin] : []);
    if (!pts.length) return;
    const mid = (i) => (Math.min(...pts.map((p) => p[i])) + Math.max(...pts.map((p) => p[i]))) / 2;
    view.x = stage.clientWidth / 2 - mid(0) * picW() * view.s; view.y = stage.clientHeight / 2 - mid(1) * picH() * view.s; place();
  }

  // ---------------------------------------------------------------- drawing on the frame
  // note coordinates go from 0 to 1 inside the video picture (not the screen), so they work at any size
  function contentRect() {
    if (isPic()) return { x: view.x, y: view.y, w: picW() * view.s, h: picH() * view.s };
    const Wd = stage.clientWidth, H = stage.clientHeight, vw = v.videoWidth || ver?.width || 16, vh = v.videoHeight || ver?.height || 9;
    const s = Math.min(Wd / vw, H / vh), w = vw * s, h = vh * s, x = (Wd - w) / 2, y = (H - h) / 2;
    return { x: lens.x + x * lens.z, y: lens.y + y * lens.z, w: w * lens.z, h: h * lens.z };
  }
  const toNorm = (e) => { const r = ov.getBoundingClientRect(), c = contentRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left - c.x) / c.w)), Math.min(1, Math.max(0, (e.clientY - r.top - c.y) / c.h))]; };
  function paintShape(g, s, c, lw) {
    const P = ([x, y]) => [c.x + x * c.w, c.y + y * c.h];
    g.strokeStyle = s.color; g.fillStyle = s.color; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round';
    g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = lw * 1.2; g.beginPath();
    if (s.type === 'pen') { s.pts.forEach((p, i) => { const [x, y] = P(p); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
    else {
      const [x1, y1] = P(s.a), [x2, y2] = P(s.b);
      if (s.type === 'box') g.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
      else if (s.type === 'circle') { g.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2 || 1, Math.abs(y2 - y1) / 2 || 1, 0, 0, Math.PI * 2); g.stroke(); }
      else if (s.type === 'arrow') {
        g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
        const a = Math.atan2(y2 - y1, x2 - x1), L = lw * 5; g.beginPath();
        g.moveTo(x2, y2); g.lineTo(x2 - L * Math.cos(a - .45), y2 - L * Math.sin(a - .45)); g.lineTo(x2 - L * Math.cos(a + .45), y2 - L * Math.sin(a + .45)); g.closePath(); g.fill();
      }
    }
    g.shadowBlur = 0;
  }
  function paintPin(g, p, label, fill, c, r) {
    const x = c.x + p[0] * c.w, y = c.y + p[1] * c.h;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = fill; g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = r * .6; g.fill(); g.shadowBlur = 0;
    g.lineWidth = Math.max(2, r * .16); g.strokeStyle = '#fff'; g.stroke();
    g.fillStyle = '#fff'; g.font = `600 ${Math.round(r * .9)}px ui-monospace,Menlo,monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x, y + 1);
  }
  const nearNote = (n, t) => t >= here(n) - 0.75 && t <= here(n) + ((n.t2 ?? n.t) - n.t) + 0.75;      // which cards are lit
  // A mark is about one picture, so it is only ever shown on it: its own frames, never before them. While playing it
  // stays a second longer, long enough to find it, and goes at once at a cut (the film's shots, or the picture itself jumping).
  const LINGER = 1, frameOf_ = (t) => Math.floor(t * fps() + 1e-3), looks = new Map(), tiny = document.createElement('canvas');
  function thumbNow() {
    if (!v.videoWidth || v.seeking) return null;
    tiny.width = 16; tiny.height = 9; const g = tiny.getContext('2d', { willReadFrequently: true }); g.drawImage(v, 0, 0, 16, 9);
    return g.getImageData(0, 0, 16, 9).data;
  }
  function onItsPicture(n, t) {
    const from = here(n), to = from + ((n.t2 ?? n.t) - n.t);
    if (frameOf_(t) < frameOf_(from)) return false;
    if (frameOf_(t) <= frameOf_(to) + 2) { if (!v.paused) { const d = thumbNow(); if (d) looks.set(n.id, d); } return true; }
    const was = looks.get(n.id);
    if (v.paused || !was || t > to + LINGER || shotsNow().some(([s]) => s > from + 0.5 / fps() && s <= t + 0.001)) return false;
    const d = thumbNow(); if (!d) return false;
    let far = 0; for (let i = 0; i < d.length; i += 4) far += Math.abs(d[i] - was[i]) + Math.abs(d[i + 1] - was[i + 1]) + Math.abs(d[i + 2] - was[i + 2]);
    if (far / (d.length / 4 * 3) > 30) { looks.delete(n.id); return false; }
    return true;
  }
  function drawOv() {
    const dpr = window.devicePixelRatio || 1, Wd = stage.clientWidth, H = stage.clientHeight;
    if (ov.width !== Math.round(Wd * dpr) || ov.height !== Math.round(H * dpr)) { ov.width = Math.round(Wd * dpr); ov.height = Math.round(H * dpr); }
    const g = ov.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, Wd, H);
    if (!video) return;
    const c = contentRect(), t = v.currentTime, col = STCOL();
    for (const n of notes) {
      if ((n.status === 'approved' || n.status === 'discarded') && n.id !== selected) continue;
      if (isDone(n) && n.version !== ver.v) continue;
      if (!isPic() && !onItsPicture(n, t)) continue;
      (n.drawing || []).forEach((s) => paintShape(g, s, c, 3));
      if (n.pin) paintPin(g, n.pin, String(n.id), col[n.status] || col.open, c, 13);
    }
    draft.shapes.forEach((s) => paintShape(g, s, c, 3));
    if (live) paintShape(g, live, c, 3);
    if (draft.pin) paintPin(g, draft.pin, '+', col.open, c, 13);
  }
  ov.addEventListener('pointerdown', (e) => {
    if (!video || gripDown(e)) return;
    pin(true); v.pause(); leavePoster(); const p = toNorm(e);
    if (tool === 'pin') { draft.pin = p; refreshDraft(); drawOv(); return; }
    ov.setPointerCapture(e.pointerId);
    live = tool === 'pen' ? { type: 'pen', color, pts: [p] } : { type: tool, color, a: p, b: p };
  });
  ov.addEventListener('pointermove', (e) => {
    if (gripMove(e) || !live) return; const p = toNorm(e);
    if (live.type === 'pen') { const q = live.pts[live.pts.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.003) live.pts.push(p); } else live.b = p;
    drawOv();
  });
  function endShape() {
    if (!live) return;
    const big = live.type === 'pen' ? live.pts.length > 2 : Math.hypot(live.b[0] - live.a[0], live.b[1] - live.a[1]) > 0.015;
    const r4 = ([x, y]) => [+x.toFixed(4), +y.toFixed(4)];
    if (big) { if (live.pts) live.pts = live.pts.map(r4); else { live.a = r4(live.a); live.b = r4(live.b); } draft.shapes.push(live); }
    else if (live.type === 'arrow') draft.pin = live.a;      // a tap with the arrow marks the point
    live = null; refreshDraft(); drawOv();
  }
  ov.addEventListener('pointerup', endShape); ov.addEventListener('pointercancel', endShape);
  const setTool = (t) => { tool = t; document.querySelectorAll('[data-tool]').forEach((b) => { b.classList.toggle('on', b.dataset.tool === t); b.setAttribute('aria-pressed', b.dataset.tool === t); }); $('toolcol')?._sync?.(); stage.classList.toggle('tool-pin', t === 'pin'); $('reviewView').classList.toggle('moving', t === 'move'); };
  document.querySelectorAll('[data-tool]').forEach((b) => (b.onclick = () => setTool(b.dataset.tool)));
  document.querySelectorAll('.sw').forEach((b) => (b.onclick = () => { color = b.dataset.c; setSwatch(); }));
  const setSwatch = () => { document.querySelectorAll('.sw').forEach((x) => { x.classList.toggle('on', x.dataset.c === color); x.setAttribute('aria-pressed', x.dataset.c === color); }); $('toolcol')?._sync?.(); };
  setTool(tool); setSwatch();
  const undoShape = () => { if (draft.shapes.length) draft.shapes.pop(); else if (draft.pin) draft.pin = null; refreshDraft(); drawOv(); };
  if ($('undo')) $('undo').onclick = undoShape;
  function clearDraft() { stopEditing(); draft = { pin: null, shapes: [] }; range = { a: null, b: null }; anchor = null; setLoop(false); refreshDraft(); showMoment(); drawOv(); drawTL(); }
  function chip(el, label, onRemove) {
    el.hidden = false; el.innerHTML = ''; el.append(document.createTextNode(label));
    const b = document.createElement('button'); b.innerHTML = X_ICON; b.title = W.remove; b.setAttribute('aria-label', W.remove); b.onclick = onRemove; el.append(b);
  }
  function refreshDraft() {
    const names = draft.shapes.map((s) => W['t' + s.type[0].toUpperCase() + s.type.slice(1)] || s.type);
    if (draft.pin) names.push(W.point);
    if (names.length) {
      chip($('drawChip'), names.length > 2 ? `${draft.shapes.length} ${W.drawings}` : names.join(' + ').toLowerCase(), () => { draft = { pin: null, shapes: [] }; refreshDraft(); drawOv(); });
      const dot = document.createElement('i'); dot.style.background = draft.shapes.at(-1)?.color || 'var(--accent)'; $('drawChip').prepend(dot);
    } else $('drawChip').hidden = true;
    showMoment(); updateAdd();
  }
  // ---------------------------------------------------------------- change your own note: it comes back into the box
  let editing = null;
  function stopEditing() {
    if (editing == null) return;
    editing = null; txt.value = ''; $('editChip').hidden = true; $('addWord').textContent = W.add; txt.style.height = ''; updateAdd();
  }
  async function startEdit(n) {
    tour = null; setCompare(null);
    if (n.version !== ver.v) { location.hash = `#/${video.id}/v${n.version}`; setVersion(n.version, false); }
    clearDraft(); editing = n.id; selected = null; hidePoster();
    txt.value = n.text; draft = { pin: n.pin ? [...n.pin] : null, shapes: JSON.parse(JSON.stringify(n.drawing || [])) };
    $('addWord').textContent = W.saveChange;
    chip($('editChip'), W.changing(n.id), () => { clearDraft(); render(); });
    refreshDraft(); grow();
    const go = () => seekTo(T.mid(n.t, fps()));
    if (isPic()) { pic.decode().then(() => focusMark(n)).catch(() => {}); render(); txt.focus(); return; }
    if (v.readyState >= 1) go(); else v.addEventListener('loadedmetadata', go, { once: true });
    render(); txt.focus(); stage.scrollIntoView({ block: 'nearest' });
  }
  // ---------------------------------------------------------------- the moment a note is about
  let anchor = null, adding = false;      // anchor: where the film was when the person began to type or draw
  const updateAdd = () => { $('add').disabled = $('addAlt').disabled = adding || switching || !txt.value.trim(); $('addAlt').hidden = !!editing; };
  const editedNote = () => (editing != null ? notes.find((x) => x.id === editing) : null);
  const momentNow = () => editedNote()?.t ?? range.a ?? anchor ?? (posterUp() ? ver.poster : v.currentTime);
  function showMoment() {
    if (!video || !ver) return;
    $('whenRow').hidden = isPic();
    const a = momentNow();
    $('atChip').textContent = fmt(a); $('atChip').classList.toggle('held', anchor != null || range.a != null);
    $('endChip').textContent = range.b != null ? `→ ${fmt(range.b)}` : `→ ${W.end}`;
    $('endChip').classList.toggle('set', range.b != null); $('endX').hidden = range.b == null;
  }
  function pin(again) {
    if (isPic() || !video) return;
    v.pause();
    if (anchor != null && !again) return;
    anchor = posterUp() ? ver.poster : v.currentTime; if (posterUp()) leavePoster();
    showMoment();
  }
  // a stretch: to where the film is now if that is later, else one second long
  function setEnd() {
    pin();
    const a = range.a ?? anchor ?? v.currentTime, t = v.currentTime;
    range = { a: +a.toFixed(3), b: +(t > a + 0.2 ? t : Math.min(a + 1, v.duration || a + 1)).toFixed(3) };
    refreshDraft(); drawTL();
  }
  $('endChip').onclick = setEnd;
  $('endX').onclick = () => { range = { a: null, b: null }; setLoop(false); refreshDraft(); drawTL(); };
  $('atChip').onclick = () => { hidePoster(); seekTo(T.mid(momentNow(), fps())); };
  function grow() { txt.style.height = 'auto'; txt.style.height = `${Math.min(txt.scrollHeight, 168)}px`; }
  txt.addEventListener('focus', () => pin());
  txt.addEventListener('input', () => { pin(); grow(); updateAdd(); });
  txt.addEventListener('blur', () => { if (!txt.value.trim() && !draft.shapes.length && !draft.pin) { anchor = null; showMoment(); } });

  const markA = () => { if (!video) return; range.a = +v.currentTime.toFixed(3); if (range.b != null && range.b <= range.a) range.b = null; refreshDraft(); drawTL(); tick(); };
  const markB = () => { if (!video) return; const t = +v.currentTime.toFixed(3); if (range.a == null || t <= range.a) { toast(W.startFirst); return; } range.b = t; refreshDraft(); drawTL(); };

  // picture of the frame with the drawing, so the editor (or agent) sees exactly what you saw
  function snapshot(n) {
    if (isSound()) return waveShot();
    const el = isPic() ? pic : v, vw = el.videoWidth || el.naturalWidth, vh = el.videoHeight || el.naturalHeight; if (!vw) return null;
    const s = Math.min(1, (isPic() ? 2200 : 1280) / Math.max(vw, vh)), Wd = Math.round(vw * s), H = Math.round(vh * s);
    const cv = document.createElement('canvas'); cv.width = Wd; cv.height = H; const g = cv.getContext('2d');
    if (isPic()) { g.fillStyle = '#fff'; g.fillRect(0, 0, Wd, H); }      // see-through sheets would save black
    try { g.drawImage(el, 0, 0, Wd, H); } catch { return null; }
    const c = { x: 0, y: 0, w: Wd, h: H };
    (n.drawing || []).forEach((sh) => paintShape(g, sh, c, isPic() ? Math.max(2.5, Math.min(Wd / 200, (3 / view.s) * s)) : Math.max(3, Wd / 200)));      // thin if drawn zoomed in
    if (n.pin) paintPin(g, n.pin, String(n.id || '+'), STCOL().open, c, Math.max(13, Wd / 40));
    try { return cv.toDataURL('image/jpeg', 0.86); } catch { return null; }
  }

  function waveShot() {
    const cv = document.createElement('canvas'); cv.width = tl.width; cv.height = tl.height; const g = cv.getContext('2d');
    g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(tl, 0, 0);
    try { return cv.toDataURL('image/jpeg', 0.86); } catch { return null; }
  }

  // ---------------------------------------------------------------- add a note
  $('add').onclick = async () => {
    const s = txt.value.trim(); if (!s) { txt.focus(); toast(W.writeFirst); return; }
    if (!video || switching) return;
    if (!author) { askName(() => $('add').click()); return; }
    if (adding) return;
    adding = true; updateAdd();
    if (!(await settle())) { adding = false; updateAdd(); return; }
    const held = range.a ?? anchor;
    if (editing == null && !isPic() && held != null && Math.abs(v.currentTime - held) > 0.02) { v.currentTime = held; await new Promise((r) => v.addEventListener('seeked', r, { once: true })); }
    const n = { version: ver.v, t: +(held ?? v.currentTime).toFixed(6), t2: range.b != null ? +range.b.toFixed(6) : null, text: s, author, browser: browserId, lang: curLang(),
      pin: draft.pin ? draft.pin.map((x) => +x.toFixed(4)) : null, drawing: draft.shapes };
    n.id = notes.reduce((m, x) => Math.max(m, x.id || 0), 0) + 1;   // best guess for the label on the picture
    const id = editing;
    if (id != null) n.id = id;
    n.image = snapshot(n);
    try {
      if (id != null) {
        const old = notes.find((x) => x.id === id);
        await act(old, { action: 'edit', text: s, drawing: n.drawing, pin: n.pin, image: n.image });
        clearDraft(); grow(); render(); toast(W.saved); return;
      }
      const r = await post(`/api/notes/${video.id}`, n);
      written.add(r.note.id); notes.push(r.note); notes.sort((a, b) => a.t - b.t || a.id - b.id);
      txt.value = ''; keepNote(); clearDraft(); grow(); selected = null; render(); toast(W.saved);
      if (n.image && !r.note.image) toast(W.imageFailed, { warn: true });
    } catch {} finally { adding = false; updateAdd(); }
  };
  const keepNote = () => { if (!video || editing) return; try { txt.value ? localStorage.setItem(`retake-note-${video.id}`, txt.value) : localStorage.removeItem(`retake-note-${video.id}`); } catch {} };
  txt.addEventListener('input', keepNote);
  ways($('add'), $('addAlt'), $('addWord'), $('add').onclick);
  txt.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') (e.shiftKey ? $('addAlt') : $('add')).click(); if (e.key === 'Escape') txt.blur(); });

  // ---------------------------------------------------------------- list of notes
  const visible = (n) => filter === 'all' || (filter === 'pend' ? needs(n) || n.queued || n.queued_status || ((written.has(n.id) || n.id === selected) && isOpen(n)) : isDone(n));      // what was just written stays in view
  document.querySelectorAll('#filt button').forEach((b) => (b.onclick = () => { filter = b.dataset.f; document.querySelectorAll('#filt button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); render(); }));
  const written = new Set();      // notes written since the page was opened
  // Three tabs, the same everywhere. A number on "To do" for what waits on the reviewer, one on "Fixed" for fixes not yet looked at.
  function tabs(count) {
    for (const [f, name, n] of [['pend', W.fPending, count.pend], ['fixed', W.fFixed, count.fresh], ['all', W.fAll, 0]]) {
      const b = $('filt').querySelector(`[data-f=${f}]`); b.textContent = name; if (n) { const i = document.createElement('i'); i.className = 'badge'; i.textContent = n; b.append(i); }
    }
    return filter;
  }
  // a fix is new until the Fixed tab has been opened on it (fixed again: new again)
  const fixKey = (n) => `${n.id}:${(n.replies || []).filter((r) => r.kind === 'agent').length}`;
  const seenFixes = (item) => { try { return new Set(JSON.parse(localStorage.getItem(`retake-fixed-${item}`) || '[]')); } catch { return new Set(); } };
  const freshFixes = (item, list) => { const s = seenFixes(item); return list.filter((n) => !s.has(fixKey(n))).length; };
  function sawFixes(item, list) { try { localStorage.setItem(`retake-fixed-${item}`, JSON.stringify([...new Set([...seenFixes(item), ...list.map(fixKey)])].slice(-600))); } catch {} }
  const isDone = (n) => n.status === 'fixed' || n.status === 'approved';
  const isOpen = (n) => n.status === 'open' || n.status === 'still_there';
  // buttons offered and not yet tapped, or a wording offered and nothing said since
  function needs(n) {
    if (n.status === 'discarded' || n.status === 'approved') return false;
    const reps = n.replies || [], after = (i) => reps.slice(i + 1).some((r) => r.kind !== 'agent' && r.text);
    const c = reps.findLastIndex((r) => r.choices), w = reps.findLastIndex((r) => r.kind === 'agent' && r.wording);
    return (c >= 0 && !reps[c].chosen && !after(c)) || (w >= 0 && isOpen(n) && !after(w)) || (!!n.proposal && isOpen(n) && !reps.some((r) => r.kind !== 'agent' && r.text));
  }
  // "new answer" is for what the reviewer asked or offered, not for every remark of theirs that gets a reply
  const ASKS = /\?|\b(maybe|something like|how about|what if|wdyt|should we|could we)\b/i;
  const asked = (n) => ASKS.test([n, ...(n.replies || [])].filter((r) => r.kind !== 'agent' && r.text).at(-1)?.text || '');
  const folded_ = new Set();      // items whose "is on it" line is open
  function onItLine(box, item, n, fill, who) {
    if (!n) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'onit'; b.textContent = W.onIt2(who || notes.flatMap((x) => x.replies || []).find((r) => r.kind === 'agent')?.author || 'Agent', n); b.setAttribute('aria-expanded', folded_.has(item));
    b.onclick = () => { folded_.has(item) ? folded_.delete(item) : folded_.add(item); window.RT.redraw(); };
    box.append(b); if (folded_.has(item)) fill();
  }
  const when = (n) => (isPic() ? W.show : n.t2 != null ? `${fmt(n.t)} → ${fmt(n.t2)}` : fmt(n.t));
  function goNote(n) {
    if (isPic()) { stopEditing(); selected = n.id; const to = isDone(n) && n.fixed_in ? n.fixed_in : n.version; if (to !== ver.v) { location.hash = `#/${video.id}/v${to}`; setVersion(to, false); pic.decode().then(() => focusMark(n)).catch(() => {}); } else focusMark(n); render(); return; }
    stopEditing(); selected = n.id; hidePoster(); seekTo(T.mid(here(n), fps()));
    range = n.t2 != null ? { a: here(n), b: here(n) + n.t2 - n.t } : { a: null, b: null };
    refreshDraft(); render();
  }
  // what a reply brings along: files to see or hear right there, choices to tap, a link to another item
  const unfolded = new Set(), sounds = new Audio();
  function big(a, url) {
    const back = document.createElement('div'); back.className = 'lightbox';
    const x = document.createElement(a.kind === 'film' ? 'video' : 'img'); x.src = url; if (a.kind === 'film') { x.controls = true; x.autoplay = true; }
    const gone = () => { back.remove(); removeEventListener('keydown', esc, true); }, esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); gone(); } };
    back.onclick = (e) => { if (e.target === back || x.tagName === 'IMG') gone(); };
    addEventListener('keydown', esc, true); back.append(x); document.body.append(back);
  }
  async function chooseOn(r, choice) {
    if (!author) return askName(() => chooseOn(r, choice));
    await post(`/api/choose/${video.id}`, { note: r.nid, reply: r.ri, choice, author });
    r.chosen = choice;
    if (ver) loadNotes(true); else window.SCRIPT.refresh();
  }
  function carried(into, r, o) {
    const rest = new Set(r.choices || []), box = document.createElement('div'); box.className = 'carried';
    const tap = (label) => { const k = document.createElement('button'); k.className = `pick${r.chosen === label ? ' on' : ''}${r.chosen === label && r.queued_choice ? ' queued' : ''}`; k.textContent = r.chosen === label ? `✓ ${label}` : label; k.setAttribute('aria-pressed', r.chosen === label); k.onclick = (e) => { e.stopPropagation(); chooseOn(r, label); }; return k; };
    for (const a of r.attach || []) {
      const row = document.createElement('div'), url = `${CFG.base}/attach/${video.id}/${a.file}`; row.className = `att ${a.kind}`;
      const name = document.createElement('span'); name.textContent = a.label;
      if (a.kind === 'sound') {
        const k = document.createElement('button'); k.className = 'pl'; k.textContent = '▶'; k.setAttribute('aria-label', `${W.playOne} ${a.label}`);
        k.onclick = (e) => { e.stopPropagation(); const same_ = sounds.dataset.url === url && !sounds.paused; sounds.pause(); if (same_) return; sounds.dataset.url = url; sounds.src = url; k.textContent = '❚❚'; sounds.onpause = sounds.onended = () => (k.textContent = '▶'); sounds.play().catch(() => {}); };
        row.append(k, name);
      } else {
        const x = document.createElement(a.kind === 'film' ? 'video' : 'img'); x.src = a.kind === 'film' ? `${url}#t=0.1` : url; if (a.kind === 'film') { x.muted = true; x.preload = 'metadata'; } else x.alt = a.label;
        x.onclick = (e) => { e.stopPropagation(); big(a, url); };
        row.append(x, name);
      }
      if (rest.delete(a.label)) row.append(tap(a.label));
      box.append(row);
    }
    if (rest.size) { const row = document.createElement('div'); row.className = 'picks'; row.append(...[...rest].map(tap)); box.append(row); }
    if (r.choices?.length && r.nid > 0 && !r.closed) {
      let row = box.querySelector('.picks');
      if (!row) { row = document.createElement('div'); row.className = 'picks'; box.append(row); }
      row.append(discarder(video.id, r.nid));
    }
    if (r.see) {
      const k = document.createElement('button'); k.className = 'see-item'; k.textContent = `→ ${rowOf(r.see)?.title || project.videos.find((x) => x.id === r.see)?.title || r.see}`;
      k.onclick = (e) => { e.stopPropagation(); try { sessionStorage.setItem('retake-back', JSON.stringify({ hash: location.hash, line: o.line ?? null, item: r.see })); } catch {} location.hash = `#/${r.see}`; };
      box.append(k);
    }
    const more = o.extra?.(r); if (more) box.append(more);
    if (box.children.length) into.append(box);
  }
  // after following a link: the way back to where it was asked
  function wayBack() {
    let from = null; try { from = JSON.parse(sessionStorage.getItem('retake-back') || 'null'); } catch {}
    $('backTo')?.remove();
    if (!from || !location.hash.startsWith(`#/${from.item}`)) return;
    const k = document.createElement('button'); k.id = 'backTo'; k.className = 'btn small primary backto'; k.textContent = W.backThere;
    k.onclick = () => { try { sessionStorage.removeItem('retake-back'); } catch {} window.RT.goLine = from.line; k.remove(); location.hash = from.hash; };
    document.body.append(k);
  }
  window.addEventListener('hashchange', wayBack);
  // what of the agent's the reviewer has opened, and which offer is still waiting for them
  const seenOf = () => { try { return JSON.parse(localStorage.getItem(`retake-seen-${video.id}`) || '{}'); } catch { return {}; } };
  const theirs = (n) => (n.replies || []).filter((r) => r.kind === 'agent');
  function sawNote(n) {
    const s = seenOf(); if (s[n.id] === theirs(n).length) return;
    s[n.id] = theirs(n).length; try { localStorage.setItem(`retake-seen-${video.id}`, JSON.stringify(s)); } catch {}
  }
  function offered(n, reps) {
    let i = reps.length - 1; while (i >= 0 && !reps[i].choices) i--;
    if (i >= 0 && !reps[i].chosen && n.status !== 'approved' && n.status !== 'discarded' && !reps.slice(i + 1).some((r) => r.kind !== 'agent' && r.text)) return reps[i];
    const last = reps.filter((r) => r.kind === 'agent').at(-1);
    return last?.attach ? last : null;
  }
  function noteCard(n, o = {}) {
      const go = o.go || (() => goNote(n));
      const d = document.createElement('div'); d.className = `note st-${n.status}` + (o.picked ?? n.id === selected ? ' picked' : '') + (n.t2 != null ? ' ranged' : ''); d.dataset.id = n.id; d.tabIndex = 0;
      const own = o.plain ? !!o.remove : CFG.owner || !!n.mine, isPicked = o.picked ?? n.id === selected;
      if (!o.plain && isPicked) sawNote(n);
      const unread = !o.plain && n.status !== 'approved' && theirs(n).length > (seenOf()[n.id] || 0) && (asked(n) || needs(n));
      const answered = theirs(n).some((r) => !n.taken_at || r.at >= n.taken_at);      // then nobody is "on it" any more
      d.innerHTML = `<div class="num" aria-hidden="true">${n.id < 0 ? '…' : esc(n.num ?? n.id)}</div>
        <div class="nbody"><div class="nmeta"><button class="t">${esc(o.label ?? when(n))}</button><span class="author"></span><span class="onv">${esc(o.onV ?? W.onV(n.version))}</span>
        ${o.state !== undefined ? (o.state ? `<span class="label ${o.state.cls}">${esc(o.state.text)}</span>` : '') : `<span class="label ${esc(n.status)}">${esc(W['s_' + n.status] || n.status)}${n.status === 'fixed' && n.fixed_in ? ' · v' + esc(n.fixed_in) : ''}</span>`}${unread ? `<span class="label fixed">${esc(W.newAnswer)}</span>` : n.taken_by && !answered && (n.status === 'open' || n.status === 'still_there') ? `<span class="label">${esc(W.onIt(n.taken_by))}</span>` : ''}</div>
        <div class="ntext"></div></div>
        ${own ? `<button class="x" title="${esc(W.remove)}" aria-label="${esc(W.remove)}">${X_ICON}</button>` : '<span></span>'}`;
      d.querySelector('.author').textContent = n.author || '';
      if (n.queued || n.queued_status) { d.classList.add('queued'); const l = document.createElement('span'); l.className = 'label queued'; l.textContent = W.waitingMark; d.querySelector('.nmeta').append(l); }
      d.querySelector('.ntext').textContent = (n.text || '') + ((n.drawing || []).length ? '  ✎' : '');
      if (n.ri != null) carried(d.querySelector('.ntext'), { ...n, nid: n.nid ?? n.id, closed: n.status === 'discarded' }, o);
      const body = d.querySelector('.nbody');
      let reps = (n.replies || []).map((r, i) => ({ ...r, ri: r.ri ?? i, nid: r.nid ?? n.id })).filter((r) => r.text || r.attach || r.choices || r.see || r.say_as);
      const long = !o.plain && reps.length > 2;      // a long talk opens at its last word
      const still = [...reps].reverse().find((r) => r.choices), aside = long && still && still !== reps.at(-1);
      if (long) o = { ...o, earlier: { n: reps.length - (aside ? 2 : 1), shown: unfolded.has(n.id), toggle: () => { unfolded.has(n.id) ? unfolded.delete(n.id) : unfolded.add(n.id); render(); } } };
      const whole = reps;
      if (long && !unfolded.has(n.id)) {      // folded to the last word, and to the latest choices, tapped or not
        const last = reps.at(-1);
        reps = aside ? [still, last] : [last];
      }
      const peek = !isPicked && (o.plain ? o.peek : offered(n, whole));      // folded, but not hidden: the clip and the buttons
      if (peek) { const p = document.createElement('div'); p.className = 'peek'; carried(p, { ...peek, closed: n.status === 'discarded' }, o); if (p.children.length) body.append(p); }
      if (o.earlier) { const k = document.createElement('button'); k.className = 'earlier'; k.textContent = o.earlier.shown ? W.fewer : W.earlier(o.earlier.n); k.onclick = (e) => { e.stopPropagation(); o.earlier.toggle(); }; body.insertBefore(k, body.querySelector('.ntext')); }
      if (reps.length) {
        const box = document.createElement('div'); box.className = 'replies';
        for (const r of reps) { const e = document.createElement('div'); e.className = 'reply ' + (r.kind === 'agent' ? 'agent' : ''); e.innerHTML = '<b></b> <span class="txt"></span><span class="when"></span>'; e.querySelector('b').textContent = r.author + ':'; e.querySelector('.txt').textContent = r.text || ''; e.querySelector('.when').textContent = r.queued ? W.waitingMark : ago(r.at); if (r.queued) e.classList.add('queued'); carried(e, { ...r, closed: n.status === 'discarded' }, o); box.append(e); }
        body.append(box);
      }
      if (n.image) { const a = document.createElement('a'); a.href = `${CFG.base}/img/${video.id}/${n.id}.jpg`; a.target = '_blank'; a.rel = 'noopener'; const im = document.createElement('img'); im.className = 'nimg'; im.loading = 'lazy'; im.alt = ''; im.src = a.href + '?m=' + Math.round(notesMtime); a.append(im); body.append(a); }
      if (n.status === 'discarded') {      // why, and the way back: on every kind of card
        const g = document.createElement('div'); g.className = 'gone';
        const s = document.createElement('span'); s.textContent = [W.s_discarded, n.discarded?.why].filter(Boolean).join(' · ');
        const k = document.createElement('button'); k.className = 'btn small ghost'; k.textContent = W.bringBack; k.onclick = (e) => { e.stopPropagation(); bringBack(video.id, n.nid ?? n.id); };
        g.append(s, k); body.append(g);
      }
      if (!o.plain) {
      const acts = document.createElement('div'); acts.className = 'acts';
      const mk = (label, fn, cls = 'btn small') => { const b = document.createElement('button'); b.className = cls; b.textContent = label; b.onclick = (e) => { e.stopPropagation(); fn(); }; acts.append(b); };
      if (!CFG.owner && isDone(n)) { if (!n.queued) mk(W.notRight, () => { const go = () => act(n, { action: 'status', status: 'still_there' }); if (author) go(); else askName(go); }); }
      else if (n.status === 'fixed') { mk(W.approve, () => act(n, { action: 'status', status: 'approved' }), 'btn small primary'); mk(W.stillThere, () => act(n, { action: 'status', status: 'still_there' })); }
      else if (n.status === 'approved' || n.status === 'still_there') mk(W.reopen, () => act(n, { action: 'status', status: 'open' }), 'btn small ghost');
      // the reviewer's word is final: they may close a note that is still open (Reopen undoes it)
      if (!CFG.owner && !n.queued && (n.status === 'open' || n.status === 'still_there')) mk(W.markFixed, () => { const go = () => act(n, { action: 'status', status: 'approved' }); if (author) go(); else askName(go); }, 'btn small primary');
      // the owner (a human editor) closes the loop here; agents use the CLI / MCP
      if (CFG.owner && (n.status === 'open' || n.status === 'still_there')) mk(W.markFixed, () => act(n, { action: 'fixed', version: video.latest }), 'btn small primary');
      if (own && (n.status === 'open' || n.status === 'still_there')) mk(W.edit, () => startEdit(n), 'btn small ghost');
      if (!n.queued) mk(W.reply, () => openReply(n, body), 'btn small ghost');
      body.append(acts);
      }
      d.querySelector('.t').onclick = (e) => { e.stopPropagation(); go(); };
      d.onclick = (e) => { if (e.target.closest('button,a,input')) return; go(); };
      d.onkeydown = (e) => { if (e.key === 'Enter' && e.target === d) go(); };
      const xb = d.querySelector('.x');
      if (xb) {
        let armed = null;
        xb.onclick = (e) => {
          e.stopPropagation();
          if (!armed) { toast(W.deleteQ); armed = setTimeout(() => (armed = null), 3000); return; }
          clearTimeout(armed); armed = null; if (o.remove) return o.remove(); if (selected === n.id) selected = null; act(n, { action: 'delete' });
        };
      }
      return d;
  }
  function render() {
    if (!video) return;
    if (!ver) return window.SCRIPT.cards();      // a script's talks
    const L = $('notes'), typing = L.contains(document.activeElement) && document.activeElement.closest('.replybox'), keep = L.scrollTop; L.innerHTML = '';
    const done = notes.filter(isDone);
    tabs({ pend: notes.filter(needs).length, fresh: filter === 'fixed' ? 0 : freshFixes(video.id, done) });
    if (filter === 'fixed') sawFixes(video.id, done);
    const shown = notes.filter(visible);
    const put = (n) => {
      const d = noteCard(n);
      L.append(d);
      if (replying && replying.id === n.id) openReply(n, d.querySelector('.nbody'), !!typing);   // a new note from someone else must not erase a reply being typed
    };
    shown.forEach(put);
    if (filter === 'pend') {
      const theirs_ = notes.filter((n) => isOpen(n) && !visible(n));
      if (!notes.some(needs) && notes.length) L.append(Object.assign(document.createElement('p'), { className: 'none', textContent: W.noneForYou }));
      onItLine(L, video.id, theirs_.length, () => theirs_.forEach(put));
    }
    L.scrollTop = keep;
    if (selected !== shownSel) { shownSel = selected; const el = L.querySelector('.picked'); if (el) el.scrollIntoView({ block: 'nearest' }); }
    const fixed = notes.filter((n) => n.status === 'fixed').length;
    $('tourBtn').hidden = !CFG.owner || !fixed || !!tour; $('tourBtn').textContent = W.checkFixes(fixed);
    $('nonotes').hidden = L.children.length > 0;
    $('nonotes').textContent = notes.length ? W.noneHere : W.noNotes;
    const pend = notes.filter((n) => n.status === 'open' || n.status === 'still_there').length;
    $('count').textContent = notes.length ? W.pendingOf(pend, notes.length) : '';
    if (isPic() || isSound()) $('nonotes').textContent = notes.length ? W.noneHere : isPic() ? W.picHint : W.soundHint;
    showMoment(); updateAdd();
    renderTour(); drawOv(); drawTL(); markCurrent(); showLines(); showNow();
  }
  let replying = null, shownSel = null;
  function openReply(n, body, focus = true) {
    if (!author) { askName(() => openReply(n, body)); return; }
    if (body.querySelector('.replybox')) return;
    const f = document.createElement('form'); f.className = 'replybox';
    f.innerHTML = `<input maxlength="2000" placeholder="${esc(W.replyPh)}"><button class="btn small primary">${esc(W.send)}</button>`;
    f.onclick = (e) => e.stopPropagation();
    const i = f.querySelector('input');
    if (!replying || replying.id !== n.id) replying = { id: n.id, text: '' };
    i.value = replying.text; i.oninput = () => { replying = { id: n.id, text: i.value }; };
    f.onsubmit = async (e) => {
      e.preventDefault(); const t = i.value.trim(); if (!t) return;
      replying = null;
      try { await act(n, { action: 'reply', text: t }); } catch { replying = { id: n.id, text: t }; }
    };
    body.append(f); if (focus) i.focus();
  }
  function markCurrent() {
    const t = v.currentTime;
    document.querySelectorAll('.note').forEach((el) => { const n = notes.find((x) => x.id === +el.dataset.id); el.classList.toggle('cur', !!n && nearNote(n, t)); });
  }

  // ---------------------------------------------------------------- check fixes, one by one
  function startTour() {
    const ids = notes.filter((n) => n.status === 'fixed').map((n) => n.id);
    if (!ids.length) return; tour = { ids, i: 0 }; showTourNote();
  }
  async function showTourNote() {
    await loadFilm().catch(() => {});
    const n = tour && notes.find((x) => x.id === tour.ids[tour.i]);
    if (!n) { tour = null; render(); return; }
    // show the version that has the fix, next to the one the note was written on
    const fixedIn = n.fixed_in && video.versions.some((y) => y.v === n.fixed_in) ? n.fixed_in : video.latest;
    if (ver.v !== fixedIn) { location.hash = `#/${video.id}/v${fixedIn}`; setVersion(fixedIn, false); }
    if (n.version !== ver.v && video.versions.some((y) => y.v === n.version)) setCompare(n.version);
    selected = n.id; hidePoster(); range = n.t2 != null ? { a: here(n), b: here(n) + n.t2 - n.t } : { a: null, b: null };
    const go = () => { seekTo(T.mid(here(n), fps())); if (n.t2 != null) setLoop(true); };
    if (isPic()) { refreshDraft(); render(); pic.decode().then(() => focusMark(n)).catch(() => {}); return; }
    if (v.readyState >= 1) go(); else v.addEventListener('loadedmetadata', go, { once: true });
    refreshDraft(); render();
  }
  function renderTour() {
    const el = $('tour');
    const n = tour && notes.find((x) => x.id === tour.ids[tour.i]);
    if (!n) { el.hidden = true; return; }
    el.hidden = false;
    // on a phone the card goes right under the film, so the line and Approve are on one screen
    const phone = matchMedia('(max-width: 900px)').matches, place = phone ? $('now') : document.querySelector('.side .compose');
    if (place.nextElementSibling !== el) { place.after(el); if (phone) stage.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    const lastReply = [...(n.replies || [])].reverse().find((r) => r.text && r.kind === 'agent') || [...(n.replies || [])].reverse().find((r) => r.text);
    el.innerHTML = `<div class="h"></div><div class="what"></div><div class="ans"></div>
      <div class="row"><button class="btn small primary" data-a="ok">${esc(W.approve)} (Y)</button><button class="btn small" data-a="again">${esc(W.stillThere)}</button><button class="btn small" data-a="play">${esc(W.playHere)}</button>${cmpVer ? `<button class="btn small" data-a="ab">${esc(W.compareAB)} (B)</button>` : ''}<button class="btn small ghost" data-a="skip">${esc(W.skip)}</button><button class="btn small ghost" data-a="end">${esc(W.stop)}</button></div>`;
    el.querySelector('.h').textContent = `${W.checking(tour.i + 1, tour.ids.length)} · #${n.id} · ${when(n)}`;
    el.querySelector('.what').textContent = n.text;
    el.querySelector('.ans').textContent = lastReply ? `${lastReply.author}: ${lastReply.text}` : '';
    el.querySelectorAll('button').forEach((b) => (b.onclick = () => tourAct(b.dataset.a)));
  }
  async function tourAct(a) {
    if (!tour) return; const n = notes.find((x) => x.id === tour.ids[tour.i]);
    if (a === 'play') { seekTo(Math.max(0, here(n) - 1)); v.play(); return; }
    if (a === 'ab') { toggleAB(); return; }
    if (a === 'end') { tour = null; setCompare(null); setLoop(false); range = { a: null, b: null }; refreshDraft(); render(); return; }
    if (a === 'ok' && n) { try { await act(n, { action: 'status', status: 'approved' }); } catch { return; } }
    if (a === 'again' && n) { try { await act(n, { action: 'status', status: 'still_there' }); } catch { return; } }
    tour.i++;
    if (tour.i >= tour.ids.length) { tour = null; setCompare(null); setLoop(false); range = { a: null, b: null }; refreshDraft(); toast(W.allChecked); render(); return; }
    showTourNote();
  }
  $('tourBtn').onclick = startTour;

  // ---------------------------------------------------------------- the scrubber: ruler, shots, note marks, wave
  const zoom = { z: 1, a: 0 };
  let scrubT = null, lastHead = -1;
  const RULE = 18, SHOTS = 22;
  const filmNow = () => video && ver && films[`${video.id}/${ver.v}`] && (films[`${video.id}/${ver.v}`][curLang() === 'eng' ? 'en' : 'vi'] || films[`${video.id}/${ver.v}`].vi);
  const shotsNow = () => (filmNow()?.shots || []).map(([t, n]) => [t, n.replace(/^\d+ /, '')]);
  const dur = () => v.duration || ver?.duration || 0;
  const span = () => dur() / zoom.z || 1;
  const PAD = 8;      // so the playhead's handle has room at both ends
  const X = (t) => PAD + ((t - zoom.a) / span()) * (tl.clientWidth - 2 * PAD);
  const atX = (x) => Math.max(0, Math.min(dur(), zoom.a + ((x - PAD) / (tl.clientWidth - 2 * PAD)) * span()));
  const clampView = () => { zoom.a = Math.max(0, Math.min(dur() - span(), zoom.a)); $('tlFit').hidden = zoom.z <= 1.001; };
  function zoomTL(t, k) {
    const x = X(t) / tl.clientWidth;
    zoom.z = Math.max(1, Math.min(Math.max(1, dur() / 4), zoom.z * k)); zoom.a = t - x * span(); clampView(); drawTL();
  }
  const rows = () => { const h = tl.clientHeight, shots = shotsNow().length ? SHOTS : 0; return { h, shotTop: RULE, shotBot: RULE + shots, markY: RULE + shots + 8, waveTop: RULE + shots + 16 }; };
  const markColor = (n) => ({ open: '#2F6BFF', still_there: '#FF3B30', fixed: '#FFB020', approved: '#34C759' }[n.status]);
  function drawTL() {
    const dpr = window.devicePixelRatio || 1, Wd = tl.clientWidth, H = tl.clientHeight;
    if (!Wd || !H) return;
    if (tl.width !== Math.round(Wd * dpr) || tl.height !== Math.round(H * dpr)) { tl.width = Math.round(Wd * dpr); tl.height = Math.round(H * dpr); }
    const g = tl.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, Wd, H);
    const d = dur(); if (!d) return;
    const cs = getComputedStyle(document.documentElement), ink = cs.getPropertyValue('--text').trim(), fill = cs.getPropertyValue('--fill').trim(), muted = cs.getPropertyValue('--muted').trim(), acc = cs.getPropertyValue('--accent').trim();
    const head = scrubT ?? v.currentTime, r = rows();
    if (head !== lastHead) {       // follow the playhead when it moves out of a zoomed view
      if (scrubT == null && (head < zoom.a || head > zoom.a + span() * 0.96)) zoom.a = head - span() * 0.1;
      lastHead = head;
    }
    clampView();
    g.font = '13px ' + (cs.getPropertyValue('--font').trim() || 'sans-serif'); g.textBaseline = 'middle';
    const step = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => (s / span()) * Wd >= 64) || 600;
    g.fillStyle = muted;
    for (let t = Math.floor(zoom.a / step) * step; t <= zoom.a + span(); t += step) {
      const x = X(t); g.fillRect(x, RULE - 5, 1, 5);
      const label = `${Math.floor(t / 60)}:${pad(step < 1 ? (t % 60).toFixed(1) : Math.floor(t % 60))}`, wide = g.measureText(label).width, px = X(head);
      const at = px + 9 > x + 3 && px - 9 < x + 3 + wide ? px + 10 : x + 3;      // never under the handle
      if (at + wide < Wd) g.fillText(label, at, RULE / 2);
    }
    const shots = shotsNow();
    shots.forEach(([a, name], i) => {
      const b = i + 1 < shots.length ? shots[i + 1][0] : d, x0 = X(a), x1 = X(b);
      if (x1 < 0 || x0 > Wd) return;
      const now = head >= a && head < b;
      g.fillStyle = now ? acc : fill; g.globalAlpha = now ? 0.22 : i % 2 ? 0.7 : 1; g.fillRect(x0 + 1, r.shotTop + 1, Math.max(1, x1 - x0 - 2), SHOTS - 2); g.globalAlpha = 1;
      // a name only where at least four of its letters fit (hovering shows it whole)
      const room = x1 - Math.max(x0, 0) - 9, letters = [...name];
      if (room >= g.measureText(letters.slice(0, 4).join('')).width + (letters.length > 4 ? g.measureText('…').width : 0)) {
        let n = letters.length; while (n > 4 && g.measureText(letters.slice(0, n).join('') + (n < letters.length ? '…' : '')).width > room) n--;
        g.fillStyle = ink; g.fillText(letters.slice(0, n).join('') + (n < letters.length ? '…' : ''), Math.max(x0, 0) + 5, r.shotTop + SHOTS / 2 + 1);
      }
    });
    if (range.a != null) { g.fillStyle = acc; g.globalAlpha = 0.2; g.fillRect(X(range.a), r.shotBot, Math.max(2, X(range.b ?? range.a) - X(range.a)), H - r.shotBot); g.globalAlpha = 1; }
    const mid = r.waveTop + (H - r.waveTop) / 2, amp = Math.max(6, (H - r.waveTop) / 2 - 3), px = X(head);
    if (wave && wave.peaks.length) {
      for (let x = PAD; x < Wd - PAD; x += 2) {
        const i0 = Math.floor(atX(x) * wave.rate), i1 = Math.max(i0 + 1, Math.floor(atX(x + 2) * wave.rate));
        let p = 0; for (let i = i0; i < i1 && i < wave.peaks.length; i++) p = Math.max(p, wave.peaks[i] || 0);
        const h = Math.max(1, (p / 100) * amp); g.fillStyle = ink; g.globalAlpha = x <= px ? 0.62 : 0.24; g.fillRect(x, mid - h, 1.4, h * 2);
      }
      g.globalAlpha = 1;
    } else { g.fillStyle = fill; g.fillRect(0, mid - 1, Wd, 2); }
    for (const n of notes) {
      const x = X(here(n)), y = r.markY, big = n.id === selected, c = markColor(n) || acc;
      if (n.t2 != null) { g.fillStyle = c; g.globalAlpha = 0.45; g.fillRect(x, y - 2, Math.max(2, X(here(n) + n.t2 - n.t) - x), 4); g.globalAlpha = 1; }
      g.beginPath(); g.arc(x, y, big ? 7 : 5, 0, Math.PI * 2); g.lineWidth = 2;
      if (n.status === 'open' || n.status === 'still_there') { g.fillStyle = c; g.fill(); } else { g.strokeStyle = c; g.stroke(); if (n.status === 'approved') { g.fillStyle = c; g.fillText('✓', x - 4, y + 1); } }
    }
    g.fillStyle = acc; g.fillRect(px - 1, 0, 2, H);
    g.beginPath(); g.moveTo(px - 7, 0); g.lineTo(px + 7, 0); g.lineTo(px + 7, 7); g.lineTo(px, 14); g.lineTo(px - 7, 7); g.closePath(); g.fill();
  }
  {
    let down = null, pend = null, wasPlaying = false; const touches = new Map(); let pinch = 0;
    // the picture follows the hand: one seek at a time, always to the newest place
    const scrubTo = (t) => { scrubT = t; pend = t; if (!v.seeking) { pend = null; v.currentTime = t; } drawTL(); };
    v.addEventListener('seeked', () => { if (pend != null) { const t = pend; pend = null; v.currentTime = t; } });
    const local = (e) => { const r = tl.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, r }; };
    const markAt = (x, y) => { const m = rows().markY; if (Math.abs(y - m) > 10) return null; return notes.filter((n) => Math.abs(X(here(n)) - x) < 8).sort((a, b) => Math.abs(X(here(a)) - x) - Math.abs(X(here(b)) - x))[0] || null; };
    const shotAt = (t) => { let s = null; for (const x of shotsNow()) if (x[0] <= t + 0.001) s = x; return s; };
    function tip(e) {
      if (!video || !dur()) return;
      const { x, y, r } = local(e), t = atX(x), n = !down && markAt(x, y), el = $('tip');
      const img = $('tipImg'), s = ver.strip;
      img.hidden = !s;
      if (s) { const i = Math.min(s.n - 1, Math.floor((n ? here(n) : t) / s.step)); img.style.height = `${s.h}px`; img.style.backgroundImage = `url("${CFG.base}/strip/${video.id}/${ver.v}")`; img.style.backgroundPosition = `${-(i % s.cols) * 160}px ${-Math.floor(i / s.cols) * s.h}px`; }
      $('tipTxt').textContent = n ? `${n.id}. ${n.text.slice(0, 140)}` : `${fmt(t)}${shotAt(t) ? ` · ${shotAt(t)[1]}` : ''}`;
      el.hidden = false; el.style.left = `${Math.max(6, Math.min(window.innerWidth - el.offsetWidth - 6, e.clientX - el.offsetWidth / 2))}px`; el.style.top = `${Math.max(6, r.top - el.offsetHeight - 6)}px`;
    }
    const noTip = () => { $('tip').hidden = true; };
    tl.addEventListener('pointerdown', (e) => {
      if (!dur()) return;
      const { x, y } = local(e), r = rows(), t = atX(x);
      tl.setPointerCapture(e.pointerId); touches.set(e.pointerId, x);
      if (touches.size === 2) { down = null; scrubT = null; const [a, b] = [...touches.values()]; pinch = Math.abs(a - b) || 1; return; }
      const head = Math.abs(X(v.currentTime) - x) < 9 && y < 16;
      wasPlaying = !v.paused;
      down = { x, t, mark: !head && markAt(x, y), shot: !head && r.shotBot > r.shotTop && y >= r.shotTop && y < r.shotBot, sel: isSound() && y > r.waveTop, moved: false };
      v.pause();
      if (down.sel) { range = { a: null, b: null }; refreshDraft(); seekTo(t); } else if (!down.mark && !down.shot) scrubTo(t);
    });
    tl.addEventListener('pointermove', (e) => {
      const { x } = local(e);
      if (touches.has(e.pointerId)) touches.set(e.pointerId, x);
      if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.abs(a - b) || 1; zoomTL(atX((a + b) / 2), d / pinch); pinch = d; return; }
      if (down && Math.abs(x - down.x) > 4) down.moved = true;
      if (down && down.moved) {
        if (down.sel) { const t = atX(x); range = { a: +Math.min(down.t, t).toFixed(3), b: +Math.max(down.t, t).toFixed(3) }; refreshDraft(); drawTL(); }
        else scrubTo(atX(x));
      }
      tip(e);
    });
    const up = (e) => {
      touches.delete(e.pointerId);
      if (!down) return;
      const d = down; down = null;
      if (!d.moved && d.mark) goNote(d.mark);
      else if (!d.moved && d.shot) { const s = shotAt(d.t); if (s) seekTo(T.mid(s[0] + 0.001, fps()) + 1 / fps()); }
      else if (d.sel && range.a != null) seekTo(range.a);
      else if (scrubT != null) { if (v.seeking) pend = scrubT; else v.currentTime = scrubT; if (wasPlaying) v.play().catch(() => {}); }
      scrubT = null; wasPlaying = false; drawTL(); if (e.pointerType !== 'mouse') noTip();
    };
    tl.addEventListener('pointerup', up); tl.addEventListener('pointercancel', up);
    tl.addEventListener('pointerleave', noTip);
    tl.addEventListener('wheel', (e) => {
      if (!dur()) return;
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomTL(atX(local(e).x), Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.003))); }
      else if (zoom.z > 1) { e.preventDefault(); zoom.a += ((e.deltaX || e.deltaY) / tl.clientWidth) * span(); clampView(); drawTL(); }
    }, { passive: false });
    $('tlFit').textContent = W.fitAll; $('tlFit').onclick = () => { zoom.z = 1; zoom.a = 0; clampView(); drawTL(); };
  }
  // up and down: the next cut of a film; where there are no shots, the next note
  function jump(dir) {
    const shots = shotsNow(), t = v.currentTime;
    if (shots.length) {
      const list = shots.map((s) => T.mid(s[0] + 0.001, fps()) + 1 / fps());
      const to = dir > 0 ? list.find((x) => x > t + 0.05) : [...list].reverse().find((x) => x < t - 0.4);
      seekTo(to ?? (dir > 0 ? dur() : 0));
    } else { const L = sortedNotes(); const n = dir > 0 ? L.find((x) => here(x) > t + 0.05) : [...L].reverse().find((x) => here(x) < t - 0.05); if (n) goNote(n); }
  }
  // the notes column folds away
  function fold(on) { document.body.classList.toggle('folded', on); try { localStorage.setItem('retake-folded', on ? '1' : ''); } catch {} if (!ver) return window.SCRIPT.render(); if (isPic()) fit(); else { drawOv(); drawTL(); } }
  $('foldBtn').onclick = () => fold(!document.body.classList.contains('folded'));
  $('foldBtn').title = W.foldTitle; $('foldBtn').setAttribute('aria-label', W.foldTitle);
  try { if (localStorage.getItem('retake-folded')) document.body.classList.add('folded'); } catch {}
  new ResizeObserver(() => { if (!video) return; if (isPic()) { if (view.fitted) fit(); else place(); } else drawOv(); drawTL(); }).observe(stage);

  window.addEventListener('resize', () => drawTL());

  // ---------------------------------------------------------------- help and shortcuts
  $('helpSteps').innerHTML = W.steps.map((s) => `<li>${s}</li>`).join('');
  $('keys').innerHTML = W.keys.map(([k, d]) => `<tr><td>${k.split(' ').map((x) => (x.length <= 6 && x !== '/' && x !== '·' && x !== '+' ? `<kbd>${esc(x)}</kbd>` : esc(x))).join(' ')}</td><td>${esc(d)}</td></tr>`).join('');
  $('helpBtn').onclick = () => $('helpSheet').showModal(); $('helpClose').onclick = () => $('helpSheet').close();
  const sortedNotes = () => notes.filter(visible).sort((a, b) => a.t - b.t);
  document.addEventListener('keydown', (e) => {
    if (/TEXTAREA|INPUT|SELECT/.test(e.target.tagName)) return;
    const k = e.key, K = k.toLowerCase();
    if (document.querySelector('dialog[open]')) { if (k === '?') $('helpSheet').close(); return; }
    if (k === 'Escape') { clearDraft(); return; }
    if (k === '?') { $('helpSheet').showModal(); return; }
    if (!video || !ver) return;      // (a script page has its own keys)
    if (e.code === 'Space' && !isPic() && lens.z > 1.001) spaceDown = true;
    if (isPic() && !e.metaKey && !e.ctrlKey) {
      if (e.code === 'Space') { e.preventDefault(); spaceDown = true; return; }
      if (k === '+' || k === '=') return zoomMid(1.5);
      if (k === '-') return zoomMid(1 / 1.5);
      if (k === '0') return fit();
      if (K === 'h') return setTool('move');
      if (k.startsWith('Arrow')) { e.preventDefault(); return pan(k === 'ArrowLeft' ? 80 : k === 'ArrowRight' ? -80 : 0, k === 'ArrowUp' ? 80 : k === 'ArrowDown' ? -80 : 0); }
    }
    if ((e.metaKey || e.ctrlKey) && K === 'z') { e.preventDefault(); undoShape(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Space' || K === 'k') { e.preventDefault(); toggle(); return; }
    if (k === 'ArrowLeft') { e.preventDefault(); e.shiftKey ? seekBy(-1) : stepFrames(-1); return; }
    if (k === 'ArrowRight') { e.preventDefault(); e.shiftKey ? seekBy(1) : stepFrames(1); return; }
    if (k === 'ArrowUp') { e.preventDefault(); return jump(-1); }
    if (k === 'ArrowDown') { e.preventDefault(); return jump(1); }
    if (K === 's') return fold(!document.body.classList.contains('folded'));
    if (k === '[') return stepSpeed(-1);
    if (k === ']') return stepSpeed(1);
    if (k === '\\') return setLoop(!loopOn);
    if (K === 'i') return markA();
    if (K === 'o') return markB();
    if (k === ',' || k === '.') {
      const L = sortedNotes(), t = v.currentTime;
      const n = k === '.' ? L.find((x) => here(x) > t + 0.05) : [...L].reverse().find((x) => here(x) < t - 0.05);
      if (n) goNote(n); return;
    }
    if (K === 'n') { e.preventDefault(); v.pause(); txt.focus(); return; }
    const tools = { v: 'pin', p: 'pen', a: 'arrow', r: 'box', e: 'circle' };
    if (tools[K]) return setTool(tools[K]);
    if (K === 'b') return toggleAB();
    if (K === 'y' && tour) return tourAct('ok');
    if (K === 'm') { v.muted = !v.muted; toast(v.muted ? W.mutedOn : W.mutedOff); return; }
    if (K === 'f') { document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen?.(); return; }
  });

  // ---------------------------------------------------------------- play all, scene after scene
  const SILENT_AUDIO = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
  let playAll = false, playAllPending = null, playAllScene = '';
  const prefetched = new Map();
  function playAllActive() { return playAll; }
  function playAllCancel() { playAll = false; playAllPending = null; playAllScene = ''; }
  function unlockAll() {
    try { window.SCRIPT?.unlock?.(); } catch {}
    try { if (v && !v.getAttribute('src')) { v.src = SILENT_AUDIO; v.play().catch(() => {}); v.pause(); } } catch {}
  }
  const allScenes = () => {
    const got = window.SCENE.all?.() || [];
    if (got.length) return got;
    return (inbox?.film?.parts || []).flatMap((p) => p.scenes || []);
  };
  function sceneOfVideo(id) { return (allScenes()).find((s) => `scene-${String(s.id).toLowerCase()}` === id); }
  const sceneHash = (sc) => `#/scene-${String(sc.id).toLowerCase()}${(sc.films || []).length ? '/film' : ''}`;
  function playAllFrom(raw) {
    const scenes = allScenes();
    const want = String(raw || '').replace(/^scene-/i, '').toLowerCase();
    const sc = scenes.find((s) => String(s.id).toLowerCase() === want);
    if (!sc) return;
    playAll = true; playAllPending = sc.id; playAllScene = `scene-${String(sc.id).toLowerCase()}`;
    unlockAll();
    const hash = sceneHash(sc);
    if (location.hash === hash && (video || document.getElementById('scriptView').hidden === false)) playAllReady(sc.id);
    else location.hash = hash;
  }
  function playAllReady(sceneId) {
    if (!playAll || !playAllPending) return;
    if (String(playAllPending).toLowerCase() !== String(sceneId || '').toLowerCase()) return;
    playAllPending = null; playAllScene = `scene-${String(sceneId).toLowerCase()}`;
    if (window.SCRIPT?.isOpen?.()) window.SCRIPT.startPlay?.();
    else { try { v.play().catch(() => {}); } catch {} }
  }
  function playAllEnded(sceneId) {
    if (!playAll || playAllPending) return;
    const scenes = allScenes();
    const cur = sceneId || window.SCENE.sceneOf()?.id;
    const i = scenes.findIndex((s) => String(s.id).toLowerCase() === String(cur || '').toLowerCase());
    if (i < 0 || i + 1 >= scenes.length) { playAllCancel(); return; }
    const next = scenes[i + 1];
    playAllPending = next.id; playAllScene = `scene-${String(next.id).toLowerCase()}`;
    location.hash = sceneHash(next);
  }
  function prefetchNext() {
    if (!playAll) return;
    const scenes = allScenes();
    const cur = window.SCENE.sceneOf()?.id;
    const i = scenes.findIndex((s) => String(s.id).toLowerCase() === String(cur || '').toLowerCase());
    const next = scenes[i + 1]; if (!next) return;
    const nid = `scene-${String(next.id).toLowerCase()}`;
    const en = lang === 'eng';
    const key = `${nid}/${en ? 'en' : 'vi'}`;
    if (prefetched.has(key)) return;
    const entry = {
      script: api(`/api/script/${nid}/1${en ? '?script_lang=en' : ''}`).catch(() => null),
      notes: api(`/api/notes/${nid}?script_lang=${en ? 'en' : 'vi'}`).catch(() => null),
      peaks: api(`/api/peaks/${nid}${en ? '?script_lang=en' : ''}`).catch(() => null),
      images: [],
    };
    prefetched.set(key, entry);
    entry.script.then((s) => {
      if (!s || !s.script) return;
      const want = [];
      for (const sh of s.script.shots || []) {
        for (const f of sh.images || []) { want.push(f); if (want.length >= 4) break; }
        if (want.length >= 4) break;
      }
      const pm = s.script.previews || {};
      for (const f of want) {
        const h = pm[f];
        const url = h ? `${CFG.base}/preview/${h}/${nid}/1/${encodeURIComponent(f)}` : `${CFG.base}/shot/${nid}/1/${encodeURIComponent(f)}`;
        window.SCRIPT?.prefetchPic?.(url, 2) || entry.images.push(url);
      }
      const say = (s.script.lines || []).filter((x) => x.kind === 'say' && x.translation !== 'missing').slice(0, 2);
      for (const x of say) {
        const w = (s.wording || {})[String(x.id)] || {}, own = w.own || '';
        let which = 'new', text = '', take = 0;
        if (own) { which = 'text'; text = own; take = w.take ?? 0; }
        else if (x.earlier?.length && ((s.verdicts || {})[String(x.id)] || {}).verdict === 'old') {
          which = 'old'; text = (x.parts || []).filter(([k]) => k !== '-').map(([, t]) => t).join(' ') || x.text || ''; take = 0;
        } else if (w.say_as) { text = w.say_as; take = w.take ?? x.take ?? 0; }
        else if (x.say_as) { text = x.say_as; take = w.take ?? x.take ?? 0; }
        else { text = x.text || ''; take = w.take ?? x.take ?? 0; }
        if (!text) continue;
        const req = { line: x.id, which, ...(which === 'text' ? { text } : {}), take };
        window.SCRIPT?.prefetchVoice?.(nid, 1, req, en ? 'en' : undefined);
      }
    });
  }
  function takePrefetch(sceneVid, language) {
    const key = `${sceneVid}/${language === 'eng' ? 'en' : 'vi'}`;
    const got = prefetched.get(key); if (!got) return null;
    prefetched.delete(key); return got;
  }

  // ---------------------------------------------------------------- start
  showWho();
  $('h1').textContent = CFG.title;
  // a scene's cached voice shapes and words can start with the page, before the map and project arrive
  const earlyScene = (location.hash.match(/^#\/(scene-[a-z0-9-]+)/) || [])[1] || null;
  const earlyEn = lang === 'eng';
  const hashBoard = () => { const q = (location.hash.split('?')[1] || ''); const v = new URLSearchParams(q).get('board'); return v && /^\d+$/.test(v) ? v : ''; };
  const earlyQ = (en, board) => { const q = new URLSearchParams(); if (en) q.set('script_lang', 'en'); if (board) q.set('board', board); return q.size ? '?' + q : ''; };
  const eb = earlyScene ? hashBoard() : '';
  const earlyPeaks = earlyScene ? api(`/api/peaks/${earlyScene}${earlyQ(earlyEn, eb)}`).catch(() => null) : null;
  const earlyScript = earlyScene ? api(`/api/script/${earlyScene}/1${earlyQ(earlyEn, eb)}`).catch(() => null) : null;
  const earlyNotes = earlyScene ? api(`/api/notes/${earlyScene}?script_lang=${earlyEn ? 'en' : 'vi'}${eb ? `&board=${eb}` : ''}`).catch(() => null) : null;
  let earlyUsed = false;
  window.RT = { api, post: (path, body) => post(path, body), askName, author: () => author, browser: browserId, base: CFG.base,
    earlyPeaks: (scene, language) => earlyScene === scene && (language === 'eng') === earlyEn ? earlyPeaks : null,
    earlyData: (scene, language) => {
      if (earlyUsed || earlyScene !== scene || (language === 'eng') !== earlyEn) return null;
      earlyUsed = true; return { script: earlyScript, notes: earlyNotes };
    },
    takePrefetch, lockScene,
    playAllFrom, playAllReady, playAllEnded, playAllActive, prefetchNext, playAllCancel,
    languageTabs, rememberLang, preferredLang: () => lang,
    noteCard, toast, ways, discarder, notesOf: (id) => project?.videos?.find((x) => x.id === id)?.notes?.total || 0, rowOf: (id) => rowOf(id), has: (id) => !!project?.videos?.some((x) => x.id === id), loadList: () => loadInbox(), titleOf: (id) => rowOf(id)?.title || project?.videos?.find((x) => x.id === id)?.title || id, filter: () => filter, tabs, needs, asked, isDone, isOpen, onItLine, sawFixes, freshFixes, redraw: () => render(), big, words: () => W, fold: () => fold(!document.body.classList.contains('folded')) };
  setInterval(() => { if (!document.hidden && video && !$('scriptView').hidden) window.SCRIPT.refresh().catch(() => {}); }, 4000);
  // a scene in the address can open from its early script, notes and shapes before project and map arrive
  function openEarly() {
    const m = (location.hash || '').match(/^#\/(scene-[a-z0-9-]+)(?:\/(film|board))?\b/);
    if (!m || m[2] === 'film' || project) return false;
    openVideo({ id: m[1], title: m[1].replace(/^scene-/, '').toUpperCase(), latest: 1, versions: [{ v: 1, script: true, ready: true }] }, null);
    return true;
  }
  openEarly();
  const earlyReady = earlyScene ? Promise.allSettled([earlyPeaks, earlyScript, earlyNotes]) : Promise.resolve();
  const start = () => earlyReady.then(() => {
    const mapP = window.SCENE.load();
    return loadProject().then(() => {
      seenApp(project); route(); loadQueue();
      mapP.then(() => { if (project && /^#\/scene-/.test(location.hash)) route(); });
    });
  }).catch(() => { toast(W.loadFailed, { warn: true, ms: 6000 }); setTimeout(start, 5000); });
  start();
})();

"""One list of everything that waits for the reviewer: films, pictures and sounds.

The files live in a folder somebody else writes (RETAKE_INBOX) and may be overwritten there. The words come from the
list under a "## Waiting for review" heading (RETAKE_LOG_HEADING changes the words) in a markdown file (RETAKE_LOG), one
item a line:

    1. **Title** (`file name without ending`) (main): what to look at. [A | B | C]

(main) pins that item above everything else; RETAKE_MAIN=<name> does the same.

Whenever an item is listed or opened, a file whose content changed is copied into the project as its next version,
so a note always stays on the very file it was made on.

    <project>/inbox.json    which files were listed, what has been seen
    <project>/answers.json  the choices tapped
"""
from __future__ import annotations

import hashlib
import os
import re
import shutil
import threading
import time
from datetime import datetime

from . import film, media, script, store

SETTLE = 5.0      # seconds a file must have lain still
_lock = threading.RLock()


def source() -> str:
    return os.environ.get('RETAKE_INBOX', '')


def aliases() -> dict:
    """RETAKE_ALIAS="final-render=trailer": the file goes on as the next version of a video that has another name."""
    return dict(x.split('=', 1) for x in os.environ.get('RETAKE_ALIAS', '').split(',') if '=' in x)


_name_cache: dict = {}


def _names(d: str) -> list:
    try:
        sig = os.stat(d).st_mtime_ns
    except OSError:
        return []
    got = _name_cache.get(d)
    if got is not None and got[0] == sig:
        return got[1]
    names = sorted(os.listdir(d))
    _name_cache[d] = (sig, names)
    return names


def files() -> dict:
    """{stem: file name} of the media at the top of the folder. A film wins over a picture or sound of the same name."""
    out: dict = {}
    d = source()
    if not d or not os.path.isdir(d):
        return out
    rank = {'film': 0, 'picture': 1, 'sound': 2}
    names = _names(d)
    boards = {f for n in names if n.endswith(script.SUFFIX) for f in script.images(store.cached_json(os.path.join(d, n), {}) or {})}
    board_names = [n for n in names if n.endswith('.board.json')]
    vdir = os.path.join(d, 'versions')
    if os.path.isdir(vdir):
        board_names += [os.path.join('versions', x) for x in os.listdir(vdir) if x.endswith('.board.json')]
    for n in board_names:      # nor are the pictures of a board (or its clean copies / older version) in the list
        shots = (store.cached_json(os.path.join(d, n), {}) or {}).get('shots') or []
        for s in shots:
            for key in ('pictures', 'clean', 'images'):
                boards |= {os.path.basename(f) for f in s.get(key) or []}
    for f in sorted(names, key=lambda f: rank.get(store.kind(f), 9)):
        stem = os.path.splitext(f)[0]
        if re.fullmatch(r'sheet-.*\.jpg', f, re.I):
            continue      # shot sheets have their own page
        if store.kind(f) and f not in boards and not f.startswith('.') and os.path.isfile(os.path.join(d, f)):
            out.setdefault(stem, f)
            if out[stem] != f:
                out[f'{stem} ({store.kind(f)})'] = f
    for f in names:      # a script with no recording is read aloud
        if f.endswith(script.SUFFIX) and not f.startswith('.') and os.path.isfile(os.path.join(d, f)):
            out.setdefault(f[:-len(script.SUFFIX)], f)
    return out


def vid_of(stem: str) -> str:
    to = aliases()
    if stem in to:
        return to[stem]
    slug = store.slugify(stem)
    return f'{slug}-other' if slug in to.values() else slug      # trailer.mp3 is not the film called trailer


def parse(text: str, stems) -> list:
    """The items of the list, in the order written."""
    m = re.search(r'^## ' + re.escape(os.environ.get('RETAKE_LOG_HEADING', 'Waiting for review')) + r'[^\n]*\n(.*?)(?=^## |\Z)', text, re.M | re.S)
    out = []
    for line in re.findall(r'^\d+\. (.*)$', m[1], re.M) if m else []:
        done = line.startswith('~~') or bool(re.search(r'(✓|\(done\)|\bDONE\b)', line))
        line = re.sub(r'\[([^\]]*)\]\([^)]*\)', r'\1', line.strip('~ '))
        choices = []
        c = re.search(r'\s*\[([^\[\]]*\|[^\[\]]*)\]\s*$', line)
        if c:
            choices = [x.strip()[:60] for x in c[1].split('|') if x.strip()][:8]
            line = line[:c.start()]
        main = bool(re.search(r'\(main\)', line))
        line = re.sub(r'\s*\(main\)', '', line)
        h = re.match(r'\*\*(.+?)[,:.]?\*\*\s*(.*)', line)
        if not h:
            continue
        title, rest = h[1], h[2]
        stem = next((os.path.splitext(x)[0] for x in re.findall(r'`([^`]+)`', line) if os.path.splitext(x)[0] in stems), None)
        rest = re.sub(r'^[\s:.,]+', '', re.sub(r'\(`[^`]+`\)', '', rest)).replace('*', '').replace('`', '')
        out.append({'id': vid_of(stem) if stem else 'q-' + store.slugify(title)[:60], 'stem': stem, 'title': title,
                    'text': rest[:1].upper() + rest[1:], 'choices': choices, 'done': done, 'main': main})
    return out


def read_log() -> str:
    try:
        with open(os.environ.get('RETAKE_LOG', ''), encoding='utf-8') as fh:
            return fh.read()
    except OSError:
        return ''


def digest(path: str) -> str:
    h = hashlib.sha1()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def state_path(project: dict) -> str:
    return os.path.join(project['folder'], 'inbox.json')


def state(project: dict) -> dict:
    s = store.cached_json(state_path(project), {})
    s.setdefault('files', {})
    s.setdefault('seen', {})
    return s


def videos(project: dict) -> dict:
    return {v['id']: v for v in store.scan(project, with_probe=False)}


def drawing(data: dict, folder: str) -> list:
    """What makes a storyboard another drawing: its shots, their pictures and which lines there are."""
    shots = [s for b in data.get('boards') or [] for s in b.get('shots') or []] + list(data.get('shots') or [])
    lines = [x for t in data.get('tracks') or [] for x in t.get('lines') or []] + list(data.get('lines') or [])
    seen = [(str(s.get('id')), str(s.get('title')), [digest(os.path.join(folder, f)) if os.path.isfile(os.path.join(folder, f)) else f
                                                    for f in s.get('images') or []]) for s in shots]
    return [seen, sorted(str(x.get('id')) for x in lines)]


def sync(project: dict, stem: str, name: str, have: dict | None = None) -> None:
    """Copy the file into the project if it isn't one of its versions yet. Cheap when nothing changed."""
    src = os.path.join(source(), name)
    with _lock:
        try:
            st = os.stat(src)
        except OSError:
            return
        vid, s = vid_of(stem), state(project)
        if time.time() - st.st_mtime < SETTLE:
            return      # still being written
        read = os.path.join(source(), stem + script.SUFFIX)
        js = [os.path.join(source(), stem + '.json'), os.path.join(source(), 'en', stem + '.json')] + ([read] if os.path.isfile(read) else [])
        sig = [name, st.st_size, st.st_mtime] + [os.path.getmtime(j) if os.path.isfile(j) else 0 for j in js]
        live = name.endswith(script.SUFFIX)
        shown = [os.path.join(source(), f) for f in script.images(store.jload(read, {}) or {})]
        sig += [os.path.getmtime(f) for f in shown if os.path.isfile(f)]
        if live and not {'lines', 'tracks'} & set(store.jload(src, {}) or {}):
            return
        kind = 'sound' if live else store.kind(name)
        rec = s['files'].get(stem)
        v = (have or videos(project)).get(vid)
        if rec and rec.get('sig') == sig and v:
            return
        if v and store.kind(v['versions'][-1]['file']) != kind:
            return      # a picture never becomes a version of a film
        data = (store.jload(src, {}) or {}) if live else {}
        board = bool(data.get('shots') or data.get('boards'))
        if board and any(not os.path.isfile(f) or time.time() - os.path.getmtime(f) < SETTLE for f in shown):
            return      # its pictures are still arriving
        same = None
        if v:
            d = hashlib.sha1(script.silence()).hexdigest() if live else digest(src)
            same = next((x for x in v['versions'] if digest(os.path.join(project['folder'], x['file'])) == d), None)
        if board and v:      # the silent stand-in never changes: compare the drawing itself
            last = v['versions'][-1]
            old = store.jload(script.path(project, last), {}) or {}
            same = last if old and drawing(old, script.shot_dir(project, vid, last['v'])) == drawing(data, source()) else None
        side = {lang: j for lang, j in (('vi', os.path.join(source(), stem + '.json')), ('en', os.path.join(source(), 'en', stem + '.json')))
                if store.kind(name) == 'film' and 'shots' in (store.jload(j, {}) or {})}
        if kind == 'sound' and {'lines', 'tracks'} & set(store.jload(read, {}) or {}):
            side['script'] = read
        suffix = {**film.LANGS, 'script': script.SUFFIX}
        if not same:
            n = v['latest'] + 1 if v else 1
            base = os.path.splitext(os.path.basename(v['versions'][-1]['file']))[0].rsplit('_v', 1)[0] if v else vid
            dest = os.path.join(project['folder'], f'{base}_v{n}{".wav" if live else os.path.splitext(name)[1].lower()}')
            for lang, j in side.items():
                shutil.copy2(j, os.path.splitext(dest)[0] + suffix[lang])
            tmp = os.path.join(project['folder'], '.' + os.path.basename(dest))
            if live:
                with open(tmp, 'wb') as fh:
                    fh.write(script.silence())
            else:
                shutil.copy2(src, tmp)
            os.replace(tmp, dest)
        else:
            for lang, j in side.items():     # the same picture, perhaps with its json now
                out = os.path.join(project['folder'], os.path.splitext(same['file'])[0] + suffix[lang])
                if same['v'] == v['latest']:
                    shutil.copy2(j, out)
        for f in shown:
            if os.path.isfile(f):
                out = script.shot_dir(project, vid, same['v'] if same else n)
                os.makedirs(out, exist_ok=True)
                shutil.copy2(f, os.path.join(out, os.path.basename(f)))
        s = state(project)
        s['files'][stem] = {'sig': sig}
        store.jsave(state_path(project), s)


def answers_path(project: dict) -> str:
    return os.path.join(project['folder'], 'answers.json')


def answers(project: dict) -> dict:
    return store.cached_json(answers_path(project), {}).get('answers', {})


def _save_answers(project: dict, a: dict):
    store.jsave(answers_path(project), {'_readme': 'Choices tapped on the page. choice, at, by; taken = when it was acted on.',
                                        'answers': a})


SCENE_LOCK = ['locked', 'not yet']


def item(project: dict, iid: str) -> dict | None:
    if iid.startswith('scene-'):
        from . import filmmap
        if filmmap.is_scene(project, iid):
            sc = filmmap.build(project, iid)
            return {'id': iid, 'title': sc['doc'].get('title') or iid, 'text': '', 'kind': 'scene', 'choices': SCENE_LOCK,
                    'version': 1, 'time': 0, 'answer': None, 'total': 0, 'open': 0, 'fixed': 0, 'seen': True, 'thumb': False}
    got = listing(project)
    return next((x for x in got['items'] + got['replaced'] + got['discarded'] + ([got['main']] if got['main'] else []) if x['id'] == iid), None)


def outdated(a: dict | None, version: int | None, changed: float) -> bool:
    """An answer is about the version that was looked at. With a newer one there, the question is open again."""
    if not a:
        return False
    if a.get('version') and version:
        return version > a['version']
    try:
        return changed > datetime.strptime(a['at'], '%Y-%m-%dT%H:%M:%S%z').timestamp()
    except (KeyError, ValueError):
        return False


def answer(project: dict, iid: str, choice: str, by: str) -> dict:
    it = item(project, iid)
    if not it or choice not in it['choices']:
        raise store.RetakeError('That choice is no longer there. Reload the page.')
    with store.locked(answers_path(project)):
        a = answers(project)
        old = a.get(iid)
        if old and old.get('taken') and not outdated(old, it['version'], it['time']):
            raise store.RetakeError('This answer has already been taken.')
        history = (old or {}).get('history', []) + ([{'choice': old['choice'], 'at': old['at']}] if old else [])
        a[iid] = {'title': it['title'], 'choice': choice, 'at': store.now_iso(), 'by': by[:60], 'taken': None, 'version': it['version'], 'history': history}
        _save_answers(project, a)
    return a[iid]


def take(project: dict, iid: str) -> dict:
    with store.locked(answers_path(project)):
        a = answers(project)
        if iid not in a:
            raise store.RetakeError(f'No answer for "{iid}".')
        a[iid]['taken'] = store.now_iso()
        _save_answers(project, a)
    return a[iid]


def choose(project: dict, vid: str, nid: int, ri: int, choice: str, by: str) -> dict:
    """A tap on one of a reply's choices: kept with the list's answers, as <item>#<note>.<reply>."""
    note = store._find(store.read_notes(project, vid), nid)
    replies = note.get('replies') or []
    if not (0 <= ri < len(replies)) or choice not in (replies[ri].get('choices') or []):
        raise store.RetakeError('That choice is no longer there. Reload the page.')
    key = f'{vid}#{nid}.{ri}'
    with store.locked(answers_path(project)):
        a = answers(project)
        old = a.get(key)
        if old and old.get('taken'):
            raise store.RetakeError('This answer has already been taken.')
        history = (old or {}).get('history', []) + ([{'choice': old['choice'], 'at': old['at']}] if old else [])
        a[key] = {'title': (replies[ri].get('text') or (note.get('text') if note.get('kind') == 'agent' else '') or note.get('line') or note.get('text') or '')[:80], 'choice': choice,
                  'at': store.now_iso(), 'by': by[:60], 'taken': None, 'history': history}
        _save_answers(project, a)
    return a[key]


GONE, BACK = 'discarded', 'brought back'
UNDO_IT = "undo it, don't make another version"


def discard_key(iid: str, note: int | None = None) -> str:
    return f'{iid}#discard' if note is None else f'{iid}#{note}#discard'


def discard(project: dict, iid: str, *, note: int | None = None, why: str = '', by: str = '', undo: bool = False, question: bool = False) -> None:
    """"We don't do this, stop." On an item, or on one note. Its open notes close as discarded, not fixed."""
    why = ' '.join(str(why or '').split())[:600]
    it = item(project, iid)
    has = iid in videos(project)
    if not it and not has:
        raise store.RetakeError('That is no longer there. Reload the page.')
    question = question or bool(undo and note is None and (answers(project).get(discard_key(iid)) or {}).get('question'))
    if has and not question:      # a question alone: what was asked is dropped, the item's notes stay as they are
        store.discard_notes(project, iid, note=note, why=why, by=by, undo=undo)
    elif note is not None:
        raise store.RetakeError('No such note.')
    with store.locked(answers_path(project)):
        a = answers(project)
        key = discard_key(iid, note)
        old = a.get(key)
        if undo and not old:
            return
        history = (old or {}).get('history', []) + ([{'choice': old['choice'], 'at': old['at']}] if old else [])
        a[key] = {'title': (it['title'] if it else videos(project)[iid]['title']) + (f' · note #{note}' if note is not None else ''),
                  'choice': BACK if undo else GONE, **({'question': True} if question else {}), 'why': why, 'at': store.now_iso(), 'by': by[:60], 'taken': None, 'history': history}
        _save_answers(project, a)


def discards(project: dict) -> list:
    """One line each for agents: what was discarded and has not been taken yet, or was taken and still holds."""
    return [f'{k.removesuffix("#discard")}: DISCARDED, {UNDO_IT}' + (f' · why: {x["why"]}' if x.get('why') else '') + f'  ({x.get("by") or ""}, {x["at"]})'
            for k, x in answers(project).items() if k.endswith('#discard') and x['choice'] == GONE]


def open_item(project: dict, iid: str) -> None:
    """Bring the file in (also an older one that is no longer listed) and remember it was seen."""
    found = files()
    stem = next((s for s in found if vid_of(s) == iid), None)
    if stem:
        sync(project, stem, found[stem])
    v = videos(project).get(iid)
    if v:
        with _lock:
            s = state(project)
            s['seen'][iid] = v['latest']
            store.jsave(state_path(project), s)


def mark_scene_seen(project: dict, sid: str) -> None:
    key = str(sid).removeprefix('scene-').lower()
    with _lock:
        s = state(project)
        seen = s.setdefault('seen_scenes', {})
        now = time.time()
        if now - float(seen.get(key) or 0) < 1.5:      # four tabs opening the same scene: one write
            return
        seen[key] = now
        store.jsave(state_path(project), s)


def boards(project: dict, items: list, older: list) -> list:
    """A storyboard that "replaces" older items stands for them: one row, their questions on it, their answers
    still kept under their own ids. Returns the rows taken off the list."""
    have, gone = videos(project), []
    for row in items + older:
        v = have.get(row['id'])
        d = v and script.load(project, v['versions'][-1])
        if not d or not d.get('shots'):
            continue
        first = next((f for s in d['shots'] for f in s.get('images') or []), None)
        if first:
            row['picture'] = f'shot/{row["id"]}/{v["versions"][-1]["v"]}/{first}'
        over = d.get('replaces') or {}
        for what in ('tracks', 'boards', 'board'):
            old = next((r for r in items + older if r['id'] == over.get(what)), None)
            if old:
                if old in items and row not in items:      # what was waiting still waits, on the board
                    older[:] = [r for r in older if r is not row]
                    items.append(row)
                items[:] = [r for r in items if r is not old]
                older[:] = [r for r in older if r is not old]
                gone.append(old)
                row.setdefault('questions', []).append({'what': what, 'id': old['id']})
    return gone


def waiting(project: dict, rows: list) -> list:
    """Notes where choices were offered and neither a tap nor a word has answered, whatever item they are on."""
    taps, out = answers(project), []
    known = {r['id']: r for r in rows}
    for iid, v in videos(project).items():
        for n in store.read_notes(project, iid)['notes']:
            replies = n.get('replies') or []
            i = next((i for i in range(len(replies) - 1, -1, -1) if replies[i].get('choices')), None)
            if i is None or n.get('status') in ('fixed', 'approved', GONE) or f'{iid}#{n["id"]}.{i}' in taps or (taps.get(discard_key(iid)) or {}).get('choice') == GONE:
                continue
            if any(r.get('kind') != 'status' and (r.get('text') or r.get('attach')) for r in replies[i + 1:]):
                continue      # answered in words, or the talk has moved on
            r = known.get(iid, {})
            out.append({'id': iid, 'note': n['id'], 'reply': i, 'choices': replies[i]['choices'], 'title': r.get('title') or v['title'],
                        'question': replies[i].get('text') or (n.get('text') if n.get('kind') == 'agent' else '') or ' | '.join(replies[i]['choices']), 'at': replies[i].get('at', ''),
                        'kind': r.get('kind'), 'version': r.get('version'), 'thumb': r.get('thumb', False), 't': n.get('t'),
                        'line': n.get('line_id'), 'shot': n.get('shot'), 'pic': n.get('pic'), 'of': n.get('of'),
                        'attach': replies[i].get('attach') or []})
    return sorted(out, key=lambda a: a['at'], reverse=True)


def listing(project: dict) -> dict:
    """{items: what waits, newest first; older: everything else}"""
    found = files()
    listed = parse(read_log(), found)
    with _lock:
        have = videos(project)
        for x in listed:
            if x['stem'] and not x['done']:
                sync(project, x['stem'], found[x['stem']], have)
    have, s, ans = videos(project), state(project), answers(project)
    items, older, used = [], [], set()

    def row(iid, title, text, stem, choices):
        v = have.get(iid)
        notes = store.summary(project, iid) if v else None
        kind = store.kind(v['versions'][-1]['file']) if v else ((store.kind(found[stem]) or 'sound') if stem in found else 'question')
        t = os.path.getmtime(os.path.join(source(), found[stem])) if stem in found else (v['updated'] if v else 0)
        thumb = False
        if v:     # asks for it to be made; the list draws it once it is there
            last = v['versions'][-1]
            thumb = media.thumb(project, iid, last | store.probe(os.path.join(project['folder'], last['file']))) is not None
        mine, version = ans.get(iid) or {}, v['latest'] if v else (1 if stem else None)
        return {'thumb': thumb, 'id': iid, 'title': title, 'text': text, 'kind': kind, 'time': t, 'choices': choices,
                'answer': mine if mine.get('choice') in choices and not (kind != 'question' and outdated(mine, version, t)) else None,
                'total': notes['total'] if notes else 0, 'open': notes['pending'] if notes else 0, 'fixed': notes['fixed'] if notes else 0,
                'version': version,
                'seen': bool(v) and s['seen'].get(iid) == v['latest']}
    for x in listed:
        if x['id'] in used:
            continue
        used.add(x['id'])
        (older if x['done'] else items).append(row(x['id'], x['title'], x['text'], x['stem'], x['choices']))
    for stem, name in found.items():
        iid = vid_of(stem)
        if iid not in used:
            used.add(iid)
            older.append(row(iid, project.get('titles', {}).get(iid) or stem.replace('-', ' ').replace('_', ' '), '', stem, []))
    for iid, v in have.items():
        if iid not in used:
            older.append(row(iid, project.get('titles', {}).get(iid) or v['title'], '', None, []))
    with _lock:      # a board must be in the project to be read
        for stem, name in found.items():
            if name.endswith(script.SUFFIX) and {'shots', 'boards'} & set(store.jload(os.path.join(source(), name), {}) or {}):
                sync(project, stem, name, have)
    have = videos(project)
    for r in items + older:
        if r['id'] in have and r['version'] is None:
            r['version'] = have[r['id']]['latest']
    replaced = boards(project, items, older)
    gone = []
    for r in items + older + replaced:
        x = ans.get(discard_key(r['id']))
        if x and x['choice'] == GONE:
            r['discarded'] = {'why': x.get('why') or '', 'at': x['at']}
    for group in (items, older):
        gone += [r for r in group if r.get('discarded')]
        group[:] = [r for r in group if not r.get('discarded')]
        group.sort(key=lambda r: (r['kind'] == 'question', -r['time']))
    # the one thing that is always on top
    named = os.environ.get('RETAKE_MAIN', '')
    pinned = next((x['id'] for x in listed if x['main']), None) or (named if named in aliases().values() else vid_of(named) if named in found else named) or None
    main = next((r for r in items + older if r['id'] == pinned), None)
    gone.sort(key=lambda r: r['discarded']['at'], reverse=True)
    return {'items': [r for r in items if r is not main], 'older': [r for r in older if r is not main], 'main': main,
            'asks': waiting(project, items + older + replaced), 'replaced': replaced, 'discarded': gone}

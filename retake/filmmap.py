"""The film as scenes: the one reader of film-map.json (in the inbox folder, else the project's), so the form behind
it can change.

A scene is its words, from one script, with whatever exists beside them: storyboard shots, a film. Its page is put
together here in the storyboard page's own form; what is missing is worked out, never typed. Every note, wording and
tap made on it goes to the item it belongs to. Without a map there are no scenes and nothing else changes.
"""
from __future__ import annotations

import os
import re

from . import inbox, media, script, store

PREFIX = 'scene-'
STEP = 10000      # a note's number on a scene's page: <which item> * STEP + its number there


def vid(sid: str) -> str:
    return PREFIX + sid.lower()


_json_docs: dict = {}
_auto_boards: dict = {}
_versions_idx: dict = {}


def _cjson(path: str, default=None):
    """A board/map json parsed once per file content (read as read-only here)."""
    try:
        st = os.stat(path)
    except OSError:
        return default
    key = (st.st_mtime_ns, st.st_size)
    got = _json_docs.get(path)
    if got is not None and got[0] == key:
        return got[1]
    val = store.jload(path, default)
    if len(_json_docs) > 400:
        _json_docs.clear()
    _json_docs[path] = (key, val)
    return val


def _auto_board_index(folder: str) -> dict:
    """scene -> board item names, from every *.board.json in the inbox folder; parsed only when changed."""
    try:
        entries = sorted(n for n in os.listdir(folder) if n.endswith('.board.json'))
    except OSError:
        return {}
    stats = []
    for n in entries:
        try:
            st = os.stat(os.path.join(folder, n))
            stats.append((n, st.st_mtime_ns, st.st_size))
        except OSError:
            pass
    sig = (folder, tuple(stats))
    got = _auto_boards.get(folder)
    if got is not None and got[0] == sig:
        return got[1]
    idx = {}
    for n, _, _ in stats:
        d = _cjson(os.path.join(folder, n), None)
        if isinstance(d, dict) and d.get('scene'):
            idx.setdefault(str(d['scene']), []).append(n[:-len('.board.json')])
    _auto_boards[folder] = (sig, idx)
    return idx


def _versions_cached(folder: str, cache: dict | None) -> dict:
    if cache is not None and '__versions__' in cache:
        return cache['__versions__']
    idx = _versions_index(folder)
    if cache is not None:
        cache['__versions__'] = idx
    return idx


def _versions_index(folder: str) -> dict:
    """(base, version) -> board doc path under versions/, parsed/listdir only when the folder changed."""
    d = os.path.join(folder, 'versions')
    try:
        entries = sorted(n for n in os.listdir(d) if n.endswith('.board.json'))
    except OSError:
        return {}
    stats = []
    for n in entries:
        try:
            st = os.stat(os.path.join(d, n))
            stats.append((n, st.st_mtime_ns, st.st_size))
        except OSError:
            pass
    sig = (d, tuple(stats))
    got = _versions_idx.get(folder)
    if got is not None and got[0] == sig:
        return got[1]
    idx = {}
    for n, _, _ in stats:
        mm = re.fullmatch(r'(.+)\.v(\d+)\.board\.json', n)
        if mm:
            idx[(mm.group(1), int(mm.group(2)))] = os.path.join(d, n)
    _versions_idx[folder] = (sig, idx)
    return idx


def _folder(project: dict) -> str:
    return inbox.source() or project['folder']      # where the map and the not yet opened files lie


def read(project: dict) -> dict:
    got = _cjson(os.path.join(_folder(project), 'film-map.json'), {})
    return got if isinstance(got, dict) and isinstance(got.get('parts'), list) else {}


def why(project: dict) -> dict:
    """why.json beside the map: {line id: why it changed}, or a list of {line, why}. These are the changes to hear."""
    got = _cjson(os.path.join(_folder(project), 'why.json'), {})
    return {str(x.get('line')): x.get('why') or '' for x in got} if isinstance(got, list) else {str(k): str(v) for k, v in got.items()}


def _doc_view(project: dict, doc: dict | None, item: str = '', version: int | None = None) -> dict | None:
    """The pane's fixed shape: board view w/h, else the first picture's real size."""
    if not isinstance(doc, dict):
        return None
    v = doc.get('view')
    if isinstance(v, dict) and v.get('w') and v.get('h'):
        return {'w': int(v['w']), 'h': int(v['h'])}
    if isinstance(v, (list, tuple)) and len(v) >= 2 and v[0] and v[1]:
        return {'w': int(v[0]), 'h': int(v[1])}
    pic = next((os.path.basename(str(f)) for s in doc.get('shots') or [] for f in (s.get('pictures') or s.get('images') or []) if f), None)
    if not pic:
        return None
    paths = [os.path.join(_folder(project), pic)]
    if item:
        paths.append(os.path.join(project['folder'], 'review', item, 'shots', f'v{version or 0}', pic))
    for p in paths:
        if p and os.path.isfile(p):
            sz = media.image_size(p)
            if sz:
                part = doc.get('picture_part')
                if isinstance(part, dict):
                    part = [part.get('x', 0), part.get('y', 0), part.get('w', 1), part.get('h', 1)]
                if isinstance(part, (list, tuple)) and len(part) >= 4 and part[2] and part[3]:
                    return {'w': max(1, round(sz[0] * float(part[2]))), 'h': max(1, round(sz[1] * float(part[3])))}
                return {'w': sz[0], 'h': sz[1]}
    return None


def _videos_map(project: dict, cache: dict | None) -> dict:
    if cache is not None and '__videos__' in cache:
        return cache['__videos__']
    look = {}
    for v in store.scan(project, with_probe=False):
        look[v['id']] = v
        look.setdefault(store.slugify(v['id']), v)
        look.setdefault(v['title'].lower(), v)
    if cache is not None:
        cache['__videos__'] = look
    return look


def _document(project: dict, item: str, cache: dict | None = None) -> tuple[dict | None, int]:
    """A script or a board: its newest version in the project, else the file as it lies in the folder (version 0)."""
    item = os.path.basename(item)
    look = _videos_map(project, cache)
    v = look.get(item) or look.get(store.slugify(item)) or look.get(item.lower())
    if v:
        ver = v['versions'][-1]
        return script.load(project, ver), ver['v']
    d = _cjson(os.path.join(_folder(project), item + script.SUFFIX), None)
    return (d, 0) if isinstance(d, dict) else (None, 0)


def _news(x: dict, reasons: dict, viewer: str) -> bool:
    """The script's words changed by us (not the reviewer's own edits, times, boards or notes)."""
    if x.get('kind') == 'cut':
        return True
    was = x.get('earlier') or []
    if was and viewer and was[-1].get('who') == viewer:
        return False
    return bool(x.get('parts')) or bool(was)


def _as_change(x: dict, reasons: dict) -> dict:
    """A line that's news, in the form the page shows changes in: old and new words, and why."""
    was = (x.get('earlier') or [{}])[-1].get('was')
    x = dict(x)
    if x.get('kind') != 'cut' and was:
        x['parts'] = [['-', was], ['+', x.get('text') or '']]
    if reasons.get(str(x.get('id'))):
        x['why'] = reasons[str(x['id'])]
    return x


def _lines(project: dict, sc: dict, cache: dict) -> tuple[list, int]:
    key = str(sc.get('script') or '')
    if key not in cache:
        cache[key] = _document(project, key, cache)
    d, version = cache[key]
    lines = (d or {}).get('lines') or []
    at = {str(x.get('id')): i for i, x in enumerate(lines)}
    a, b = at.get(str(sc.get('from'))), at.get(str(sc.get('to')))
    return ([x for x in lines[a:b + 1] if x.get('kind') in ('say', 'pause', 'cut')] if a is not None and b is not None else []), version


def _ids(line: dict, board: str, first: bool) -> list:
    """The shots of one board a line runs over: as the file has it, or as `script.load` names them (A.1)."""
    on = line.get('shots')
    if isinstance(on, dict):
        return [str(i) for i in on.get(board) or []]
    ids = [str(i) for i in on or []]
    named = [i.removeprefix(f'{board}.') for i in ids if board and i.startswith(f'{board}.')]
    return named if named or any('.' in i for i in ids) else (ids if first else [])


def _board_versions(project: dict, m: dict, sid: str, item: str | None = None, cache: dict | None = None) -> list[int]:
    """Board versions beside the current board: versions/SCENE.v1.board.json (or the board's own name)."""
    folder = _folder(project)
    out = set()
    cur = _current_board_doc(project, m, sid, item, cache)
    if cur:
        try:
            out.add(int(cur.get('version') or 1))
        except (TypeError, ValueError):
            out.add(1)
    names = [str(x.get('item')) for x in _listed(project, m, sid, cache)] + [sid]
    if item:
        names.append(item)
    for (base, ver) in _versions_cached(folder, cache):
        if base in names:
            out.add(ver)
    return sorted(out)


def _current_board_doc(project: dict, m: dict, sid: str, item: str | None = None, cache: dict | None = None) -> dict | None:
    folder = _folder(project)
    if item:
        d = _cjson(os.path.join(folder, item + '.board.json'), None)
        if isinstance(d, dict):
            return d
    for x in _listed(project, m, sid, cache):
        d = _cjson(os.path.join(folder, os.path.basename(str(x.get('item'))) + '.board.json'), None)
        if isinstance(d, dict) and d.get('shots'):
            return d
    return None


def _old_board_doc(project: dict, m: dict, sid: str, item: str, version: int, cache: dict | None = None) -> dict | None:
    idx = _versions_cached(_folder(project), cache)
    for name in (sid, item):
        f = idx.get((name, int(version)))
        if f:
            got = _cjson(f, None)
            if isinstance(got, dict) and got.get('shots'):
                return got
    return None


def _board(project: dict, board: dict, cache: dict, override: dict | None = None) -> dict | None:
    """One board of a scene: {item, version, doc, rows: [(row id, title, [(shot, [script line ids])])], to}.
    A board with its own lines names the script's line on each (`line`), or the map does (`lines`); one without
    lines, NAME.board.json, has shots that cover the script's lines by name."""
    item = os.path.basename(str(board.get('item')))
    own = os.path.isfile(os.path.join(_folder(project), item + script.SUFFIX))
    new = override if override is not None else _cjson(os.path.join(_folder(project), item + '.board.json'), None)
    if item not in cache:
        cache[item] = _document(project, item, cache)
    d, version = cache[item]
    if not own and not d and isinstance(new, dict) and new.get('shots'):
        by = {str(s.get('id')): s for s in new['shots']}
        cuts = new.get('cuts') or [{'id': '', 'title': '', 'shots': list(by)}]
        rows = [(str(c.get('id') or ''), c.get('title') or '', [(by[i] | {'images': by[i].get('pictures') or []}, _covers(by[i])) for i in c.get('shots') or [] if i in by])
                for c in cuts if c.get('state') != 'discarded']
        return {'item': item, 'version': 0, 'board_version': int(new.get('version') or 1), 'doc': new, 'rows': rows, 'to': {}, 'new': True}
    if not d:
        return None
    lines = d['tracks'][0].get('lines') or [] if d.get('tracks') else d.get('lines') or []
    of = lambda x: str(x.get('of', x.get('id')))
    to = {str(k): str(v) for k, v in (board.get('lines') or {}).items()} | {of(x): str(x['line']) for x in lines if x.get('line')}
    sets = d.get('boards') or [{'id': '', 'title': '', 'shots': d.get('shots') or []}]
    rows = []
    for n, b in enumerate(sets):
        bid, row = str(b.get('id') or ''), []
        for s in b.get('shots') or []:
            if s.get('board') and str(s['board']) != bid:
                continue
            sid = str(s.get('id')).removeprefix(f'{bid}.') if len(sets) > 1 else str(s.get('id'))
            mine = [to[of(x)] for x in lines if of(x) in to and sid in _ids(x, bid, n == 0)]
            if not mine:      # not named on its lines: NAME.board.json says what the shot with the same picture covers
                mine = next((_covers(y) for y in (new or {}).get('shots') or [] if set(map(os.path.basename, y.get('pictures') or [])) & set(map(os.path.basename, s.get('images') or []))), [])
            row.append((s | {'id': sid}, list(dict.fromkeys(mine))))
        rows.append((bid if len(sets) > 1 else '', b.get('title') or '', row))
    return {'item': item, 'version': version, 'board_version': int(d.get('version') or 1), 'doc': d, 'rows': rows, 'to': to}


def replaced(project: dict) -> dict:
    """replaced.json beside the map: {old board: {"shots": {its shot: the name it has now}}}, for notes written on it."""
    return _cjson(os.path.join(_folder(project), 'replaced.json'), {})


def _covers(shot: dict) -> list:
    return [str(c.get('line') if isinstance(c, dict) else c) for c in shot.get('covers') or []]


def _listed(project: dict, m: dict, sid: str, cache: dict | None = None) -> list:
    """The boards of a scene: the ones the map names, and every NAME.board.json that says it belongs there."""
    out = {os.path.basename(str(x.get('item'))): x for x in m.get('boards') or [] if str(x.get('scene')) == sid}
    if cache is not None and '__boards__' in cache:
        idx = cache['__boards__']
    else:
        idx = _auto_board_index(_folder(project))
        if cache is not None:
            cache['__boards__'] = idx
    for name in idx.get(str(sid), []):
        out.setdefault(name, {'item': name, 'scene': sid})
    return list(out.values())


def _boards(project: dict, m: dict, sid: str, cache: dict, board_version: int | None = None) -> list:
    """The scene's boards. One whose lines another, newer in form, covers entirely is superseded (`old`): its pictures
    are not drawn any more, its notes and open choices stay with the scene."""
    listed, taken = _listed(project, m, sid, cache), replaced(project)
    names = {os.path.basename(str(x.get('item'))) for x in listed}
    listed += [{'item': old, 'scene': sid} for old, v in taken.items() if v.get('by') in names and old not in names]
    cur = _current_board_doc(project, m, sid, None, cache)
    latest = int((cur or {}).get('version') or 1)
    overrides = {}
    if board_version and int(board_version) != latest:
        for x in listed:
            item = os.path.basename(str(x.get('item')))
            old = _old_board_doc(project, m, sid, item, int(board_version), cache)
            if old:
                overrides[item] = old
    got = [b for b in (_board(project, x, cache, overrides.get(os.path.basename(str(x.get('item'))))) for x in listed) if b]
    covered = lambda b: {i for _, _, row in b['rows'] for _, ids in row for i in ids}
    for b in got:
        b['old'] = (taken.get(b['item']) or {}).get('by') in {o['item'] for o in got} or any(o.get('new') and not b.get('new') and covered(b) <= covered(o) for o in got) or \
            any(o['doc'].get('replaces') == b['item'] for o in got)
    return got


def _films(m: dict, sid: str) -> list:
    return [str(f.get('item')) for f in m.get('films') or [] if str(f.get('scene')) == sid]


def _state(n: int, of: int) -> str:
    return 'none' if not n else 'all' if n >= of else 'some'


def overview(project: dict, viewer: str = '') -> dict:
    m, cache = read(project), {}
    if not m:
        return {}
    reasons, judged = why(project), script.everything(project)
    seen_scenes = inbox.state(project).get('seen_scenes', {}) or {}
    lock_answers = inbox.answers(project)
    folder = _folder(project)
    parts = []
    for p in m['parts']:
        scenes = []
        for sc in p.get('scenes') or []:
            sid = str(sc.get('id'))
            lines, _ = _lines(project, sc, cache)
            said = {str(x['id']) for x in lines if x['kind'] == 'say'}
            boards = _boards(project, m, sid, cache)
            bver = max([b.get('board_version') or 1 for b in boards] + [1])
            bvers = _board_versions(project, m, sid, None, cache)
            drawn = said & {i for b in boards for _, _, row in b['rows'] for s, ids in row if s.get('images') for i in ids}
            shots = len({(b['item'], str(s.get('id'))) for b in boards if not b['old'] for _, _, row in b['rows'] for s, _ in row})
            said_or = said | {str(x['id']) for x in lines}
            check = sum(n.get('status') == 'fixed' and str(n.get('line_id')) in said_or for n in store.read_notes(project, str(sc.get('script')))['notes']) \
                if os.path.isfile(os.path.join(project['folder'], 'review', f'{sc.get("script")}.json')) else 0
            tapped = judged.get(str(sc.get('script')), {})
            news = sum(_news(x, reasons, viewer) and not (tapped.get(str(x.get('id'))) or {}).get('verdict') for x in lines)
            first = None
            cands = []
            for b in boards:
                if b['old']:
                    continue
                for _, _, row in b['rows']:
                    for s, _ in row:
                        imgs = s.get('images') or s.get('pictures') or []
                        for k in range(len(imgs)):
                            tok = f'{b["item"]}~{b.get("version", 0)}~{os.path.basename(str(imgs[k]))}'
                            if not first:
                                first = tok
                            cands.append((tok, os.path.basename(str(imgs[k])), media.shot_clean_name(s, k)))
            small_pic = ''
            for tok, staged, cname in cands:
                path = media.find_picture(project, cname, folder) or media.find_picture(project, staged, folder)
                if not path:
                    continue
                h, y = media.small_for(project, path)
                if not h:
                    continue
                if not small_pic:
                    small_pic = h
                if y >= media.DARK_YAVG:
                    small_pic = h
                    break
            times = []
            for b in boards:
                if b.get('old'):
                    continue
                bp = os.path.join(folder, f'{b["item"]}.board.json')
                if os.path.isfile(bp):
                    times.append(os.path.getmtime(bp))
                else:
                    try:
                        vv = store.get_video(project, b['item'], with_probe=False)['versions'][-1]
                        sp = script.path(project, vv)
                        if os.path.isfile(sp):
                            times.append(os.path.getmtime(sp))
                    except store.RetakeError:
                        pass
                for _, _, row in b['rows']:
                    for sh, _ in row:
                        for f in sh.get('images') or sh.get('pictures') or []:
                            fp = os.path.join(folder, str(f).split('~')[-1])
                            if os.path.isfile(fp):
                                times.append(os.path.getmtime(fp))
            for fl in _films(m, sid):
                try:
                    times.append(store.get_video(project, fl, with_probe=False)['versions'][-1]['mtime'])
                except store.RetakeError:
                    pass
            changed = max(times) if times else 0
            seen_at = seen_scenes.get(str(sid).lower(), seen_scenes.get(sid, 0))
            seen = bool(changed and float(seen_at or 0) >= changed)
            secs = sc.get('secs')
            if not secs:
                board_secs = sum(float(s.get('secs') or 0) for b in boards if not b['old'] for _, _, row in b['rows'] for s, _ in row)
                films = _films(m, sid)
                if board_secs:
                    secs = round(board_secs, 1)
                elif films:
                    try:
                        ver = store.get_video(project, films[0], with_probe=True)['versions'][-1]
                        secs = ver.get('duration')
                    except store.RetakeError:
                        pass
            scenes.append({'id': sid, 'title': sc.get('title') or sid, 'secs': secs, 'script': sc.get('script'),
                           'boards': [b['item'] for b in boards], 'films': _films(m, sid), 'news': news, 'check': check,
                           'shots': shots, 'lines': len(said), 'drawn': len(drawn), 'words': _state(len(said), 1), 'pictures': _state(len(drawn), len(said)),
                           'film': 'all' if _films(m, sid) else 'none', 'first': first, 'small': small_pic, 'changed': changed, 'seen': seen,
                           'lock': ((lock_answers.get(vid(sid)) or {}).get('choice') or ''),
                           'board_version': bver, 'board_versions': bvers})
        parts.append({'id': str(p.get('id')), 'title': p.get('title') or '', 'scenes': scenes})
    return {'title': m.get('title') or '', 'parts': parts}


def at_scenes(project: dict, asks: list) -> None:
    """A question on a line or a shot of the film is shown under its scene, and opens there (`page`)."""
    if not asks:
        return
    m, cache, of = read(project), {}, {}
    for p in m.get('parts') or []:
        for sc in p.get('scenes') or []:
            sid, item = str(sc.get('id')), str(sc.get('script') or '')
            of.update({(item, 'line', str(x.get('id'))): sc for x in _lines(project, sc, cache)[0]})
            of.update({(item, 'shot', os.path.basename(str(b.get('item')))): sc for b in _listed(project, m, sid)})
    for a in asks:
        sc = of.get((a['id'], 'shot', str(a['shot']).partition('~')[0]) if a.get('shot') is not None else (a['id'], 'line', str(a.get('line'))))
        if sc:
            a.update(page=vid(str(sc.get('id'))), title=f'{sc.get("id")} · {sc.get("title") or ""}')


def ask(project: dict, item: str, text: str, *, choices: str, shot: str = '', line: str = '', picture=None, author: str = 'Agent', attach=(), see: str = '') -> tuple[dict, str, str]:
    """Open a question with buttons, where the reviewer has written nothing: on a shot, on a line, or on a scene (then
    it stands on its first shot, or first line). item: a scene (S18), a script or board, or any other item.
    Returns (the note, the item it is kept on, the page it shows on)."""
    if len([c for c in str(choices).split('|') if c.strip()]) < 2:
        raise store.RetakeError('A question needs at least two choices: "A | B".')
    m = read(project)
    every = [sc for p in m.get('parts') or [] for sc in p.get('scenes') or []]
    named = [sc for sc in every if item.lower() in (str(sc.get('id')).lower(), vid(str(sc.get('id'))))]
    page, data = item, {}
    for sc in named or [sc for sc in every if item == sc.get('script') or item in [os.path.basename(str(b.get('item'))) for b in _listed(project, m, str(sc.get('id')))]]:
        page = vid(str(sc.get('id')))
        scene = build(project, page)
        cells = [s for s in scene['doc']['shots'] if not s.get('gap')]
        cell = next((s for s in cells if s['name'] == shot), None) if shot else None
        if named and not shot and not line:
            cell = next(iter(cells), None)
            line = '' if cell else str(scene['doc']['lines'][0]['id'])
        if cell:
            data = {'shot': cell['id'], 'of': cell['name']}
            files = [f.split('~', 2)[-1] for f in cell['images']]
            if picture:
                pick = files[int(picture) - 1] if str(picture).isdigit() and 0 < int(picture) <= len(files) else picture
                if pick not in files:
                    raise store.RetakeError(f'{cell["name"]} has no picture {picture}. It has: {", ".join(files)}')
                data['pic'] = pick
        elif line and any(str(x['id']) == line for x in scene['doc']['lines']):
            data = {'line_id': line}
        if data:
            item = route(scene, f'/api/notes/{page}', data)[1]
            break
    if (shot or line or named) and not data:
        raise store.RetakeError(f'{item} has no {"shot " + shot if shot else "line " + line}. (A file needs {int(inbox.SETTLE)} seconds to arrive.)')
    if see:
        store.get_video(project, see, with_probe=False)
    n = store.add_note(project, item, text=text, author=author, version=data.get('version') or None, shot=data.get('shot'), line_id=data.get('line_id'),
                       pic=data.get('pic'), of=data.get('of'), board_version=data.get('board_version'))
    with store.editing_notes(project, item, store.get_video(project, item, with_probe=False)) as notes_:
        store._find(notes_, n['id'])['kind'] = 'agent'
    return store.reply_note(project, item, n['id'], text='', author=author, choices=choices, attach=attach, see=see), item, page


# ---------------------------------------------------------------- a scene as a page: the storyboard page's own form
def _find(m: dict, item: str):
    every = [(p, sc) for p in m.get('parts') or [] for sc in p.get('scenes') or []]
    k = next((i for i, (_, sc) in enumerate(every) if vid(str(sc.get('id'))) == item), None)
    return None if k is None else (k, every[k][0], every[k][1])


def is_scene(project: dict, item: str) -> bool:
    return item.startswith(PREFIX) and _find(read(project), item) is not None


def build(project: dict, item: str, viewer: str = '', board_version: int | None = None) -> dict:
    """{doc: what the page draws, script: the item with the words, items: [script, boards...], where, maps, boards}"""
    m, cache = read(project), {}
    found = _find(m, item)
    if not found:
        raise store.RetakeError('There is no such scene.')
    k, _, sc = found
    sid = str(sc.get('id'))
    every = [s for p in m['parts'] for s in p.get('scenes') or []]
    text = str(sc.get('script') or '')
    have = inbox.files()
    stems = {inbox.vid_of(s): s for s in have}
    for i in [text] + [os.path.basename(str(x.get('item'))) for x in _listed(project, m, sid)]:
        if i in stems:
            inbox.sync(project, stems[i], have[stems[i]])
    lines, version = _lines(project, sc, cache)
    cur_doc = _current_board_doc(project, m, sid, None, cache)
    latest_bv = int((cur_doc or {}).get('version') or 1)
    bv = int(board_version) if board_version else latest_bv
    bvers = _board_versions(project, m, sid, None, cache)
    if bv not in bvers and bv != latest_bv:
        bv = latest_bv
    every_board = _boards(project, m, sid, cache, bv)
    at = {str(x.get('id')): n for n, x in enumerate(lines)}
    boards = sorted((b for b in every_board if not b['old']), key=lambda b: min((at[i] for _, _, row in b['rows'] for _, ids in row for i in ids if i in at), default=len(at)))
    view = None
    picture_part = None
    for b in boards + [b for b in every_board if b['old']]:
        view = _doc_view(project, b.get('doc'), b['item'], b.get('version'))
        if view:
            picture_part = (b.get('doc') or {}).get('picture_part')
            break
    reasons = why(project)
    lines = [_as_change(x, reasons) if _news(x, reasons, viewer) else {a: b for a, b in x.items() if a not in ('parts', 'why')}
             for x in lines if x.get('kind') != 'cut' or _news(x, reasons, viewer)]
    news = [str(x['id']) for x in lines if x.get('parts') or x['kind'] == 'cut']
    index = {str(x['id']): x for x in lines}
    for x in lines:
        x['shots'] = []
    rows = max((b['rows'] for b in boards), key=len, default=[('', '', [])])
    shots, where = [], {}      # where: (item, row, shot) -> the id on this page
    for row_id, _, _ in rows:
        pre = f'{row_id}.' if len(rows) > 1 else ''
        mine = [(b, bid, s, [i for i in ids if i in index]) for b in boards for bid, _, row in b['rows']
                if len(b['rows']) == 1 or bid == row_id for s, ids in row]
        at = {}
        for n, (_, _, _, ids) in enumerate(mine):
            for i in ids:
                at.setdefault(i, n)
        done, gaps, cells, placed = 0, 0, [], []

        def put():
            nonlocal done
            b, bid, s, _ = mine[done]
            key = f'{pre}{b["item"]}~{s.get("id")}'
            where[(b['item'], bid, str(s.get('id')))] = key
            cell = {'id': key, 'num': str(s.get('id')) if str(s.get('id')).isdigit() and len(boards) == 1 else str(done + 1), 'name': str(s.get('id')), 'title': s.get('title') or '',
                    'sound': s.get('sound') or '', 'secs': float(s.get('secs') or 3),
                    'images': [f'{b["item"]}~{b["version"]}~{os.path.basename(f)}' for f in s.get('images') or []], 'lines': []}
            if s.get('clean'):
                cell['cleans'] = [f'{b["item"]}~{b["version"]}~{os.path.basename(f)}' for f in s.get('clean') or []]
            for extra in ('size', 'angle', 'lens', 'camera', 'moves', 'layers', 'staging', 'acting', 'into', 'why', 'rather', 'view'):
                if s.get(extra) is not None:
                    cell[extra] = s[extra]
            if isinstance(s.get('at'), list) and len(s['at']) == len(cell['images']):      # where each picture starts within the shot
                cell['at'] = s['at']
            if s.get('clip'):      # a moving picture over this shot, or over the shots up to clip_to
                cell['_clip'] = os.path.basename(str(s['clip']))
                cell['_clip_to'] = str(s.get('clip_to') or '')
            cells.append(cell)
            placed.append(cell)
            done += 1
        for x in lines:
            i = str(x['id'])
            if x['kind'] == 'cut':
                continue
            if i in at:
                while done <= at[i]:
                    put()
                cell = placed[at[i]]
            elif cells and (cells[-1].get('gap') or x['kind'] == 'pause'):
                cell = cells[-1]
            else:
                gaps += 1
                cell = {'id': f'{pre}gap{gaps}', 'num': '', 'gap': True, 'title': '', 'secs': 1, 'images': [], 'lines': []}
                cells.append(cell)
            cell['lines'].append(i)
            x['shots'].append(cell['id'])
        while done < len(mine):
            put()
        for ci, cell in enumerate(placed):
            clip, to = cell.pop('_clip', None), cell.pop('_clip_to', '')
            if not clip:
                continue
            end = ci
            if to:
                end = next((j for j in range(ci, len(placed)) if placed[j].get('name') == to or placed[j].get('id') == to), ci)
            off = 0.0
            for j in range(ci, end + 1):
                placed[j]['clip'] = clip
                placed[j]['clip_base'] = placed[ci]['id']
                placed[j]['clip_from'] = round(off, 3)      # this shot's own part of the clip starts here
                placed[j]['clip_len'] = placed[j]['secs']   # and is as long as the board says this shot is
                off += placed[j]['secs']
        for cell, (_, _, _, ids) in zip(placed, mine):      # a line over several shots belongs to each of them
            for i in ids:
                if i not in cell['lines']:
                    cell['lines'].append(i)
                    index[i]['shots'].append(cell['id'])
        shots += [c | ({'board': row_id} if pre else {}) for c in cells]
    drawn = {i for s in shots if s['images'] for i in s['lines']}
    replaces = {}
    for b in sorted(every_board, key=lambda b: (b['old'], not b.get('new'))):      # the open choice stays on the item it was asked on
        if isinstance(b['doc'].get('replaces'), dict):
            replaces.update(b['doc']['replaces'])
        replaces['boards' if len(b['rows']) > 1 else 'board'] = b['item']
    replaces.pop('tracks', None)      # a scene has one set of words
    asks = [b['item'] for b in every_board]
    for b in every_board:
        old = b['doc'].get('replaces')
        asks += [v for k, v in old.items() if k != 'tracks'] if isinstance(old, dict) else [old] if old else []
    near = lambda i: {'id': vid(str(every[i].get('id'))), 'name': f'{every[i].get("id")}, {every[i].get("title") or ""}'} if 0 <= i < len(every) else None
    d = cache.get(text, (None, 0))[0] or {}
    films = _films(m, sid)
    doc = {'title': f'{sid} · {sc.get("title") or sid}', 'lang': d.get('lang') or 'en', 'scenes': [], 'shots': shots, 'lines': lines, 'replaces': replaces,
           'scene': {'id': sid, 'prev': near(k - 1), 'next': near(k + 1), 'films': films, 'news': news,
                     'shots': len({(s['id'].rpartition('.')[2]) for s in shots if not s.get('gap')}),
                     'lines': sum(x['kind'] == 'say' for x in lines), 'drawn': sum(x['kind'] == 'say' and str(x['id']) in drawn for x in lines)}}
    doc['scene']['asks'] = list(dict.fromkeys(asks))
    doc['scene']['board_version'] = bv
    doc['scene']['board_versions'] = bvers
    if not view and films:
        try:
            ver_ = store.get_video(project, films[0], with_probe=True)['versions'][-1]
            if ver_.get('width') and ver_.get('height'):
                view = {'w': int(ver_['width']), 'h': int(ver_['height'])}
        except store.RetakeError:
            pass
    if view:
        doc['scene']['view'] = view
    if picture_part:
        doc['scene']['picture_part'] = picture_part
        doc['picture_part'] = picture_part
    if len(rows) > 1:
        doc['boards'] = [{'id': r[0], 'title': r[1]} for r in rows]
    if films:      # a scene with a film shows it where there is no drawn picture
        doc['see'] = films[0]
        try:
            doc['scene']['film'] = {'id': films[0], 'v': store.get_video(project, films[0], with_probe=False)['versions'][-1]['v']}
        except store.RetakeError:
            pass
    return {'doc': doc, 'script': text, 'version': version, 'items': [text] + [b['item'] for b in every_board], 'boards': every_board,
            'where': where, 'maps': {b['item']: b['to'] for b in every_board}, 'renamed': {k: v.get('shots') or {} for k, v in replaced(project).items()}}


def verdicts(project: dict, scene: dict) -> dict:
    return script.verdicts(project, scene['script'], scene['doc'])


def place(project: dict, scene: dict, item: str, note: dict) -> dict | None:
    """A note of one of the scene's items, as the scene's page shows it; None when it belongs to another scene."""
    k = scene['items'].index(item)
    n = dict(note, id=k * STEP + note['id'] if note['id'] >= 0 else -(k * STEP - note['id']), num=note['id'])
    lines = {str(x['id']): x for x in scene['doc']['lines']}
    board_now = int((scene['doc'].get('scene') or {}).get('board_version') or 1)
    note_bv = int(note['board_version']) if note.get('board_version') is not None else None
    if k == 0:
        if n.get('shot') is not None:      # a note on a picture of a board that has no item of its own
            if note_bv is not None and note_bv != board_now:
                return None
            board_, _, name = str(n['shot']).partition('~')
            target = next((v for (i, _, s), v in scene['where'].items() if i == board_ and s == name), None)
            if not target and n.get('pic'):      # the shot was renamed: keep the note on its picture
                owners = {v: i for (i, _, _), v in scene['where'].items()}
                target = next((c['id'] for c in scene['doc']['shots'] if owners.get(c['id']) == board_
                               and any(str(f).rsplit('~', 1)[-1] == n['pic'] for f in c.get('images') or [])), None)
            if not target:
                return None
            n.update(version=1, shot=target, line_id=None, line=next(s['title'] for s in scene['doc']['shots'] if s['id'] == target), item=item)
            return n
        if str(n.get('line_id')) not in lines:
            return None
        n.update(version=1)
        if n.get('lang') != 'eng':
            n['line'] = lines[str(n['line_id'])].get('text') or ''
        n['item'] = item
        return n
    board = next(b for b in scene['boards'] if b['item'] == item)
    if (n.get('shot') is not None or n.get('pic')) and note_bv is not None and note_bv != board_now:
        return None
    latest = board['version']
    went = {}
    if latest and note.get('version') != latest:
        video = store.get_video(project, item, with_probe=False)
        ver = next((v for v in video['versions'] if v['v'] == note.get('version')), None)
        old = script.load(project, ver) if ver else None
        went = script.moved(old, board['doc']) if old else {}
        n['onv'] = note.get('version')
    text = None
    if n.get('shot') is not None:
        key = went.get('shots', {}).get(str(n['shot']), str(n['shot']))
        row, _, num = str(key).rpartition('.') if key is not None else ('', '', '')
        target = next((v for (i, r, s), v in scene['where'].items() if i == item and s == num and (not row or r == row)), None)
        name = scene.get('renamed', {}).get(item, {}).get(num)
        if not target and name:
            target = next((v for (_, _, s), v in scene['where'].items() if s == name), None)
        if not target and n.get('pic'):
            owners = {v: i for (i, _, _), v in scene['where'].items()}
            target = next((c['id'] for c in scene['doc']['shots'] if owners.get(c['id']) == item
                           and any(str(f).rsplit('~', 1)[-1] == n['pic'] for f in c.get('images') or [])), None)
        if target:
            n['shot'] = target
            text = next(s['title'] for s in scene['doc']['shots'] if s['id'] == target)
    else:
        key = went.get('lines', {}).get(str(n.get('line_id')), str(n.get('line_id')))
        bare = str(key).rpartition('.')[2]
        target = scene['maps'].get(item, {}).get(bare, bare if bare in lines else None) if key is not None else None
        if target in lines:
            n['line_id'], text = target, lines[target].get('text') or ''
    if text is None:      # its place is gone: listed, and it says from which version
        n.update(version=note.get('version'), line=note.get('line') or '', line_id=None, shot=None)
    else:
        n.update(version=1, line=text)
    n['item'] = item
    return n


def notes(project: dict, scene: dict, read_item) -> list:
    """Every note on the scene's words and pictures. `read_item(item)` gives that item's notes as its page gets them."""
    return [got for item in scene['items'] for n in read_item(item) if (got := place(project, scene, item, n))]


def route(scene: dict, rest: str, data: dict) -> tuple[str, str]:
    """A write made on the scene's page -> (the same write on the item it belongs to, that item)."""
    kind, _, tail = rest.removeprefix('/api/').partition('/')
    more = tail.partition('/')[2]
    if kind in ('wording', 'voice', 'undo', 'redo'):
        data['version'] = scene['version']
        return f'/api/{kind}/{scene["script"]}', scene['script']
    if kind == 'notes' and more.startswith('-') and more[1:].isdigit():      # a note that still waits
        k, nid = divmod(int(more[1:]), STEP)
        if k < len(scene['items']):
            return f'/api/notes/{scene["items"][k]}/-{nid}', scene['items'][k]
    number = int(more) if kind == 'notes' and more.isdigit() else int(data.get('note') or 0) if kind == 'choose' or (kind == 'discard' and data.get('note') is not None) else None
    if number is not None and number < 0:
        raise store.RetakeError('Send it first.')
    if number is not None:
        k, nid = divmod(number, STEP)
        if k >= len(scene['items']):
            raise store.RetakeError('That is no longer there. Reload the page.')
        item = scene['items'][k]
        if kind in ('choose', 'discard'):
            data['note'] = nid
            return f'/api/{kind}/{item}', item
        return f'/api/notes/{item}/{nid}', item
    if kind != 'notes' or more:
        raise store.RetakeError('Unknown action.')
    item, data['version'] = scene['script'], scene['version']
    if data.get('shot') is not None:
        hit = next((key for key, v in scene['where'].items() if v == str(data['shot'])), None)
        if not hit:
            raise store.RetakeError('There is no picture there yet. Write on a line.')
        board = next(b for b in scene['boards'] if b['item'] == hit[0])
        data['board_version'] = int((scene['doc'].get('scene') or {}).get('board_version') or 1)
        if board.get('new'):      # no item of its own: kept with the words, named by board and shot
            cell = next(s for s in scene['doc']['shots'] if s['id'] == str(data['shot']))
            data.update(shot=f'{hit[0]}~{hit[2]}', line_id=(cell['lines'] or [None])[0])
            return f'/api/notes/{item}', item
        item, data['version'] = hit[0], board['version'] or 1
        data['shot'] = f'{hit[1]}.{hit[2]}' if len(board['rows']) > 1 else hit[2]
    return f'/api/notes/{item}', item

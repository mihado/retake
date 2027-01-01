"""A sound with a script to read along: NAME.mp3 and NAME.script.json.

A NAME.script.json with no sound beside it is read aloud as it is opened (voice.py); its lines need no times, and
"pause" lines say how long in "secs". `say_as` on a line is how its text is to be said.
`audio` names a recording that is played at that line instead of the voice: beside the script, or in RETAKE_AUDIO_DIR.
A reviewer can set the silence before a line (`pause_before`, seconds) or the length of a pause line (`secs`); both
are kept with their wording, by line id.
Optional "shots": [{"id","title","images":[files beside the json],"secs","sound"}], and on a line "shots": [ids], makes it
a storyboard read along with its words. "tracks": [{"id","title","lines"}] instead of "lines" sets versions of the voice one above the other.
"boards": [{"id","title","shots"}] instead of "shots" sets two sets of pictures one above the other; a line then has
"shots": {board: [ids]}.
"replaces": {"tracks": item, "boards": item, "board": item} takes over those items' questions. "see" names an item to link back to.
Names ending -1, -2, … are parts of one thing and lead to each other.

The json: {"title", "lang", "scenes": [{"id","name","t"}], "lines": [{"id","t0","t1","kind": "say"|"sound"|"pause"|"cut",
"text", "parts": [["=","same"],["-","old"],["+","new"]], "why", "scene", "speaker"}]}. `parts` only on changed lines;
a "cut" line has t0 where it would have been. The reviewer's taps on the changes go to <project>/verdicts.json.
"""
from __future__ import annotations

import hashlib
import json
import pickle
import os
import re

from . import store

SUFFIX = '.script.json'
VERDICTS = ('good', 'old')


IMAGE = r'[\w-][\w. -]*\.(png|jpg|jpeg|webp)'


def images(d: dict) -> list[str]:
    """The picture files the shots name; plain names only."""
    shots = [s for b in d.get('boards') or [] for s in b.get('shots') or []] + list(d.get('shots') or [])
    return sorted({str(f) for s in shots for f in s.get('images') or [] if re.fullmatch(IMAGE, str(f))})


def shot_dir(project: dict, vid: str, v: int) -> str:
    return os.path.join(project['folder'], 'review', vid, 'shots', f'v{v}')


def picture(project: dict, vid: str, version: dict, name: str) -> str | None:
    """A shot's picture: the copy kept with the version, else the file beside the script."""
    if not re.fullmatch(IMAGE, name):
        return None
    for d in (shot_dir(project, vid, version['v']), os.path.dirname(os.path.join(project['folder'], version['file']))):
        if os.path.isfile(os.path.join(d, name)):
            return os.path.join(d, name)
    return None


def path(project: dict, version: dict) -> str:
    return os.path.join(project['folder'], os.path.splitext(version['file'])[0] + SUFFIX)


_load_cache: dict = {}


def load(project: dict, version: dict) -> dict | None:
    path_ = path(project, version)
    try:
        st = os.stat(path_)
    except OSError:
        return None
    key = (st.st_mtime_ns, st.st_size)
    got = _load_cache.get(path_)
    if got is not None and got[0] == key:
        return pickle.loads(got[1])
    d = store.jload(path_, None)
    if isinstance(d, dict) and d.get('tracks'):
        many = len(d['tracks']) > 1
        d['lines'] = [x | {'id': f'{t["id"]}.{x["id"]}' if many else x['id'], 'track': str(t['id']), 'of': str(x['id'])}
                      for t in d['tracks'] for x in t.get('lines') or []]
    if not isinstance(d, dict) or not isinstance(d.get('lines'), list):
        return None
    if d.get('boards'):      # several sets of pictures: every shot gets its board's name, every line the shots of each
        many, first = len(d['boards']) > 1, str(d['boards'][0]['id'])
        d['shots'] = [s | ({'id': f'{b["id"]}.{s["id"]}', 'board': str(b['id'])} if many else {}) for b in d['boards'] for s in b.get('shots') or []]
        for x in d['lines']:
            on = x.get('shots') if isinstance(x.get('shots'), dict) else {first: x.get('shots') or []}
            x['shots'] = [f'{b}.{i}' if many else str(i) for b, ids in on.items() for i in ids]
    if len(_load_cache) > 200:
        _load_cache.clear()
    _load_cache[path_] = (key, pickle.dumps(d, -1))
    return pickle.loads(pickle.dumps(d, -1))


def english_file(iid: str) -> str | None:
    inbox = os.environ.get('RETAKE_INBOX')
    if inbox and re.fullmatch(r'script-part-[1-9]', iid):
        return os.path.join(inbox, '_english', iid + '.json')
    return None


def film_edition(project: dict, d: dict, language: str | None) -> dict | None:
    """The scene's film in the English edition: only when its version has an English audio track.
    The ordinal lets the browser pick that existing track with ?a=<ordinal> instead of downloading a new file."""
    film = (d.get('scene') or {}).get('film')
    if language != 'en' or not isinstance(film, dict) or not film.get('id'):
        return None
    try:
        video = store.get_video(project, str(film['id']), with_probe=False)
        ver = store.version_of(video, film.get('v'))
        langs = ver.get('langs') or store.probe(os.path.join(project['folder'], ver['file'])).get('langs') or []
    except (store.RetakeError, OSError):
        return None
    if 'eng' not in langs:
        return None
    return dict(film) | {'a': langs.index('eng')}


def edition(d: dict, iid: str, language: str | None, film: dict | None = None) -> dict:
    """Keep the line IDs and board timing; substitute only verified English words."""
    path_ = english_file(iid)
    if d.get('lang') != 'vi' or not path_ or not os.path.isfile(path_):
        if language == 'en' and d.get('lang') != 'en':
            raise store.RetakeError('No English view for this script.')
        return d
    if language != 'en':
        return d | {'bilingual': True}
    pairs = store.cached_json(path_, {}).get('lines', {})
    lines = []
    for x in d['lines']:
        pair = pairs.get(str(x['id']), {})
        english = pair.get('en')
        old = english and (pair.get('older') or pair.get('vi') != x.get('text'))
        row = {k: x[k] for k in ('id', 'scene', 'kind', 'speaker', 'shots', 'track', 'of', 'gap', 'secs') if k in x}
        state = 'missing' if not english else 'older' if old else 'current'
        row.update(text=english or x.get('text', ''), translation=state)
        lines.append(row)
    if d.get('scene'):
        d = d | {'scene': d['scene'] | {'news': [], 'film': film}}
    return d | {'lang': 'en', 'bilingual': True, 'translation': True, 'lines': lines}


def wording_key(iid: str, d: dict) -> str:
    return f'en:{iid}' if d.get('translation') else iid


def changed(line: dict) -> bool:
    return line.get('kind') == 'cut' or bool(line.get('parts'))


def sig(line: dict) -> str:
    """What was judged: a tap stays with a line only while its words are the same."""
    return hashlib.sha1(json.dumps([line.get('kind'), line.get('text'), line.get('parts')], ensure_ascii=False).encode()).hexdigest()[:16]


def check_sig(line: dict | None, seen) -> None:
    """An old page may not write over words the script no longer says: refuse, nothing written."""
    if seen not in (None, '') and line and str(seen) != sig(line):
        raise store.Conflict('This line changed in the script meanwhile. The newest words are shown; what you typed stays a draft.')


def line_of(d: dict, line_id) -> dict | None:
    return next((x for x in d['lines'] if str(x.get('id')) == str(line_id)), None)


def line_at(d: dict, t: float) -> dict | None:
    return next((x for x in reversed(d['lines']) if x.get('kind') != 'cut' and x.get('t0') is not None and x['t0'] <= t + 1e-3), None)


def moved(old: dict, new: dict) -> dict:
    """Where each shot and line of an earlier version is now, or None. One whose words are still there is followed to
    them; one that kept its number and was only reworded is the same one; one whose number went to words that were
    somewhere else before is gone."""
    out = {}
    for name, field in (('shots', 'title'), ('lines', 'text')):
        said = lambda x: ' '.join(str(x.get(field) or '').split()).strip('"“”')
        was, now = old.get(name) or [], new.get(name) or []
        before, here = {said(x) for x in was}, {str(x.get('id')): said(x) for x in now}
        out[name] = {}
        for x in was:
            i, words = str(x.get('id')), said(x)
            same = i if i in here or name == 'shots' else i.rpartition('.')[2]      # a board down to one word track drops the track's mark
            to = same if here.get(same) == words else next((k for k, w in here.items() if words and w == words), None)
            out[name][i] = to if to is not None else same if same in here and here[same] not in before else None
    return out


def silence() -> bytes:
    """Stands where the recording would be, for a script that is read aloud live."""
    head = b'RIFF' + (36 + 1600).to_bytes(4, 'little') + b'WAVEfmt ' + (16).to_bytes(4, 'little') + (1).to_bytes(2, 'little') * 2
    return head + (8000).to_bytes(4, 'little') + (16000).to_bytes(4, 'little') + (2).to_bytes(2, 'little') + (16).to_bytes(2, 'little') + b'data' + (1600).to_bytes(4, 'little') + bytes(1600)


def joined(line: dict, without: str) -> str:
    return ' '.join(w.strip() for k, w in line.get('parts') or [] if k != without and w.strip())


def spoken(line: dict, which: str) -> tuple[str, bool]:
    """(what to say, already written the way it is said) for the new or the old words of a line."""
    if which == 'old':
        if line.get('parts'):
            return joined(line, '+'), False
        was = (line.get('earlier') or [{}])[-1].get('was')
        return (was or line.get('text') or ''), False
    if line.get('say_as'):
        return line['say_as'], True
    return line.get('text') or joined(line, '-'), False


# ---- the reviewer's own wording of a line, and which take of the voice is kept. The script itself is never written to
def wording_file(project: dict) -> str:
    return os.path.join(project['folder'], 'wording.json')


def all_wording(project: dict) -> dict:
    return store.jload(wording_file(project), {}).get('items', {})


def _save_wording(project: dict, items: dict):
    store.jsave(wording_file(project), {'_readme': "own = the reviewer's own words for a line (the script file is not changed: whoever acts on it does that). "
                                                   'was = the line then. take = which take of the voice is kept. taken = acted on.', 'items': items})


def one_pause(recs: dict, d: dict) -> list:
    """A silence asked for before a line, and the pause line right before it, are one spot: the pause line holds it,
    and of the two the one said later wins. Changes recs; returns (line, pause line, seconds, whether they won)."""
    out, last = [], {}
    for x in d['lines']:
        if x.get('kind') == 'cut':
            continue
        row = (x.get('scene'), x.get('track'))
        p, last[row] = last.get(row), x
        r = recs.get(str(x.get('id')))
        if not p or p.get('kind') != 'pause' or x.get('kind') == 'pause' or not r or r.get('pause_before') is None:
            continue
        r = recs[str(x['id'])] = dict(r)
        secs, when = r.pop('pause_before'), r.pop('paused_at', None) or r.get('at', '')
        held = recs.get(str(p['id'])) or {}
        won = when > (held.get('paused_at') or (held.get('at', '') if 'secs' in held else ''))
        if won:
            recs[str(p['id'])] = {'own': '', 'take': 0, 'sig': sig(p), 'taken': None, 'at': when} | held | {'secs': secs, 'paused_at': when}
        out.append((str(x['id']), str(p['id']), secs, won))
    return out


def wording(project: dict, iid: str, d: dict) -> dict:
    got = dict(all_wording(project).get(wording_key(iid, d), {}))
    one_pause(got, d)
    out = {}
    for x in d['lines']:
        r = got.get(str(x.get('id')))
        if r and r['sig'] == sig(x):
            out[str(x['id'])] = r
        elif r:      # the words changed since: a pause still belongs to the line
            out[str(x['id'])] = {k: r[k] for k in ('pause_before', 'secs', 'paused_at') if k in r}
    return out


def own_take(line: dict) -> int:
    """The reading the script itself has chosen for exactly these words; the reviewer's record goes over it."""
    try:
        return max(0, min(99, int(line.get('take') or 0)))
    except (TypeError, ValueError):
        return 0


def word(project: dict, iid: str, d: dict, line_id, *, own=None, take_no=None, keep=None, pause=None, say_as=None, by: str = '') -> dict:
    """own: new words, '' to drop them, None to leave them. take_no: the take to keep, None to leave it."""
    x = line_of(d, line_id)
    if not x or (d.get('translation') and x.get('translation') == 'missing' and (own is not None or keep is not None or say_as is not None)):
        raise store.RetakeError('That line is no longer there. Reload the page.')
    with store.locked(wording_file(project)):
        items = all_wording(project)
        mine = items.setdefault(wording_key(iid, d), {})
        key = str(x['id'])
        r = mine.get(key)
        if r and ('pause_before' in r or 'secs' in r):
            r.setdefault('paused_at', r.get('at', ''))      # when the pause was said, whatever is written later
        said_before = {k: v for k, v in (r or {}).items() if k not in ('at', 'by', 'taken')}
        if not r or r['sig'] != sig(x):
            prior = r or {}
            kept = [] if prior.get('taken') else prior.get('earlier', []) + ([prior['own']] if prior.get('own') else [])
            r = {'own': '', 'take': own_take(x), 'sig': sig(x), 'was': (x.get('text') or '')[:600], 'taken': None} | \
                {k: prior[k] for k in ('pause_before', 'secs', 'paused_at') if k in prior} | ({'earlier': kept[-20:]} if kept else {})
        if say_as is not None:      # how the voice says it; the written words stay
            said = ' '.join(str(say_as).split())[:600]
            if said:
                r.update(say_as=said, own='', take=0, taken=None)
            else:
                r.pop('say_as', None)
        if pause is not None:      # '' takes the reviewer's pause away again
            name = 'secs' if x.get('kind') == 'pause' else 'pause_before'
            if pause == '':
                r.pop(name, None)
            else:
                r[name] = round(max(0.0, min(10.0, store._num(pause, 'pause'))), 2)
            r['taken'], r['paused_at'] = None, store.now_iso()
        if own is not None:
            own = ' '.join(str(own).split())[:600]
            if own == (x.get('text') or ''):
                own = ''
            if own != r['own']:
                if r['own'] and r['own'] not in r.get('earlier', []):      # nothing written is lost
                    r['earlier'] = (r.get('earlier', []) + [r['own']])[-20:]
                r.update(own=own, take=0 if own else own_take(x), taken=None)
        if keep is not None:      # heard, not chosen: kept as one of the reviewer's versions
            k = ' '.join(str(keep).split())[:600]
            if k and k not in (r['own'], x.get('text')) and k not in r.get('earlier', []):
                r['earlier'] = (r.get('earlier', []) + [k])[-20:]
        if take_no is not None:
            r['take'] = max(0, min(99, int(take_no)))
        if {k: v for k, v in r.items() if k not in ('at', 'by', 'taken')} | {'paused_at': None} != said_before | {'paused_at': None}:      # something new to act on
            r['taken'] = None
        r.update(at=store.now_iso(), by=by[:60])
        if d.get('translation'):
            r['lang'] = 'en'
        mine[key] = r
        _save_wording(project, items)
    return wording(project, iid, d)


def neighbours(iid: str, known) -> dict:
    """The part before and after, when the name ends in its number."""
    m = re.fullmatch(r'(.*-)(\d{1,4})', iid)
    if not m:
        return {'prev': None, 'next': None}
    return {k: (f'{m[1]}{int(m[2]) + d}' if f'{m[1]}{int(m[2]) + d}' in known else None) for k, d in (('prev', -1), ('next', 1))}


def recording(project: dict, name: str) -> str | None:
    """The file a line brings along: a plain sound file name, from the folders we allow."""
    if not re.fullmatch(r'[\w-][\w. -]*\.(wav|mp3|m4a)', str(name)):
        return None
    for d in (os.environ.get('RETAKE_AUDIO_DIR'), os.environ.get('RETAKE_INBOX'), project['folder']):
        if d and os.path.isfile(os.path.join(d, name)):
            return os.path.join(d, name)
    return None


def file(project: dict) -> str:
    return os.path.join(project['folder'], 'verdicts.json')


def everything(project: dict) -> dict:
    return store.cached_json(file(project), {}).get('items', {})


def _save(project: dict, items: dict):
    store.jsave(file(project), {'_readme': 'Taps on changed lines: verdict good = keep the new words, old = keep the old ones. '
                                           'taken = acted on, can no longer be changed.', 'items': items})


def verdicts(project: dict, iid: str, d: dict) -> dict:
    """{line id: record} for the lines that still say what was judged."""
    got = everything(project).get(iid, {})
    return {str(x['id']): got[str(x['id'])] for x in d['lines']
            if str(x.get('id')) in got and got[str(x['id'])]['sig'] == sig(x)}


def record(project: dict, iid: str, d: dict, *, line_id=None, verdict=None, all_rest=False, by: str = '', skip=()) -> dict:
    """Set or clear (verdict None) one line, or mark every untouched change good."""
    if all_rest:
        seen = verdicts(project, iid, d)
        lines, verdict = [x for x in d['lines'] if changed(x) and str(x.get('id')) not in seen and str(x.get('id')) not in skip], 'good'
    else:
        x = line_of(d, line_id)
        if not x or not changed(x):
            raise store.RetakeError('That line is no longer there. Reload the page.')
        lines = [x]
    if verdict is not None and verdict not in VERDICTS:
        raise store.RetakeError('Invalid verdict.')
    with store.locked(file(project)):
        items = everything(project)
        mine = items.setdefault(iid, {})
        for x in lines:
            key = str(x['id'])
            old = mine.get(key)
            if old and old.get('taken') and old['sig'] == sig(x):
                raise store.RetakeError('This answer has already been taken.')
            if verdict is None:
                if old:
                    old.update(verdict=None, at=store.now_iso())
                continue
            history = (old or {}).get('history', []) + ([{'verdict': old['verdict'], 'at': old['at']}] if old else [])
            mine[key] = {'verdict': verdict, 'at': store.now_iso(), 'by': by[:60], 'taken': None, 'sig': sig(x),
                         'text': (x.get('text') or ''.join(w for k, w in x.get('parts') or [] if k == '-'))[:300], 'history': history}
        _save(project, items)
    return verdicts(project, iid, d)


def take(project: dict, iid: str) -> bool:
    found = False
    for path_, read, save in ((file(project), everything, _save), (wording_file(project), all_wording, _save_wording)):
        with store.locked(path_):
            items = read(project)
            if iid not in items:
                continue
            found = True
            for r in items[iid].values():
                r['taken'] = r['taken'] or store.now_iso()
            save(project, items)
    return found


def propose(project: dict, vid: str, line_id, *, why: str, wording_: str = '', pause_before=None, author: str = 'Agent') -> dict:
    """Put a suggestion on a line, as a talk the reviewer finds there: other words, or a pause, and why. Nothing is
    chosen, and nothing the reviewer saved is touched. Proposing again for the line replaces the earlier proposal."""
    video = store.get_video(project, vid)
    d = load(project, store.version_of(video, None))
    x = d and line_of(d, line_id)
    if not x:
        raise store.RetakeError(f'{vid} has no line {line_id}.')
    wording_ = ' '.join(str(wording_ or '').split())[:600]
    if not (wording_ or pause_before is not None) or not str(why or '').strip():
        raise store.RetakeError('A proposal needs a wording or a pause, and why.')
    old = next((n for n in store.read_notes(project, video['id'])['notes']
                if n.get('proposal') and n.get('author') == author and str(n.get('line_id')) == str(x['id'])), None)
    nid = old['id'] if old else store.add_note(project, video['id'], text=why, author=author, line_id=x['id'])['id']
    with store.editing_notes(project, video['id'], video) as data:
        n = store._find(data, nid)
        n.update(text=str(why).strip()[:4000], kind='agent', proposal=True, status='open')
        n.pop('wording', None)
        n.pop('pause_before', None)
        if wording_:
            n['wording'] = wording_
        if pause_before is not None:
            n['pause_before'] = round(max(0.0, min(10.0, store._num(pause_before, 'pause'))), 2)
    return n

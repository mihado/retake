"""Undo and redo for a reviewer's words and choices, one line at a time and Vietnamese and English apart.

Each step keeps the state of a line before and after one thing said (typed words, a chosen version, how it is said,
a pause, a reading), with the words themselves: undoing after the script has changed still brings back the words
that were there. Stacks live in <project>/history.json, beside wording.json and verdicts.json, so they outlast a
reload; existing wording records are not changed in meaning.
"""
from __future__ import annotations

import os

from . import script, store

READ_ME = ("Undo and redo of the reviewer's words and choices, by item (en:item for English) and line. "
           "done/undone steps hold the line state before and after one action, the words included.")


def file(project: dict) -> str:
    return os.path.join(project['folder'], 'history.json')


def load(project: dict) -> dict:
    return store.cached_json(file(project), {}).get('items', {})


def _save(project: dict, items: dict):
    store.jsave(file(project), {'_readme': READ_ME, 'items': items})


def _stack(items: dict, key: str, line) -> dict:
    return items.setdefault(key, {}).setdefault(str(line), {'done': [], 'undone': []})


def _flags(st: dict | None) -> dict:
    return {'undo': bool(st and st.get('done')), 'redo': bool(st and st.get('undone'))}


def flags(project: dict, key: str, line) -> dict:
    return _flags((load(project).get(key) or {}).get(str(line)))


def flags_all(project: dict, key: str) -> dict:
    return {str(line): _flags(st) for line, st in (load(project).get(key) or {}).items()}


def state(project: dict, item: str, d: dict, line_id, d_ver: dict | None = None) -> dict:
    """What the reviewer sees and has saved for this line now, with the words they would hear."""
    x = script.line_of(d, line_id) or {}
    xv = (script.line_of(d_ver, line_id) if d_ver else None) or x
    w = script.wording(project, item, d).get(str(line_id)) or {}
    v = script.verdicts(project, item, d_ver or d).get(str(line_id)) or {}
    own, verdict = w.get('own') or '', v.get('verdict')
    if own:
        words = own
    elif verdict == 'old':
        words = script.spoken(xv, 'old')[0]
    else:
        words = xv.get('text') or x.get('text') or ''
    return {'own': own, 'verdict': verdict, 'words': words,
            'take': w.get('take', script.own_take(x)) if x else 0,
            'say_as': w.get('say_as') or '',
            'pause_before': w.get('pause_before'), 'secs': w.get('secs')}


def _same(a: dict, b: dict) -> bool:
    keys = ('own', 'verdict', 'take', 'say_as', 'pause_before', 'secs')
    return all(a.get(k) == b.get(k) for k in keys)


def remember(project: dict, key: str, line, before: dict, after: dict, step: str | None = None) -> dict:
    """One step back for what just changed; two writes with the same step (words and their verdict) are one step."""
    with store.locked(file(project)):
        items = load(project)
        st = _stack(items, key, line)
        last = st['done'][-1] if st['done'] else None
        if step and last and last.get('step') == step:
            last['after'] = after
        elif not _same(before, after):
            st['done'].append({'before': before, 'after': after, 'at': store.now_iso(), 'step': step})
            st['undone'] = []
            if len(st['done']) > 100:
                del st['done'][:-100]
        _save(project, items)
    return _flags(st)


def _apply(project: dict, item: str, d: dict, x: dict, target: dict, by: str = ''):
    line_id = x['id']
    w = script.wording(project, item, d).get(str(line_id)) or {}
    v = script.verdicts(project, item, d).get(str(line_id)) or {}
    base_new, base_old = x.get('text') or '', script.spoken(x, 'old')[0]
    own, verdict, words = target.get('own') or '', target.get('verdict'), target.get('words') or ''
    want_own = own
    if not own:
        if verdict == 'old':
            if words and words != base_old:
                want_own, verdict = words, None
        elif words and words != base_new:
            want_own = words
            if verdict == 'good':
                verdict = None
    kw = {}
    if (w.get('own') or '') != want_own:
        kw['own'] = want_own
    target_say = target.get('say_as') or ''
    if (w.get('say_as') or '') != target_say:
        kw['say_as'] = target_say
    target_pause = target.get('pause_before') if x.get('kind') != 'pause' else target.get('secs')
    cur_pause = w.get('pause_before') if x.get('kind') != 'pause' else w.get('secs')
    if cur_pause != target_pause:
        kw['pause'] = target_pause if target_pause is not None else ''
    target_take = target.get('take')
    if target_take is not None and w.get('take') != target_take and 'own' not in kw:
        kw['take_no'] = target_take
    if kw:
        script.word(project, item, d, line_id, by=by, **kw)
    if target_take is not None:
        w2 = script.wording(project, item, d).get(str(line_id)) or {}
        if w2.get('take') != target_take:
            script.word(project, item, d, line_id, take_no=target_take, by=by)
    if x.get('kind') == 'cut' or script.changed(x):
        if (v.get('verdict') or None) != (verdict or None):
            try:
                script.record(project, item, d, line_id=line_id, verdict=verdict, by=by)
            except store.RetakeError:
                if verdict and words:
                    script.word(project, item, d, line_id, own=words, by=by)
    elif verdict and words:
        script.word(project, item, d, line_id, own=words, by=by)


def back(project: dict, item: str, d: dict, line_id, undo: bool = True, by: str = '') -> bool:
    """Step one action back (undo) or forward (redo) on this line, language and item. False when there is none."""
    x = script.line_of(d, line_id)
    if not x:
        raise store.RetakeError('That line is no longer there. Reload the page.')
    key = script.wording_key(item, d)
    with store.locked(file(project)):
        items = load(project)
        st = (items.get(key) or {}).get(str(line_id))
        take, give = ('done', 'undone') if undo else ('undone', 'done')
        if not st or not st.get(take):
            return False
        entry = st[take][-1]
        _apply(project, item, d, x, entry['before'] if undo else entry['after'], by)
        st[give].append(st[take].pop())
        _save(project, items)
    return True

"""A sound with a script to read along: NAME.mp3 and NAME.script.json.

The json: {"title", "lang", "scenes": [{"id","name","t"}], "lines": [{"id","t0","t1","kind": "say"|"sound"|"pause"|"cut",
"text", "parts": [["=","same"],["-","old"],["+","new"]], "why", "scene", "speaker"}]}. `parts` only on changed lines;
a "cut" line has t0 where it would have been. The reviewer's taps on the changes go to <project>/verdicts.json.
"""
from __future__ import annotations

import hashlib
import json
import os

from . import store

SUFFIX = '.script.json'
VERDICTS = ('good', 'old')


def path(project: dict, version: dict) -> str:
    return os.path.join(project['folder'], os.path.splitext(version['file'])[0] + SUFFIX)


def load(project: dict, version: dict) -> dict | None:
    d = store.jload(path(project, version), None)
    return d if isinstance(d, dict) and isinstance(d.get('lines'), list) else None


def changed(line: dict) -> bool:
    return line.get('kind') == 'cut' or bool(line.get('parts'))


def sig(line: dict) -> str:
    """What was judged: a tap stays with a line only while its words are the same."""
    return hashlib.sha1(json.dumps([line.get('kind'), line.get('text'), line.get('parts')], ensure_ascii=False).encode()).hexdigest()[:16]


def line_of(d: dict, line_id) -> dict | None:
    return next((x for x in d['lines'] if str(x.get('id')) == str(line_id)), None)


def line_at(d: dict, t: float) -> dict | None:
    return next((x for x in reversed(d['lines']) if x.get('kind') != 'cut' and x.get('t0') is not None and x['t0'] <= t + 1e-3), None)


def file(project: dict) -> str:
    return os.path.join(project['folder'], 'verdicts.json')


def everything(project: dict) -> dict:
    return store.jload(file(project), {}).get('items', {})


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
    with store.locked(file(project)):
        items = everything(project)
        if iid not in items:
            return False
        for r in items[iid].values():
            r['taken'] = r['taken'] or store.now_iso()
        _save(project, items)
    return True

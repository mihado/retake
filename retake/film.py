"""What a film says about itself: shots, lines and named moments, from the json published beside each version.

`<video>_v3.film.json` (and `.film.en.json`) sits next to `<video>_v3.mp4`: {shots:[[start,name]], lines:[[a,b]],
texts:[...], asides:[[a,b,text]], at:{name:seconds}}. A note written on one version is found on another by the
MOMENT, not the second: the same shot by name, then the same time after the nearest mark both versions share.
"""
from __future__ import annotations

import json
import os
import re

LANGS = {'vi': '.film.json', 'en': '.film.en.json'}


def path(project: dict, version: dict, lang: str = 'vi') -> str:
    return os.path.join(project['folder'], os.path.splitext(version['file'])[0] + LANGS[lang])


def load(project: dict, version: dict, lang: str = 'vi') -> dict | None:
    try:
        with open(path(project, version, lang), encoding='utf-8') as fh:
            d = json.load(fh)
        lines = sorted(list(zip(d.get('lines') or [], d.get('texts') or [])) +
                       [([a, b], x) for a, b, x in d.get('asides') or []])
        return {'shots': [[float(t), str(n)] for t, n in d['shots']], 'lines': [a for a, _ in lines],
                'texts': [x for _, x in lines], 'at': d.get('at') or {}}
    except (OSError, ValueError, KeyError, TypeError):
        return None


def nice(name: str) -> str:
    return re.sub(r'^\d+ ', '', name)


def moment(project: dict, version: dict, t: float, lang: str) -> dict:
    """The shot's name and her line at t, to save with a note."""
    code = 'en' if lang == 'eng' else 'vi'
    d = load(project, version, code) or load(project, version)
    if not d:
        return {}
    shot = next((n for s, n in reversed(d['shots']) if s <= t + 1e-3), None)
    line = next((x for (a, b), x in zip(d['lines'], d['texts']) if a <= t <= b + 0.3), None)
    return {k: v for k, v in (('shot', shot and nice(shot)), ('line', line)) if v}


def _shots(d: dict) -> dict:
    """{(name, nth time it appears): (start, end)}"""
    out, seen = {}, {}
    for i, (start, name) in enumerate(d['shots']):
        seen[name] = seen.get(name, 0) + 1
        end = d['shots'][i + 1][0] if i + 1 < len(d['shots']) else 1e9
        out[(nice(name), seen[name])] = (start, end)
    return out


def segments(a: dict, b: dict) -> list:
    """[[a0, a1, b0, b1]]: a time in [a0, a1) of film a is b0 + (t - a0) in film b, and never reaches b1."""
    sa, sb, out = _shots(a), _shots(b), []
    la = {x: ab for ab, x in zip(a['lines'], a['texts'])}
    lb = {x: ab for ab, x in zip(b['lines'], b['texts'])}
    marks = [(a['at'][k], b['at'][k]) for k in a['at'] if k in b['at']
             and isinstance(a['at'][k], (int, float)) and isinstance(b['at'][k], (int, float))]
    marks += [(la[x][i], lb[x][i]) for x in la if x in lb for i in (0, 1)]
    for key, (a0, a1) in sa.items():
        if key not in sb:
            continue
        b0, b1 = sb[key]
        pts = [(a0, b0)]
        for x, y in sorted(marks):
            if pts[-1][0] < x < a1 and pts[-1][1] < y < b1:
                pts.append((x, y))
        pts.append((a1, b1))
        out += [[p[0], q[0], p[1], q[1]] for p, q in zip(pts, pts[1:])]
    return sorted(out)


def map_time(segs: list, t: float, frame: float = 1 / 30) -> float | None:
    for a0, a1, b0, b1 in segs:
        if a0 - 1e-3 <= t < a1 - 1e-3:
            return round(b0 + max(0.0, min(t - a0, b1 - b0 - frame)), 4)
    return None

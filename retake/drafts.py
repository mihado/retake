"""What the reviewer has queued and not sent: "Add to queue", like a pending review.

It lives outside the project folder, in <RETAKE_HOME>/drafts/<project>.json, where no agent or watcher reads: nothing
here can be acted on by accident. Each entry is one write the page asked for; the page shows them on top of the real
data (to their author only), and "Send" replays them all with one time and one round number.
"""
from __future__ import annotations

import copy
import os

from . import store, script

WRITES = ('note', 'reply', 'status', 'verdict', 'wording', 'answer', 'choose', 'discard')


def path(project: dict) -> str:
    return os.path.join(store.HOME, 'drafts', f'{project["id"]}.json')


def everything(project: dict) -> list:
    return store.cached_json(path(project), {}).get('items', [])


def mine(project: dict, by: str) -> list:
    return [x for x in everything(project) if x['by'] == by]


def changed_at(project: dict) -> float:
    try:
        return os.path.getmtime(path(project))
    except OSError:
        return 0


def count(project: dict) -> int:
    return len(everything(project))


def _edit(project: dict, change):
    os.makedirs(os.path.dirname(path(project)), exist_ok=True)
    with store.locked(path(project)):
        data = store.jload(path(project), {})
        data.setdefault('items', [])
        out = change(data)
        store.jsave(path(project), data)
    return out


def _target(x: dict):
    """A later tap on the same thing replaces the earlier one; notes and replies are each their own."""
    b = x['body']
    if x['kind'] == 'wording':
        return x['kind'], x['item'], str(b.get('line')), b.get('script_lang') == 'en'
    if x['kind'] == 'verdict':
        return x['kind'], x['item'], str(b.get('line'))
    if x['kind'] == 'answer':
        return x['kind'], x['item']
    if x['kind'] == 'choose':
        return x['kind'], x['item'], b.get('note'), b.get('reply')
    if x['kind'] in ('status', 'discard'):
        return x['kind'], x['item'], b.get('note')
    return None


def add(project: dict, kind: str, item: str, body: dict, by: str) -> dict:
    if kind not in WRITES or not by:
        raise store.RetakeError('Missing author name.' if not by else 'Unknown action.')

    def change(data):
        if len(data['items']) >= 500:
            raise store.RetakeError('Too much is waiting. Send it first.')
        new = {'kind': kind, 'item': item, 'by': by[:60], 'at': store.now_iso(), 'body': body}
        key = _target(new)
        old = key and next((x for x in data['items'] if x['by'] == new['by'] and _target(x) == key), None)
        if old:
            if kind != 'wording':
                old['body'] = body
            else:      # words the newer write would push out of the queue go along with it
                prior = old['body']
                lost = [prior[k] for k in ('keep', 'own') if prior.get(k) and k in body and body[k] != prior[k]]
                old['body'] = prior | body | ({'kept': (prior.get('kept', []) + lost)[-20:]} if lost else {})
            old['at'] = new['at']
            return old
        data['seq'] = int(data.get('seq') or 0) + 1
        new['id'] = data['seq']
        data['items'].append(new)
        return new
    return _edit(project, change)


def revise(project: dict, qid: int, by: str, *, body: dict | None = None) -> None:
    """Change what is waiting, or (body None) take it back."""
    def change(data):
        x = next((x for x in data['items'] if x['id'] == qid and x['by'] == by), None)
        if not x:
            raise store.RetakeError('That is no longer waiting. Reload the page.')
        if body is None:
            data['items'].remove(x)
        else:
            x['body'].update(body)
    _edit(project, change)


def remove(project: dict, ids: set) -> None:
    _edit(project, lambda data: data.update(items=[x for x in data['items'] if x['id'] not in ids]))


# ---------------------------------------------------------------- what the author sees on top of the real data
def notes(project: dict, vid: str, by: str, real: list, line_of) -> list:
    """`line_of(body)` -> (version, fps, the words or shot title) for a queued note."""
    out = copy.deepcopy(real)
    for x in mine(project, by):
        if x['item'] != vid:
            continue
        b = x['body']
        if x['kind'] == 'note':
            version, fps, words = line_of(b)
            t = max(0.0, float(b.get('t') or 0))
            t2 = float(b['t2']) if b.get('t2') is not None and float(b['t2']) > t else None
            out.append({'id': -x['id'], 'version': version, 't': t, 't2': t2, 'frame': store.frame_of(t, fps),
                        'frame2': store.frame_of(t2, fps) if t2 is not None else None, 'text': b.get('text') or '', 'author': by,
                        'created': x['at'], 'pin': b.get('pin'), 'drawing': store._clean_shapes(b.get('drawing')), 'status': 'open',
                        'fixed_in': None, 'replies': [], 'image': None, 'mine': True, 'queued': True,
                        **({'line_id': b['line_id']} if b.get('line_id') is not None else {}),
                        **({'lang': b['lang']} if b.get('lang') else {}),
                        **({'shot': b['shot']} if b.get('shot') is not None else {}), **({'line': words} if words else {})})
            continue
        if x['kind'] == 'discard':
            for n in out:
                if (n['id'] == b.get('note')) if b.get('note') is not None else n['status'] != 'approved':
                    n.update(status='discarded', discarded={'why': b.get('why') or '', 'at': x['at'], 'by': by}, queued_status=True)
            continue
        n = next((n for n in out if n['id'] == b.get('note')), None)
        if not n:
            continue
        if x['kind'] == 'reply':
            n.setdefault('replies', []).append({'author': by, 'text': b.get('text') or '', 'at': x['at'], 'kind': 'person', 'queued': -x['id']})
        elif x['kind'] == 'status':
            n['status'] = b.get('status') or n['status']
            n['queued_status'] = True
        elif x['kind'] == 'choose':
            i = int(b.get('reply') or 0)
            if 0 <= i < len(n.get('replies') or []):
                n['replies'][i] = n['replies'][i] | {'chosen': b.get('choice'), 'queued_choice': True}
    return out


def verdicts(project: dict, vid: str, by: str, real: dict) -> dict:
    out = dict(real)
    for x in mine(project, by):
        if x['kind'] == 'verdict' and x['item'] == vid:
            out[str(x['body'].get('line'))] = {'verdict': x['body'].get('verdict'), 'at': x['at'], 'by': by, 'taken': None, 'queued': True}
    return out


def wording(project: dict, vid: str, by: str, d: dict, real: dict) -> dict:
    out = copy.deepcopy(real)
    for x in mine(project, by):
        if x['kind'] != 'wording' or x['item'] != vid:
            continue
        b, key = x['body'], str(x['body'].get('line'))
        if (b.get('script_lang') == 'en') != bool(d.get('translation')):
            continue
        line = next((y for y in d['lines'] if str(y.get('id')) == key), None)
        if not line:
            continue
        r = out.setdefault(key, {'own': '', 'take': script.own_take(line)})
        r.setdefault('take', script.own_take(line))
        if b.get('own') is not None:
            own = ' '.join(str(b['own']).split())[:600]
            r['own'] = '' if own == (line.get('text') or '') else own
            r['take'] = 0 if r['own'] else script.own_take(line)
        if b.get('take') is not None:
            r['take'] = int(b['take'])
        if b.get('say_as') is not None:
            r['say_as'], r['own'] = ' '.join(str(b['say_as']).split())[:600], ''
        tried = b.get('kept', []) + ([b['keep']] if b.get('keep') else [])
        if tried:
            r['earlier'] = r.get('earlier', []) + [w for w in tried if w not in r.get('earlier', [])]
        if b.get('pause') is not None:
            name = 'secs' if line.get('kind') == 'pause' else 'pause_before'
            if b['pause'] == '':
                r.pop(name, None)
            else:
                r[name] = float(b['pause'])
            r['paused_at'] = x['at']
        r['queued'] = True
    script.one_pause(out, d)
    return out


def answers(project: dict, by: str) -> dict:
    return {x['item']: {'choice': x['body'].get('choice'), 'at': x['at'], 'by': by, 'taken': None, 'queued': True}
            for x in mine(project, by) if x['kind'] == 'answer'}


def chosen(project: dict, by: str) -> set:
    """(item, note, reply) with a tap waiting: no longer asked of this reviewer."""
    return {(x['item'], x['body'].get('note'), x['body'].get('reply')) for x in mine(project, by) if x['kind'] == 'choose'}


def discarded(project: dict, by: str) -> dict:
    """Items whose discard is waiting."""
    return {x['item']: {'why': x['body'].get('why') or '', 'at': x['at'], 'queued': True}
            for x in mine(project, by) if x['kind'] == 'discard' and x['body'].get('note') is None}


def summary(x: dict, title: str) -> dict:
    """One line of the list of what waits."""
    b, kind = x['body'], x['kind']
    where = b['shown'] if b.get('shown') else '' if b.get('scene') and b.get('line_id') else f'shot {b["shot"]}' if b.get('shot') is not None else f'line {b.get("line_id") or b.get("line")}' if b.get('line_id') or b.get('line') else ''
    text = {'note': b.get('text'), 'reply': b.get('text'), 'status': b.get('status'), 'answer': b.get('choice'), 'choose': b.get('choice'),
            'verdict': {'good': 'good', 'old': 'keep the old'}.get(b.get('verdict'), 'no verdict'),
            'discard': b.get('why'), 'wording': b.get('own') or b.get('say_as') or b.get('keep') or (f'pause {b["pause"]} s' if b.get('pause') not in (None, '') else 'as the script has it')}[kind]
    return {'id': x['id'], 'kind': kind, 'item': x['item'], 'title': title, 'at': x['at'], 'where': where, 'text': str(text or ''),
            'note': b.get('note') if b.get('note') is not None else (-x['id'] if kind == 'note' else None),
            'editable': kind in ('note', 'reply', 'discard') or (kind == 'wording' and bool(b.get('own'))),
            'tried': kind == 'wording' and bool(b.get('keep')) and not (b.get('own') or b.get('say_as')) and b.get('pause') in (None, '')}


# ---------------------------------------------------------------- sending: one time, one number
def rounds_path(project: dict) -> str:
    return os.path.join(project['folder'], 'rounds.json')


def rounds(project: dict) -> list:
    return store.cached_json(rounds_path(project), {}).get('rounds', [])


def send(project: dict, by: str, apply, title, pick=None) -> dict:
    """`apply(entry, round)` does one write for real. What can't be done any more is left out and said."""
    with store.locked(rounds_path(project)):
        waiting = [x for x in mine(project, by) if pick is None or pick(x)]
        if not waiting:
            raise store.RetakeError('Nothing is waiting.')
        data = store.jload(rounds_path(project), {})
        n = len(data.get('rounds', [])) + 1
        entries, failed, done = [], [], set()
        for x in waiting:
            line = summary(x, title(x['item']))
            try:
                made = apply(x, n)
            except (store.RetakeError, OSError) as e:      # it stays waiting
                failed.append(line | {'why': str(getattr(e, 'strerror', None) or e)})
                continue
            if made is not None:
                line['note'] = made
            entries.append(line)
            done.add(x['id'])
        remove(project, done)
        data.setdefault('rounds', []).append({'n': n, 'at': store.now_iso(), 'by': by, 'items': entries})
        store.jsave(rounds_path(project), {'_readme': 'What the reviewer sent together. Everything in a round was also done as usual.', **data})
    return {'round': n, 'sent': len(entries), 'failed': failed}

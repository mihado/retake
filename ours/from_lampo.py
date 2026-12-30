"""Bring the notes written in Lampo into Retake. Only reads Lampo. Safe to run again: each comes over once.

On ollamaus:  python3 from_lampo.py <folder with retake/> <Lampo's review folder> <Retake's project folder>
"""
import glob
import json
import os
import subprocess
import sys

app, lampo, folder = sys.argv[1:4]
sys.path.insert(0, app)
from retake import film, store  # noqa: E402

project = {'id': 'night-one', 'folder': os.path.realpath(folder), 'title': 'Night one'}
vid = 'night1'
video = store.get_video(project, vid)
with open(os.path.join(lampo, 'review.json'), encoding='utf-8') as fh:
    review = json.load(fh)
width, height = review.get('width') or 1280, review.get('height') or 720
unit = lambda x, y: [round(x / width, 4), round(y / height, 4)]


def shapes(drawing):
    for s in drawing or []:
        color = s.get('color') or '#FF4D3A'
        if s['type'] == 'arrow':
            yield {'type': 'arrow', 'color': color, 'a': unit(s['x1'], s['y1']), 'b': unit(s['x2'], s['y2'])}
        elif s['type'] in ('box', 'rect'):
            yield {'type': 'box', 'color': color, 'a': unit(s['x'], s['y']), 'b': unit(s['x'] + s['w'], s['y'] + s['h'])}
        elif s.get('points'):
            yield {'type': 'pen', 'color': color, 'pts': [unit(*(p if isinstance(p, list) else (p['x'], p['y']))) for p in s['points']]}
        else:
            raise SystemExit(f'A drawing I cannot bring over, nothing was changed: {s}')


trash = os.path.join(project['folder'], 'review', '_deleted', f'{vid}.jsonl')
taken_back = set()
if os.path.isfile(trash):
    with open(trash, encoding='utf-8') as fh:
        taken_back = {json.loads(line).get('lampo') for line in fh}
comments = sorted(review['comments'], key=lambda c: (c['created'], c['id']))
drawings = {c['id']: list(shapes(c.get('drawing'))) for c in comments}
STATUS = {'open': 'open', 'fixed': 'fixed', 'verified': 'approved', 'wontfix': 'open'}
new, changed = 0, []
with store.editing_notes(project, vid, video) as data:
    have = {n.get('lampo'): n for n in data['notes']}
    for c in comments:
        if c['id'] in have:
            if have[c['id']].get('lampo_text') != c['text']:
                changed.append(c['id'])
            continue
        if c['id'] in taken_back:
            continue
        nid = max([n.get('id', 0) for n in data['notes']] + [int(data.get('last_id') or 0)]) + 1
        data['last_id'] = nid
        ver = store.version_of(video, c['v'])
        fps = ver['fps']
        span = c.get('range') or {}
        t = float(c['t'])
        t2 = round((span['out'] + 0.5) / fps, 6) if span.get('out') else None
        note = {'id': nid, 'version': c['v'], 't': t, 't2': t2, 'frame': c['frame'], 'frame2': span.get('out'),
                'text': c['text'], 'author': c['author'].removeprefix('guest:'), 'created': c['created'], 'pin': None,
                'drawing': store._clean_shapes(drawings[c['id']]), 'status': STATUS.get(c['status'], 'open'),
                'fixed_in': c.get('fixed_in') or c.get('fixed_v'), 'image': None,
                'replies': [{'author': str(r.get('by') or 'Anya').removeprefix('guest:'), 'text': r.get('text') or '',
                             'at': r.get('at') or r.get('created'), 'kind': 'agent'} for r in c.get('replies') or [] if r.get('text')],
                'lampo': c['id'], 'lampo_text': c['text'], **film.moment(project, ver, (c['frame'] + 0.5) / fps, 'vie')}
        shot = (c.get('shots') or {}).get('marked')
        if shot:
            rel = store.image_rel(vid, nid)
            os.makedirs(os.path.join(project['folder'], os.path.dirname(rel)), exist_ok=True)
            subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', os.path.join(lampo, shot), '-q:v', '3',
                            os.path.join(project['folder'], rel)], check=True)
            note['image'] = rel
        data['notes'].append(note)
        new += 1
    data['notes'].sort(key=lambda n: (n.get('t') or 0, n.get('id')))
print(f'{new} brought over; Lampo has {len(comments)}.' + (f' Reworded in Lampo since (not copied): {changed}' if changed else ''))

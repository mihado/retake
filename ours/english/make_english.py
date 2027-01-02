"""Build private Retake views from explicitly reviewed excerpts of the English draft.

Usage: python3 ours/english/make_english.py OUT_DIR REPORT.md

Edit english-pairs.txt beside this file to correct a pairing. Each line is:
  part  physical-line-in-ep01-script-en.md  Vietnamese-id[:units] [!]...
A trailing ! marks English that differs from the current Vietnamese (shown as "English is older").
Only excerpts of the English source are emitted; anything not paired is "no English yet".
"""
import json
import os
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import env as cfg  # noqa: E402

WORK = Path(cfg.repo()).parent
STORY = WORK / 'samu.cortex/content/spirited-wanderer'
SOURCE = 'content/spirited-wanderer/ep01-script-en.md'
HERE = Path(__file__).resolve().parent


def git(*args):
    return subprocess.check_output(['git', '-C', str(WORK / 'samu.cortex'), *args], text=True).strip()


def source_rows(text):
    return {m[2]: re.sub(r'^\*\*[^*]+:\*\*\s*', '', m[1]).strip()
            for s in text.splitlines()
            if (m := re.match(r'^(.*?)\s+\^(p[1-9]-\d+[a-z]*)$', s.removeprefix('<!-- cut: ').removesuffix(' -->')))}


english_rev = git('log', '-1', '--format=%H', '--', SOURCE)
english = (STORY / 'ep01-script-en.md').read_text().splitlines()
current = source_rows((STORY / 'ep01-script.md').read_text())
first = source_rows(git('show', 'fcebaf3:content/spirited-wanderer/ep01-script.md'))
history = json.loads((STORY / 'ep01-script.lines.json').read_text())['lines']


def units(source_line):
    text = re.sub(r'^\*\*[^*]+:\*\*\s*', '', english[source_line - 1])
    if text.startswith('['):
        return [text]
    return [m[0] for m in re.finditer(r'\[[^\]]+\]|(?:[^\[\n]+?)(?:[.!?]["”]?(?=\s+|$)|(?=\s*\[|$))', text) if m[0].strip()]


if len(sys.argv) > 1 and sys.argv[1] == 'units':
    for i in range(int(sys.argv[2]), int(sys.argv[3]) + 1):
        if english[i - 1]:
            print(i, ' '.join(f'{k}={s.strip()}' for k, s in enumerate(units(i), 1)))
    sys.exit()


def display(text):
    return re.sub(r'^\[(.*)\]$', r'\1', text.strip()).replace('*', '')


def normal(text):
    return re.sub(r'\s+', ' ', display(text)).strip()


out = Path(sys.argv[1])
out.mkdir(exist_ok=True)
pairs = {}
used = set()
for row in (HERE / 'english-pairs.txt').read_text().splitlines():
    if not row or row.startswith('#'):
        continue
    part, physical, *entries = row.split()
    physical = int(physical)
    part_start = next(i for i, s in enumerate(english, 1) if s.startswith(f'### {part} ·'))
    part_end = next((i for i, s in enumerate(english, 1) if i > part_start and s.startswith(('### ', '## '))), len(english) + 1)
    assert part_start < physical < part_end, row
    chunks = units(physical)
    for entry in entries:
        name, _, selection = entry.partition(':')
        force_old = name.endswith('!')
        key = f'p{part}-{name.rstrip("!")}'
        if selection:
            start, _, stop = selection.partition('-')
            start, stop = int(start), int(stop or start)
        else:
            start, stop = 1, len(chunks)
        assert 1 <= start <= stop <= len(chunks), (row, chunks, selection)
        assert key in current and key not in pairs, key
        assert not any((physical, k) in used for k in range(start, stop + 1)), row
        used.update((physical, k) for k in range(start, stop + 1))
        pairs[key] = (physical, display(''.join(chunks[start - 1:stop])), force_old)

report = ['# Retake: English missing or older', '',
          f'English source: `ep01-script-en.md` at `{english_rev[:7]}`. Only manually verified excerpts '
          'are paired. Unassigned English paragraphs may contain a related passage but were not used as a line translation.', '',
          '“Vietnamese now” comes from `ep01-script.md`. Cut lines are included because the part view still lists them.', '']
counts = Counter()
for part in range(1, 10):
    item = f'script-part-{part}'
    rows = json.loads((Path(cfg.review()) / f'{item}.script.json').read_text())['lines']
    source_rows_ = {p: v for p, v in current.items() if p.startswith(f'p{part}-')}
    live = {x['id']: x for x in rows}
    view = {}
    report += [f'## Part {part}', '']
    for key, vi in source_rows_.items():
        x = live.get(key, {})
        vi_live = x.get('text', normal(vi))
        en = None
        if key in pairs:
            lineno, en, force_old = pairs[key]
            evidence = []
            if force_old:
                evidence.append('the English draft differs in content or wording')
            if any(normal(h['was']) != normal(vi) for h in history.get(key, {}).get('history', []) if h.get('was')):
                evidence.append('a later Vietnamese wording is in ep01-script.lines.json')
            elif key in first and normal(first[key]) != normal(vi):
                evidence.append('the named Vietnamese line changed after the English draft (git)')
            elif any(k != '=' for k, _ in x.get('parts', [])):
                evidence.append('the published Vietnamese view records a later edit')
            reason = '; '.join(evidence)
            view[key] = {'vi': normal(vi), 'en': en, 'source_line': lineno}
            if evidence:
                view[key].update(older=True, why=reason)
            if normal(vi_live) != normal(vi):
                reason = (reason + '; ' if reason else '') + 'the published Vietnamese wording differs from the source'
            if not reason:
                counts['current'] += 1
                continue
            counts['older'] += 1
        else:
            reason = 'no certain one-to-one match in the English draft'
            counts['missing'] += 1
        report += [f'- **{key}** — {"English is older" if en else "no English yet"}: {reason}.',
                   f'  - Vietnamese now: {vi}',
                   f'  - English: {en if en else "—"}' + (f' (source line {lineno})' if en else '')]
    # Keep only overlays, never an extra copy of the script or an independently numbered translation.
    (out / f'{item}.json').write_text(json.dumps({
        '_readme': 'Edit a pair by its Vietnamese line ID. vi is the Vietnamese wording this English was reviewed against; '
                   'changing the script will flag a mismatch. en must be an excerpt of the English source. '
                   'Remove older only after checking it against the current Vietnamese.',
        'source': f'{SOURCE}@{english_rev}', 'lines': view,
    }, ensure_ascii=False, indent=2) + '\n')
Path(sys.argv[2]).write_text('\n'.join(report) + '\n')
print(dict(counts))

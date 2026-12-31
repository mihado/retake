#!/usr/bin/env python3
"""Put the reviewer's waiting answers into the source script, and say what was done.

    python3 ours/apply.py [--dry-run] [--who Minh]

Reads Retake's wording.json and verdicts.json (the script parts), writes words with spirited-wanderer/tools/script.py,
makes the views again into the review folder, and marks what it did as taken. An answer is only applied while its line
still says what the reviewer was looking at; the rest is listed and left alone. Nothing the reviewer did goes unsaid:
every record not yet acted on is in the output, and is marked as taken only when nothing in it is left.
"""
import argparse, datetime, importlib.util, json, os, re, shutil, subprocess, sys

HOME = os.path.expanduser('~/Work/samu')
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from retake import filmmap, script, store      # noqa: E402


# the reviewer's spelling for the voice, not words: kept in the script's `say_as`, never written into its text
FOR_THE_VOICE = {'p2-041', 'p2-076a', 'p2-079'}


def main(argv=None):
    a = argparse.ArgumentParser()
    a.add_argument('--dry-run', action='store_true')
    a.add_argument('--who', default='Minh')
    a.add_argument('--project', default=HOME + '/_scratch/retake/project')
    a.add_argument('--tools', default=HOME + '/spirited-wanderer/tools/script.py')
    a.add_argument('--script')
    a.add_argument('--out', default=HOME + '/_scratch/review')
    a = a.parse_args(argv)
    spec = importlib.util.spec_from_file_location('source_script', a.tools)
    S = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(S)
    md = a.script or os.path.join(S.STORY, 'ep01-script.md')
    project = {'id': 'x', 'folder': a.project}
    lines = lambda: {x['id']: x for k, v in S.views(md).items() if k.startswith('script-part-') for x in v['lines']}
    backed = []

    def back_up():
        if not backed:
            to = os.path.join(a.project, '..', 'backup', 'apply-' + datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f'))
            os.makedirs(to)
            for f in (md, S.side(md), script.wording_file(project), script.file(project)):
                if os.path.isfile(f):
                    shutil.copy2(f, to)
            backed.append(os.path.normpath(to))

    def put(i, words):
        if not a.dry_run:
            back_up()
            S.set_words(md, i, words, a.who)

    def uncut(i):
        if a.dry_run:
            return
        back_up()
        rows = open(md, encoding='utf-8').read().split('\n')
        x = next(x for x in S.parse('\n'.join(rows))[0] if x['id'] == i)
        rows[x['row']] = rows[x['row']].strip().removeprefix('<!-- cut: ').removesuffix(' -->')
        S.write(md, '\n'.join(rows))

    def voiced(i, **how):
        if not a.dry_run:
            back_up()
            S.voice_set(md, i, a.who, **how)

    def waiting(r):      # not acted on, or written to again since
        return not r.get('taken') or str(r.get('at') or '') > r['taken']

    def done(path, read, save, item, key):
        if a.dry_run:
            return
        back_up()
        with store.locked(path):
            items = read(project)
            items[item][key]['taken'] = store.now_iso()
            save(project, items)

    changed, left = 0, []
    # first, one spot, one pause: a silence saved before a line goes onto the pause line before it, or gives way to it
    folded = set()
    for item, recs in script.all_wording(project).items():
        if not re.fullmatch(r'script-part-\d+', item):
            continue
        part = S.views(md).get(f'{item}.script.json')
        if not part:
            continue
        for i, p, secs, won in script.one_pause(recs, part):
            folded |= {(item, i), (item, p)} if won else {(item, i)}
            print(f'{i}: {secs} s saved before it ' + (f'is the newest for this spot: it goes on the pause line {p}' if won else f'is older than the pause set on {p}: dropped'))
        if not a.dry_run:
            back_up()
            with store.locked(script.wording_file(project)):
                items = script.all_wording(project)
                script.one_pause(items[item], part)
                script._save_wording(project, items)
    # saved words, tried words, how to say them, pauses
    for item, recs in script.all_wording(project).items():
        if a.dry_run and item.startswith('script-part-') and f'{item}.script.json' in S.views(md):
            script.one_pause(recs, S.views(md)[f'{item}.script.json'])
        for i, r in recs.items():
            if not waiting(r):
                continue
            own, said, pause, secs = r.get('own') or '', r.get('say_as') or '', r.get('pause_before'), r.get('secs')
            tried, norm = r.get('earlier') or [], lambda t: ' '.join(t.split())
            holds = '; '.join(f'{k} {json.dumps(r[k], ensure_ascii=False)}' for k in ('own', 'say_as', 'pause_before', 'secs', 'take', 'earlier') if r.get(k) not in (None, '', 0, []))
            if item.startswith('en:') or r.get('lang') == 'en':
                left.append(f'{i}: English wording, kept for English only: {holds}')
                continue
            if not re.fullmatch(r'script-part-\d+', item):
                left.append(f'{item} {i}: on an old board page, not applied here: {holds}')
                continue
            x = lines().get(i)
            if not x:
                left.append(f'{i}: no longer in the script, with {holds or "nothing written"}')
                continue
            stale = r['sig'] != script.sig(x)
            kept, did = len(left), int((item, i) in folded)

            def leave(why):
                left.append(f'{i}: {why}')

            if own and norm(own) == norm(x.get('say_as') or ''):
                print(f'{i}: the script already says it that way: "{own}" is for the voice, "{x["text"]}" stays')
                did += 1
            elif own and i in FOR_THE_VOICE:
                leave(f'"{own}" is a spelling for the voice: put it into say_as. The words stay "{x["text"]}"')
            elif own and norm(own) == x['text']:
                print(f'{i}: the script already says it')
                did += 1
            elif own and stale:
                leave(f'saved "{own}", but the line has changed since: "{x["text"]}"')
            elif own:
                print(f'{i}\n  was: {x["text"]}\n  now: {own}')
                put(i, own)
                changed += 1
                did += 1
            now = norm(own) if own and not stale else x['text']
            if secs is not None:
                if x['kind'] == 'pause' and secs == x.get('secs'):
                    print(f'{i}: the script already has {secs} s')
                    did += 1
                elif x['kind'] == 'pause':
                    print(f'{i}: pause {secs} s')
                    put(i, f'nghỉ {float(secs):g} giây'.replace('.', ','))
                    changed += 1
                    did += 1
                else:
                    leave(f'a pause of {secs} s is saved on a line that is no pause')
            if said:
                if said == x.get('say_as'):
                    print(f'{i}: the script already says it that way')
                    did += 1
                elif own:
                    leave(f'say it as "{said}" was written for the words before "{own}"')
                elif stale:
                    leave(f'say it as "{said}", but the line has changed since: "{x["text"]}"')
                else:
                    print(f'{i}: say it as "{said}"')
                    voiced(i, say_as=said)
                    changed += 1
                    did += 1
            if pause is not None:      # no pause line stands before it: one is written
                print(f'{i}: a pause of {pause} s before it')
                try:
                    if not a.dry_run:
                        back_up()
                        at = S.pause_before(md, i, pause, a.who)
                        with store.locked(script.wording_file(project)):
                            items = script.all_wording(project)
                            items[item][i].pop('pause_before', None)      # it lives on the pause line now
                            script._save_wording(project, items)
                        print(f'  written as {at}')
                    changed += 1
                    did += 1
                except S.Wrong as e:
                    leave(f'a pause of {pause} s before it: {e}')
            if r.get('take') and r['take'] != x.get('take'):
                leave(f'take {r["take"]} was chosen: write "take": {r["take"]} beside the line in the .lines.json; the page keeps it too')
            others = [w for w in tried if norm(w) not in (now, norm(own))]
            if others and not own:
                for w in others:
                    leave(f'heard, not chosen: "{w}" (the script says "{now}")')
            elif others:
                for w in others:
                    print(f'  {i}, also tried: "{w}"')
            elif tried and not did:
                print(f'{i}: the script already says what was tried')
                did += 1
            if len(left) == kept:
                if not did:
                    leave('a record with nothing to apply' + (f' (the script still has: say it as "{x["say_as"]}")' if x.get('say_as') else '')
                          )
                else:
                    done(script.wording_file(project), script.all_wording, script._save_wording, item, i)
    # good / keep the old
    for item, recs in script.everything(project).items():
        for i, r in recs.items():
            if not waiting(r) or not r.get('verdict'):
                continue
            if not item.startswith('script-part-'):
                left.append(f'{item} {i}: a "{r["verdict"]}" on an old board page, not applied here')
                continue
            x = lines().get(i)
            if not x:
                left.append(f'{i}: no longer in the script')
                continue
            was = (x.get('earlier') or [{}])[-1].get('was')
            forms = [x, {k: v for k, v in x.items() if k not in ('parts', 'why')}, filmmap._as_change(x, {})]
            seen = next((f for f in forms if script.sig(f) == r['sig']), None)
            if not seen:
                left.append(f'{i}: a "{r["verdict"]}" on words that have changed since')
                continue
            old = script.spoken(seen, 'old')[0] if seen.get('parts') else was
            if r['verdict'] == 'good':
                print(f'{i}: good')
            elif x['kind'] == 'cut':
                print(f'{i}: put back: {x["text"]}')
                uncut(i)
                changed += 1
            elif old and old != x['text']:
                print(f'{i}: keep the old\n  was: {x["text"]}\n  now: {old}')
                put(i, old)
                changed += 1
            else:
                left.append(f'{i}: keep the old, but no earlier words are known')
                continue
            done(script.file(project), script.everything, script._save, item, i)
    if changed and not a.dry_run:
        subprocess.run([sys.executable, a.tools, 'make', '--script', md, '--out', a.out], check=True)
    for x in left:
        print('left:', x)
    print(f'{changed} line{"" if changed == 1 else "s"} {"would be " if a.dry_run else ""}changed, {len(left)} left alone' + (f' · way back: {backed[0]}' if backed else ''))


if __name__ == '__main__':
    main()

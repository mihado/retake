#!/usr/bin/env python3
"""Mark saved wordings the script has taken over as acted on. Nothing written is changed or removed.

    python3 ours/absorbed.py [--voice] p2-022 p2-047 ...
--voice: it was a spelling for the voice: it moves to how the line is said, and the page shows the script's words again
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from retake import script, store      # noqa: E402

project = {'folder': os.environ.get('RETAKE_PROJECT') or os.path.expanduser('~/Work/samu/_scratch/retake/project')}
voice, ids = '--voice' in sys.argv, [a for a in sys.argv[1:] if not a.startswith('--')]
with store.locked(script.wording_file(project)):
    items = script.all_wording(project)
    for i in ids:
        r = next((rs[i] for k, rs in items.items() if k.startswith('script-part-') and i in rs), None)
        if not r:
            print(f'{i}: nothing saved')
            continue
        if voice and r.get('own'):
            r.update(say_as=r['own'], earlier=r.get('earlier', []) + [r['own']], own='', note='how to say it, not other words')
        r['taken'] = store.now_iso()
        print(f'{i}: taken' + (', for the voice' if voice else ''))
    script._save_wording(project, items)

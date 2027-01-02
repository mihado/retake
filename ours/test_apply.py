"""Nothing the reviewer saved may be left out silently. Needs the source script tool (--tools, or its usual place).

    python3 -m unittest ours/test_apply.py
"""
import contextlib
import io
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..')]
import apply      # noqa: E402
from retake import script      # noqa: E402
import env as cfg      # noqa: E402

TOOL = os.environ.get('SCRIPT_TOOL') or os.path.join(cfg.repo(), 'tools', 'script.py')
STORY = """# Made up

### 1 · One
<!-- S1 · Start -->
One. ^p1-001
Two, and three. ^p1-002
Four. ^p1-003
Five. ^p1-004
[nghỉ 1 giây] ^p1-005
Six. ^p1-006
Seven. ^p1-007
Eight. ^p1-008
"""


@unittest.skipUnless(os.path.isfile(TOOL), 'the source script tool is not here')
class Apply(unittest.TestCase):
    def test_english_wording_of_same_line_never_reaches_vietnamese_script(self):
        with tempfile.TemporaryDirectory() as tmp:
            md = Path(tmp, 'story.md')
            md.write_text(STORY, encoding='utf-8')
            project = {'folder': tmp}
            row = {'id': 'p1-001', 'kind': 'say', 'text': 'One.'}
            vi = {'lines': [row], 'lang': 'vi'}
            en = {'lines': [row], 'lang': 'en', 'translation': True}
            script.word(project, 'script-part-1', vi, row['id'], own='Keep these words.')
            script.word(project, 'script-part-1', en, row['id'], own='English draft.')
            self.assertEqual(script.wording(project, 'script-part-1', vi)[row['id']]['own'], 'Keep these words.')
            self.assertEqual(script.wording(project, 'script-part-1', en)[row['id']]['own'], 'English draft.')
            with contextlib.redirect_stdout(io.StringIO()):
                apply.main(['--project', tmp, '--script', str(md), '--tools', TOOL, '--out', tmp])
            self.assertIn('Keep these words. ^p1-001', md.read_text())
            self.assertNotIn('English draft.', md.read_text())

    def test_every_record_waiting_is_applied_or_named(self):
        tmp = tempfile.mkdtemp()      # left behind on purpose: no recursive deletes
        md = Path(tmp, 'story.md')
        md.write_text(STORY, encoding='utf-8')
        Path(tmp, 'story.lines.json').write_text(json.dumps({'title': 'T', 'parts': {'1': 'One'}, 'films': [], 'lines': {}}))
        os.mkdir(os.path.join(tmp, 'project'))
        project = {'folder': os.path.join(tmp, 'project')}
        d = {'lines': [{'id': f'p1-00{n}', 'kind': 'pause' if n == 5 else 'say', 'text': t} for n, t in
                       enumerate(['One.', 'Two, and three.', 'Four.', 'Five.', 'nghỉ 1 giây', 'Six.', 'Seven.', 'Eight.'], 1)]}
        word = lambda i, **kw: script.word(project, 'script-part-1', d, i, **kw)
        word('p1-001', own='Mine.', pause=1.5)      # words and a pause on one line
        word('p1-002', keep='Two. Three.')      # heard, never chosen
        word('p1-003', say_as='fo-wer')
        word('p1-004', take_no=2)
        word('p1-005', pause=2)
        word('p1-006', own='Chosen.')
        word('p1-006', keep='Tried after.')
        word('p1-007', keep='Seven!')      # tried, then typed into the script by hand
        md.write_text(STORY.replace('Seven. ^', 'Seven! ^'), encoding='utf-8')
        word('p1-008', own='')      # nothing in it
        script.word(project, 'old-board', d, 'p1-001', keep='Elsewhere.')
        with contextlib.redirect_stdout(io.StringIO()) as out:
            apply.main(['--project', project['folder'], '--script', str(md), '--tools', TOOL, '--out', os.path.join(tmp, 'out')])
        out = out.getvalue()
        recs = script.all_wording(project)
        for item in recs:
            for i in recs[item]:
                self.assertIn(i, out, f'{item} {i} is not mentioned')
        for words in ('Mine.', '1.5 s before it', 'Two. Three.', 'fo-wer', 'take 2', 'pause 2', 'Chosen.', 'Tried after.', 'nothing to apply', 'Elsewhere.'):
            self.assertIn(words, out)
        taken = {i for i, r in recs['script-part-1'].items() if r['taken']}
        self.assertEqual(taken, {'p1-001', 'p1-003', 'p1-005', 'p1-006', 'p1-007'})
        text, facts = md.read_text(encoding='utf-8'), json.loads(Path(tmp, 'story.lines.json').read_text())['lines']
        self.assertIn('Mine. ^p1-001', text)
        self.assertIn('[nghỉ 2 giây] ^p1-005', text)
        self.assertEqual(facts['p1-003']['say_as'], 'fo-wer')
        self.assertNotIn('pause_before', json.dumps(facts))
        self.assertRegex(text, r'\[nghỉ 1,5 giây\] \^p1-\w+\nMine\. \^p1-001')      # a silence before a line is a pause line
        # a silence before the line that follows a pause line is that pause line; the later one wins
        d['lines'] = [{'id': 'p1-005', 'kind': 'pause', 'text': 'nghỉ 2 giây', 'secs': 2.0}, {'id': 'p1-006', 'kind': 'say', 'text': 'Chosen.'}]
        items = script.all_wording(project)
        items['script-part-1']['p1-006'].update(pause_before=1.5, at='2000-01-01T00:00:00+0000', paused_at='2000-01-01T00:00:00+0000')
        script._save_wording(project, items)
        with contextlib.redirect_stdout(io.StringIO()) as out:
            apply.main(['--project', project['folder'], '--script', str(md), '--tools', TOOL, '--out', os.path.join(tmp, 'out')])
        self.assertIn('p1-006: 1.5 s saved before it is older than the pause set on p1-005: dropped', out.getvalue())
        self.assertIn('[nghỉ 2 giây] ^p1-005', md.read_text(encoding='utf-8'))
        self.assertNotIn('pause_before', script.all_wording(project)['script-part-1']['p1-006'])
        # written to again after it was taken: seen again
        items = script.all_wording(project)
        items['script-part-1']['p1-007'].update(taken='2000-01-01T00:00:00+0000', earlier=['Seven!', 'Again.'])
        script._save_wording(project, items)
        with contextlib.redirect_stdout(io.StringIO()) as out:
            apply.main(['--dry-run', '--project', project['folder'], '--script', str(md), '--tools', TOOL])
        self.assertIn('heard, not chosen: "Again."', out.getvalue())

    def test_an_emptied_own_means_back_to_the_script_never_earlier_words(self):
        tmp = tempfile.mkdtemp()
        md = Path(tmp, 'story.md')
        md.write_text(STORY, encoding='utf-8')
        os.mkdir(os.path.join(tmp, 'project'))
        project = {'folder': os.path.join(tmp, 'project')}
        d = {'lines': [{'id': f'p1-00{n}', 'kind': 'pause' if n == 5 else 'say', 'text': t} for n, t in
                       enumerate(['One.', 'Two, and three.', 'Four.', 'Five.', 'nghỉ 1 giây', 'Six.', 'Seven.', 'Eight.'], 1)]}
        script.word(project, 'script-part-1', d, 'p1-001', own='Mine.')
        script.word(project, 'script-part-1', d, 'p1-001', own='')      # back to the script
        rec = script.all_wording(project)['script-part-1']['p1-001']
        self.assertEqual((rec['own'], rec['earlier']), ('', ['Mine.']))
        with contextlib.redirect_stdout(io.StringIO()) as out:
            apply.main(['--project', project['folder'], '--script', str(md), '--tools', TOOL, '--out', os.path.join(tmp, 'out')])
        self.assertIn('One. ^p1-001', md.read_text(encoding='utf-8'))
        self.assertNotIn('Mine.', md.read_text(encoding='utf-8'))
        self.assertIn('heard, not chosen: "Mine."', out.getvalue())

    def test_a_spelling_for_the_voice_never_becomes_the_words(self):
        tmp = tempfile.mkdtemp()      # left behind on purpose: no recursive deletes
        md = Path(tmp, 'story.md')
        told = {'p2-041': ('Chìm rồi.', 'Chìm dồi.'), 'p2-076a': ('Rôm rả.', 'Dôm dả.'), 'p2-079': ('Ba-la-lai-ca.', 'Ba lai lai ca.'), 'p2-080': ('Rời đi.', 'Dời đi.')}
        md.write_text('# Made up\n\n### 2 · Two\n<!-- S2 · Start -->\n' + ''.join(f'{t} ^{i}\n' for i, (t, _) in told.items()), encoding='utf-8')
        facts = {'title': 'T', 'parts': {'2': 'Two'}, 'films': [], 'lines': {'p2-041': {'say_as': 'Chìm dồi.'}, 'p2-080': {'say_as': 'Dời đi.'}}}
        Path(tmp, 'story.lines.json').write_text(json.dumps(facts), encoding='utf-8')
        os.mkdir(os.path.join(tmp, 'project'))
        project, before = {'folder': os.path.join(tmp, 'project')}, md.read_text(encoding='utf-8')
        d = {'lines': [{'id': i, 'kind': 'say', 'text': t} for i, (t, _) in told.items()]}
        for i, (_, said) in told.items():
            script.word(project, 'script-part-2', d, i, own=said)
        with contextlib.redirect_stdout(io.StringIO()) as out:
            apply.main(['--project', project['folder'], '--script', str(md), '--tools', TOOL, '--out', os.path.join(tmp, 'out')])
        self.assertEqual(md.read_text(encoding='utf-8'), before)
        self.assertIn('put it into say_as', out.getvalue())
        recs = script.all_wording(project)['script-part-2']
        self.assertEqual({i for i, r in recs.items() if r['taken']}, {'p2-041', 'p2-080'})      # already in say_as: nothing left to do
        self.assertEqual(recs['p2-079']['own'], 'Ba lai lai ca.')      # and nothing of theirs is lost


if __name__ == '__main__':
    unittest.main()

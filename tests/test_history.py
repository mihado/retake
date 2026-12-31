"""Undo and redo for the reviewer's words and choices: per line, one language apart, kept across a reload."""
import json
import os
import tempfile
import unittest
from pathlib import Path

from retake import history, script, store


class HistoryTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.project = {'folder': self.tmp}
        self.doc = {'lang': 'vi', 'lines': [
            {'id': 'a', 'kind': 'say', 'text': 'Once.'},
            {'id': 'b', 'kind': 'say', 'text': 'Twice.', 'parts': [['-', 'Before.'], ['+', 'Twice.']], 'earlier': [{'was': 'Before.', 'who': 'Writer'}]},
        ]}
        self.en = {'lang': 'en', 'translation': True, 'lines': [
            {'id': 'a', 'kind': 'say', 'text': 'Once in English.'},
        ]}

    def act(self, **kw):
        before = history.state(self.project, 'i', self.doc, kw['line'])
        got = script.word(self.project, 'i', self.doc, kw['line'], **{k: v for k, v in kw.items() if k not in ('line', 'step')})
        after = history.state(self.project, 'i', self.doc, kw['line'])
        return before, after, got

    def verdict(self, line, verdict, step):
        before = history.state(self.project, 'i', self.doc, line)
        got = script.record(self.project, 'i', self.doc, line_id=line, verdict=verdict, by='Me')
        after = history.state(self.project, 'i', self.doc, line)
        history.remember(self.project, 'i', line, before, after, step)
        return got

    def test_words_and_their_verdict_are_one_step_and_undo_redo_restores_both(self):
        b, a, _ = self.act(line='a', own='Mine.', step='s1')
        history.remember(self.project, 'i', 'a', b, a, 's1')
        # the verdict is a choice on a changed line: use line b
        b2, a2, _ = self.act(line='b', own='Mine two.', step='s2')
        history.remember(self.project, 'i', 'b', b2, a2, 's2')
        self.verdict('b', 'old', 's2')
        st = history.load(self.project)['i']['b']
        self.assertEqual(len(st['done']), 1, 'words and verdict with one step are one undo step')
        self.assertEqual(st['done'][-1]['after']['verdict'], 'old')
        self.assertTrue(history.back(self.project, 'i', self.doc, 'b', undo=True, by='Me'))
        self.assertEqual(script.wording(self.project, 'i', self.doc)['b']['own'], '')
        self.assertIsNone((script.verdicts(self.project, 'i', self.doc).get('b') or {}).get('verdict'))
        self.assertEqual(history.flags(self.project, 'i', 'b'), {'undo': False, 'redo': True})
        self.assertTrue(history.back(self.project, 'i', self.doc, 'b', undo=False, by='Me'))
        self.assertEqual(script.wording(self.project, 'i', self.doc)['b']['own'], 'Mine two.')
        self.assertEqual((script.verdicts(self.project, 'i', self.doc).get('b') or {}).get('verdict'), 'old')
        self.assertEqual(history.flags(self.project, 'i', 'b'), {'undo': True, 'redo': False})

    def test_languages_are_apart(self):
        before = history.state(self.project, 'i', self.en, 'a')
        script.word(self.project, 'i', self.en, 'a', own='English mine.')
        after = history.state(self.project, 'i', self.en, 'a')
        history.remember(self.project, 'en:i', 'a', before, after, None)
        self.assertTrue(history.flags(self.project, 'en:i', 'a')['undo'])
        self.assertFalse(history.flags(self.project, 'i', 'a')['undo'])
        self.assertTrue(history.back(self.project, 'i', self.en, 'a', undo=True))
        self.assertEqual(script.wording(self.project, 'i', self.en)['a']['own'], '')
        self.assertEqual(script.all_wording(self.project)['en:i']['a']['own'], '')
        self.assertNotIn('i', script.all_wording(self.project))

    def test_undo_brings_back_the_actual_words_after_the_script_changed(self):
        before = history.state(self.project, 'i', self.doc, 'a')
        script.word(self.project, 'i', self.doc, 'a', own='Mine.')
        after = history.state(self.project, 'i', self.doc, 'a')
        history.remember(self.project, 'i', 'a', before, after, None)
        # the script took Mine. meanwhile
        self.doc['lines'][0] = {'id': 'a', 'kind': 'say', 'text': 'Mine.', 'earlier': [{'was': 'Once.'}]}
        self.assertTrue(history.back(self.project, 'i', self.doc, 'a', undo=True))
        got = script.wording(self.project, 'i', self.doc)['a']
        self.assertEqual(got['own'], 'Once.', 'the earlier words themselves are saved, not "keep the script"')

    def test_old_line_words_show_as_before_and_speak(self):
        self.assertEqual(script.spoken(self.doc['lines'][1], 'old')[0], 'Before.')
        self.assertEqual(self.doc['lines'][1]['text'], 'Twice.')

    def test_existing_wording_record_still_has_its_meaning(self):
        Path(self.tmp, 'wording.json').write_text(json.dumps({'items': {'i': {'a': {
            'own': '', 'take': 5, 'sig': script.sig(self.doc['lines'][0]), 'was': 'Once.', 'taken': None,
            'earlier': ['Older'], 'at': '2026-01-01'}}}}), encoding='utf-8')
        got = script.wording(self.project, 'i', self.doc)['a']
        self.assertEqual((got['own'], got['take'], got['earlier']), ('', 5, ['Older']))

    def test_an_old_page_signature_is_refused(self):
        script.check_sig(self.doc['lines'][0], script.sig(self.doc['lines'][0]))
        with self.assertRaises(store.Conflict):
            script.check_sig(self.doc['lines'][0], 'deadbeef')
        script.check_sig(self.doc['lines'][0], None)      # an old client without sig still works


if __name__ == '__main__':
    unittest.main()

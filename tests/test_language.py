import json
import os
import shutil
import tempfile
import unittest
from pathlib import Path

from retake import script, store


class LanguageTest(unittest.TestCase):
    def setUp(self):
        self.box = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.box)
        was = os.environ.get('RETAKE_INBOX')
        os.environ['RETAKE_INBOX'] = self.box
        self.addCleanup(lambda: os.environ.__setitem__('RETAKE_INBOX', was) if was else os.environ.pop('RETAKE_INBOX', None))
        Path(self.box, '_english').mkdir()
        Path(self.box, '_english', 'script-part-2.json').write_text(json.dumps({
            'lines': {
                'p2-001': {'vi': 'Một.', 'en': 'One.'},
                'p2-002': {'vi': 'Cũ.', 'en': 'Older.', 'older': True},
            }
        }), encoding='utf-8')
        self.doc = {'lang': 'vi', 'lines': [
            {'id': 'p2-001', 'kind': 'say', 'text': 'Một.', 't0': 0, 't1': 1},
            {'id': 'p2-002', 'kind': 'say', 'text': 'Cũ.', 't0': 1, 't1': 2},
            {'id': 'p2-003', 'kind': 'say', 'text': 'Ba.', 't0': 2, 't1': 3},
        ]}
        self.project = {'id': 'x', 'folder': self.box}
        self.vi = script.edition(self.doc, 'script-part-2', 'vi')
        self.en = script.edition(self.doc, 'script-part-2', 'en')

    def test_english_substitutes_only_verified_lines_and_keeps_ids(self):
        self.assertTrue(self.vi.get('bilingual'))
        self.assertEqual([x['text'] for x in self.vi['lines']], ['Một.', 'Cũ.', 'Ba.'])
        rows = {x['id']: x for x in self.en['lines']}
        self.assertEqual(list(rows), ['p2-001', 'p2-002', 'p2-003'])
        self.assertEqual((rows['p2-001']['text'], rows['p2-001']['translation']), ('One.', 'current'))
        self.assertEqual((rows['p2-002']['text'], rows['p2-002']['translation']), ('Older.', 'older'))
        self.assertEqual((rows['p2-003']['text'], rows['p2-003']['translation']), ('Ba.', 'missing'))
        self.assertEqual((self.en['translation'], self.en['lang']), (True, 'en'))

    def test_missing_overlay_raises_for_english_and_leaves_vietnamese_alone(self):
        self.assertEqual(script.edition(self.doc, 'script-part-3', None), self.doc)
        with self.assertRaises(store.RetakeError):
            script.edition(self.doc, 'script-part-3', 'en')

    def test_english_film_audio_ordinal_and_fallbacks(self):
        from unittest import mock
        scene = dict(self.doc, scene={'id': 'S4', 'films': ['night1'], 'film': {'id': 'night1', 'v': 5}})
        Path(self.box, 'night1_v5.mp4').write_bytes(b'')
        film_path = os.path.join(self.box, 'night1_v5.mp4')
        with mock.patch.object(store, 'probe', return_value={'langs': ['vie', 'eng']}) as probe:
            got = script.film_edition(self.project, scene, 'en')
            self.assertEqual(got, {'id': 'night1', 'v': 5, 'a': 1})
            probe.assert_called_once_with(film_path)
            self.assertEqual(script.edition(scene, 'script-part-2', 'en', film=got)['scene']['film'], got)
        self.assertIsNone(script.edition(scene, 'script-part-2', 'en')['scene']['film'])
        with mock.patch.object(store, 'probe', return_value={'langs': ['vie']}):
            self.assertIsNone(script.film_edition(self.project, scene, 'en'))
            self.assertIsNone(script.edition(scene, 'script-part-2', 'en', film=None)['scene']['film'])
        with mock.patch.object(store, 'probe', side_effect=AssertionError('VI must not probe films')) as probe:
            self.assertIsNone(script.film_edition(self.project, scene, 'vi'))
            vi = script.edition(scene, 'script-part-2', 'vi', film=None)
            self.assertEqual(vi['scene']['film'], {'id': 'night1', 'v': 5})
            self.assertTrue(vi['bilingual'])
            probe.assert_not_called()

    def test_english_and_vietnamese_wordings_live_apart(self):
        script.word(self.project, 'script-part-2', self.vi, 'p2-001', own='Vietnamese words.', by='Minh')
        script.word(self.project, 'script-part-2', self.en, 'p2-001', own='English words.', by='Minh')
        self.assertEqual(script.wording(self.project, 'script-part-2', self.vi)['p2-001']['own'], 'Vietnamese words.')
        self.assertEqual(script.wording(self.project, 'script-part-2', self.en)['p2-001']['own'], 'English words.')
        items = json.loads(Path(self.box, 'wording.json').read_text(encoding='utf-8'))['items']
        self.assertEqual(items['script-part-2']['p2-001']['own'], 'Vietnamese words.')
        self.assertEqual(items['en:script-part-2']['p2-001']['own'], 'English words.')
        self.assertEqual(items['en:script-part-2']['p2-001']['lang'], 'en')
        with self.assertRaises(store.RetakeError):
            script.word(self.project, 'script-part-2', self.en, 'p2-003', own='Guessed.', by='Minh')


if __name__ == '__main__':
    unittest.main()

"""Small waveform peaks are kept beside a cached voice and only made when that voice exists."""
import base64
import json
import math
import os
import tempfile
import unittest
import wave

from retake import voice


class Peaks(unittest.TestCase):
    def setUp(self):
        self.was = os.environ.get('RETAKE_VOICE')
        os.environ['RETAKE_VOICE'] = 'test-voice'
        self.addCleanup(lambda: os.environ.__setitem__('RETAKE_VOICE', self.was) if self.was is not None else os.environ.pop('RETAKE_VOICE', None))
        self.project = {'folder': tempfile.mkdtemp()}

    def write_wav(self, text, secs=1.0):
        p = voice.path(self.project, text, 'vi', 1, False)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with wave.open(p, 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(voice.RATE)
            w.writeframes(b''.join(int(25000 * math.sin(i / 20)).to_bytes(2, 'little', signed=True) for i in range(int(voice.RATE * secs))))
        return p

    def test_peaks_for_a_cached_voice_are_small_and_kept_beside_it(self):
        p = self.write_wav('Xin chào.', 1.2)
        got = voice.peaks(self.project, 'Xin chào.', 'vi', 1, False)
        self.assertIsNotNone(got)
        self.assertAlmostEqual(got['dur'], 1.2, places=2)
        raw = base64.b64decode(got['peaks'])
        self.assertEqual(len(raw), 12)      # 10 peaks a second
        self.assertTrue(max(raw) > 100 and min(raw) >= 0)
        side = p + '.peaks.json'
        self.assertTrue(os.path.isfile(side), 'kept beside the cache')
        self.assertEqual(json.load(open(side)), got)

    def test_a_voice_not_made_has_no_peaks_and_no_file(self):
        p = voice.path(self.project, 'Chưa có.', 'vi', 1, False)
        self.assertIsNone(voice.peaks(self.project, 'Chưa có.', 'vi', 1, False))
        self.assertFalse(os.path.exists(p))
        self.assertFalse(os.path.exists(p + '.peaks.json'))


if __name__ == '__main__':
    unittest.main()

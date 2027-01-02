"""The board tool checks a moving clip: beside the board, and within 0.1 s of the shots it covers."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'ours'))
import env as cfg
TOOL = os.environ.get('SCRIPT_TOOL') or os.path.join(cfg.repo(), 'tools', 'script.py')
STORY = """# Made up

### 1 · One
<!-- S1 · Start -->
One. ^p1-001
Two. ^p1-002
"""


@unittest.skipUnless(os.path.isfile(TOOL), 'the source script tool is not here')
class Clips(unittest.TestCase):
    def run_check(self, board, clip_secs=None):
        tmp = tempfile.mkdtemp()
        md = Path(tmp, 'story.md')
        md.write_text(STORY, encoding='utf-8')
        Path(tmp, 'story.lines.json').write_text(json.dumps({'title': 'T', 'parts': {'1': 'One'}, 'films': [], 'lines': {'p1-001': {}, 'p1-002': {}}}), encoding='utf-8')
        bd = Path(tmp, 'boards'); bd.mkdir()
        (bd / 'b.board.json').write_text(json.dumps(board), encoding='utf-8')
        if clip_secs is not None:
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=red:s=64x36:r=24',
                            '-t', str(clip_secs), '-pix_fmt', 'yuv420p', str(bd / 'drive.mp4')], check=True)
        r = subprocess.run([sys.executable, TOOL, 'check', '--script', str(md), '--boards', str(bd)], capture_output=True, text=True)
        return r.stdout

    def board(self, **extra):
        return {'scene': 'S1', 'shots': [
            {'id': 'S1-a', 'covers': ['p1-001'], 'silent': True, 'pictures': [], 'secs': 2},
            {'id': 'S1-b', 'covers': ['p1-002'], 'silent': True, 'pictures': [], 'secs': 2, **extra}]}

    def test_a_clip_with_the_right_length_passes(self):
        out = self.run_check(self.board(clip='drive.mp4'), 2.0)
        self.assertIn('ALL TRUE', out)
        self.assertIn('clip drive.mp4, 2.0 s', out)
        # a clip over two shots in a row
        two = self.board(clip='drive.mp4', clip_to='S1-b')
        two['shots'][0].update(clip='drive.mp4', clip_to='S1-b')
        two['shots'][1].pop('clip', None); two['shots'][1].pop('clip_to', None)
        out = self.run_check(two, 4.0)
        self.assertIn('ALL TRUE', out)
        self.assertIn('clip drive.mp4, 4.0 s over 2 shots', out)

    def test_a_missing_clip_or_a_wrong_length_is_a_fault(self):
        self.assertIn('clip drive.mp4 is not beside the board', self.run_check(self.board(clip='drive.mp4')))
        out = self.run_check(self.board(clip='drive.mp4', clip_to='S1-b'), 3.0)
        self.assertIn('clip drive.mp4 is 3.00 s, the shots S1-b to S1-b are 2.00 s', out)
        self.assertIn('FAULTS', out)


if __name__ == '__main__':
    unittest.main()

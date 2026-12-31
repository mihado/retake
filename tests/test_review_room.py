"""Ours: the frame number, the same moment in another version, your own note over plain HTTP, the CLI."""
import contextlib
import io
import json
import os
import shutil
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path
import urllib.request
from http.server import ThreadingHTTPServer

from retake import cli, film, inbox, media, server, store

HERE = os.path.dirname(os.path.abspath(__file__))
OLD = {'shots': [[0, 'Door'], [10, 'Pipe'], [20, 'Ducks']], 'lines': [[1, 3], [12, 14], [17, 19]],
       'texts': ['one', 'two', 'three'], 'at': {'turn': 4.0, 'drop': 13.0}}
# the door shot is 4 s shorter; the pipe shot lost 2 s before her line
NEW = {'shots': [[0, 'Door'], [6, 'Pipe'], [14, 'Ducks']], 'lines': [[1, 3], [7, 9], [11, 13]],
       'texts': ['one', 'two', 'three'], 'at': {'turn': 4.0, 'drop': 8.0}}


class Moments(unittest.TestCase):
    def test_same_shot_and_moment_not_same_second(self):
        segs = film.segments(OLD, NEW)
        self.assertEqual(film.map_time(segs, 0.5), 0.5)
        self.assertEqual(film.map_time(segs, 10.0), 6.0)          # the shot's start
        self.assertEqual(film.map_time(segs, 13.0), 8.0)          # a named moment in it
        self.assertEqual(film.map_time(segs, 13.5), 8.5)          # and the time after it
        self.assertEqual(film.map_time(segs, 18.0), 12.0)
        self.assertLess(film.map_time(segs, 9.9), 6.0)            # cut off the end: stays in its own shot
        self.assertIsNone(film.map_time(film.segments(OLD, {**NEW, 'shots': [[0, 'Door']]}), 12.0))


@unittest.skipUnless(shutil.which('node'), 'needs node')
class Page(unittest.TestCase):
    def js(self, expr):
        code = f'const T=require({json.dumps(os.path.join(HERE, "..", "retake", "web", "timing.js"))});process.stdout.write(JSON.stringify({expr}))'
        return json.loads(subprocess.run(['node', '-e', code], capture_output=True, text=True, check=True).stdout)

    def test_frame_number_rounds_down(self):
        self.assertEqual(self.js('[0.2,0.8].map(k=>T.frameOf((1994+k)/30,30))'), [1994, 1994])   # was 1995 late in a frame
        self.assertEqual(self.js('[T.frameOf(2111/30,30), T.frameOf(70.366666,30), T.frameOf(T.mid(69.19,30),30)]'), [2111, 2111, 2075])

    def test_no_picture_while_loading_or_seeking(self):
        self.assertEqual(self.js('[[0,false],[1,false],[4,true],[2,false]].map(([r,s])=>T.ready({readyState:r,seeking:s}))'),
                         [False, False, False, True])

    def test_page_maps_like_the_server(self):
        segs = film.segments(OLD, NEW)
        for t in (0.5, 10.0, 13.5, 18.0):
            self.assertAlmostEqual(self.js(f'T.mapT({json.dumps(segs)},{t},30)'), film.map_time(segs, t), places=3)


@unittest.skipUnless(shutil.which('ffmpeg'), 'needs ffmpeg')
class Notes(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.old = store.HOME, store.REGISTRY, store.PROBE_FILE
        store.HOME = self.tmp
        store.REGISTRY, store.PROBE_FILE = os.path.join(self.tmp, 'p.json'), os.path.join(self.tmp, 'probe.json')
        folder = os.path.join(self.tmp, 'films')
        os.makedirs(folder)
        self.mp4 = os.path.join(self.tmp, 'a.mp4')
        subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'color=black:s=160x90:r=30:d=1', '-f', 'lavfi', '-i',
                        'color=gray:s=160x90:r=30:d=2', '-filter_complex', '[0][1]concat', self.mp4], check=True)
        shutil.copy(self.mp4, os.path.join(folder, 'f_v1.mp4'))
        self.p = store.create_project('P', folder)
        self.json = os.path.join(self.tmp, 'f.json')
        with open(self.json, 'w') as fh:
            json.dump({'shots': [[0, '1 Door'], [2, 'Pipe']], 'lines': [[0.5, 1.5]], 'texts': ['her line'], 'at': {}}, fh)
        shutil.copy(self.json, os.path.join(folder, 'f_v1.film.json'))

    def tearDown(self):
        store.HOME, store.REGISTRY, store.PROBE_FILE = self.old
        shutil.rmtree(self.tmp)

    def add(self, **kw):
        return store.add_note(self.p, 'f', **{'text': 'x', 'author': 'Ana', 't': (30 + 0.8) / 30, 'browser': 'b' * 22, **kw})

    def test_frame_line_and_shot_are_saved(self):
        n = self.add()
        self.assertEqual((n['frame'], n['shot'], n['line']), (30, 'Door', 'her line'))

    def test_only_your_own_can_be_changed_or_taken_back(self):
        n = self.add()
        with self.assertRaises(store.RetakeError):
            store.edit_note(self.p, 'f', n['id'], browser='c' * 22, name='Ana', text='hacked')   # a name isn't enough
        self.assertEqual(store.edit_note(self.p, 'f', n['id'], browser='b' * 22, text='better')['history'][0]['text'], 'x')
        with self.assertRaises(store.RetakeError):
            store.delete_note(self.p, 'f', n['id'], browser='c' * 22)
        store.delete_note(self.p, 'f', n['id'], browser='b' * 22)

    def test_brought_notes_belong_to_their_author(self):
        note = {'imported': 'c_1', 'author': 'Ana'}
        self.assertTrue(store.mine(note, 'b' * 22, 'Ana'))
        self.assertFalse(store.mine(note, 'b' * 22, 'Bea'))

    def test_a_guest_closes_an_open_note_and_reopens_it(self):
        srv = ThreadingHTTPServer(('127.0.0.1', 0), server.Handler)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        self.addCleanup(srv.server_close)
        self.addCleanup(srv.shutdown)
        port, n = srv.server_address[1], self.add()

        def post(status):
            req = urllib.request.Request(
                f'http://127.0.0.1:{port}/p/{self.p["token"]}/api/notes/f/{n["id"]}',
                json.dumps({'action': 'status', 'status': status, 'author': 'Ana'}).encode(),
                {'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.0.9'})        # a guest, not the owner
            with urllib.request.urlopen(req) as r:
                return json.load(r)['note']
        for first in ('open', 'still_there'):
            post(first)
            got = post('approved')
            self.assertEqual((got['status'], got['fixed_in']), ('approved', 1))
            self.assertEqual((post('open')['status'], store.read_notes(self.p, 'f')['notes'][0]['fixed_in']), ('open', None))

    def test_publish_with_json_then_fixed_with_a_place_to_look(self):
        n = self.add()
        with contextlib.redirect_stdout(io.StringIO()):
            cli.main(['publish', self.mp4, '--project', 'p', '--video', 'f', '--json', self.json])
            cli.main(['take', 'p', 'f', str(n['id']), 'Agent'])
            cli.main(['fixed', 'p', 'f', str(n['id']), 'moved the lamp', '--at', '0:01.5'])
        got = store.read_notes(self.p, 'f')['notes'][0]
        self.assertEqual((got['status'], got['fixed_in'], got['taken_by'], got['look']), ('fixed', 2, 'Agent', {'v': 2, 't': 1.5}))
        self.assertTrue(os.path.isfile(os.path.join(self.p['folder'], 'f_v2.film.json')))
        self.assertEqual([x for x in os.listdir(self.p['folder']) if x.startswith('.')], [])

    def test_poster_is_not_black(self):
        video = store.get_video(self.p, 'f')
        media.make(self.p, 'f', video['versions'][0])
        self.assertGreater(media.poster_time(self.p, 'f', video['versions'][0]), 0.9)
        self.assertEqual(media.first_bright([16, 16, 30, 40, 50, 50, 90]), 4)


class Waiting(unittest.TestCase):
    LOG = "# x\n\n## Waiting for review\n\n1. **The logo** (`logo`): which one? [B3 | B4]\n1. ~~**Old** (`old`): done.~~\n2. **The music:** write it?\n\n## Log\n1. **No** (`logo`): not this.\n"

    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.env = dict(os.environ)
        self.old = store.HOME, store.REGISTRY, store.PROBE_FILE, inbox.SETTLE
        inbox.SETTLE = 0
        ask, media.request = media.request, lambda *a: None      # fake files: no thumbnails to make
        self.addCleanup(setattr, media, 'request', ask)
        store.HOME, store.REGISTRY, store.PROBE_FILE = self.tmp, os.path.join(self.tmp, 'p.json'), os.path.join(self.tmp, 'probe.json')
        self.src, folder = os.path.join(self.tmp, 'in'), os.path.join(self.tmp, 'films')
        os.makedirs(self.src)
        os.makedirs(folder)
        log = os.path.join(self.tmp, 'log.md')
        with open(log, 'w') as fh:
            fh.write(self.LOG)
        os.environ.update(RETAKE_INBOX=self.src, RETAKE_LOG=log, RETAKE_ALIAS='render=trailer')
        self.write('logo.png', b'one')
        self.p = store.create_project('P', folder)

    def tearDown(self):
        store.HOME, store.REGISTRY, store.PROBE_FILE, inbox.SETTLE = self.old
        os.environ.clear()
        os.environ.update(self.env)
        shutil.rmtree(self.tmp)

    def write(self, name, data):
        with open(os.path.join(self.src, name), 'wb') as fh:
            fh.write(data)

    def test_the_list(self):
        got = inbox.parse(self.LOG, {'logo', 'old'})
        self.assertEqual([(x['title'], x['stem'], x['done']) for x in got],
                         [('The logo', 'logo', False), ('Old', 'old', True), ('The music', None, False)])
        self.assertEqual((got[0]['choices'], got[0]['text']), (['B3', 'B4'], 'Which one?'))

    def test_a_replaced_picture_is_a_new_version_and_the_old_stays(self):
        inbox.listing(self.p)
        inbox.listing(self.p)
        self.write('logo.png', b'two!')
        inbox.listing(self.p)
        v = store.scan(self.p, with_probe=False)[0]
        self.assertEqual([x['file'] for x in v['versions']], ['logo_v1.png', 'logo_v2.png'])

    def test_a_sound_is_never_the_films_next_version(self):
        self.assertEqual((inbox.vid_of('render'), inbox.vid_of('trailer')), ('trailer', 'trailer-other'))

    def test_the_main_item_is_pinned_and_marked_in_the_list(self):
        self.assertEqual(inbox.parse('## Waiting for review\n\n1. **Film** (`logo`) (main): look.\n', {'logo'})[0]['main'], True)
        os.environ['RETAKE_MAIN'] = 'logo'
        got = inbox.listing(self.p)
        self.assertEqual((got['main']['id'], [r['id'] for r in got['items'] if r['id'] == 'logo']), ('logo', []))

    def test_main_names_the_video_an_alias_feeds_not_a_file_of_the_same_name(self):
        self.write('trailer.mp3', b'x')
        self.write('render.png', b'y')
        os.environ['RETAKE_MAIN'] = 'trailer'
        self.assertEqual(inbox.listing(self.p)['main']['id'], 'trailer')

    def test_answer_changes_until_taken(self):
        with self.assertRaises(store.RetakeError):
            inbox.answer(self.p, 'logo', 'B9', 'Ana')
        inbox.answer(self.p, 'logo', 'B3', 'Ana')
        self.assertEqual(inbox.answer(self.p, 'logo', 'B4', 'Ana')['history'][0]['choice'], 'B3')
        inbox.take(self.p, 'logo')
        with self.assertRaises(store.RetakeError):
            inbox.answer(self.p, 'logo', 'B3', 'Ana')

    def test_a_new_version_opens_the_question_again(self):
        row = lambda: next(x for x in inbox.listing(self.p)['items'] if x['id'] == 'logo')
        row()
        inbox.answer(self.p, 'logo', 'B3', 'Ana')
        inbox.take(self.p, 'logo')
        self.assertEqual(row()['answer']['choice'], 'B3')
        self.write('logo.png', b'two!')
        self.assertEqual((row()['version'], row()['answer']), (2, None))
        self.assertEqual(inbox.answer(self.p, 'logo', 'B4', 'Ana')['history'][0]['choice'], 'B3')
        self.assertTrue(inbox.outdated({'at': '2026-01-01T00:00:00+0000'}, 2, 1893456000))      # from before answers knew their version


class AnswerOnTheRowThatIsThere(unittest.TestCase):
    def test_a_tap_survives_the_list_being_loaded_again(self):
        """The page loads the list again every 15 s. A tap wrote on the row its button was drawn from, and lit up only the second time."""
        js = (Path(__file__).resolve().parent.parent / 'retake/web/review.js').read_text()
        choose = js[js.index('async function choose('):js.index('// the main film')]
        self.assertIn('rowOf(r.id)', choose); self.assertLess(choose.index('draw();'), choose.index('await post('))

if __name__ == '__main__':
    unittest.main()


@unittest.skipUnless(shutil.which('ffmpeg'), 'needs ffmpeg')
class Voice(unittest.TestCase):
    def test_pieces_are_level_trimmed_and_never_clip(self):
        import array, math
        from retake import voice
        for loud in (300, 32000):
            a = array.array('h', [0] * 12000 + [int(loud * math.sin(i / 20)) for i in range(24000)] + [0] * 12000)
            b = voice.level(a)
            self.assertLess(len(b), 28000)                       # the silent ends are gone
            self.assertLessEqual(max(abs(x) for x in b), 27571)  # -1.5 dBFS
            self.assertEqual((b[0], b[-1]), (0, 0))              # joins without a click
            body = b[2400:-4800]
            self.assertAlmostEqual(20 * math.log10(math.sqrt(sum(x * x for x in body) / len(body)) / 32768), -20, delta=1.5)

    def test_a_script_with_no_recording_is_an_item(self):
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp)
        box, folder = os.path.join(tmp, 'box'), os.path.join(tmp, 'p')
        os.makedirs(box), os.makedirs(folder)
        src = os.path.join(box, 'tale.script.json')
        Path(src).write_text(json.dumps({'lines': [{'id': 'a', 'kind': 'say', 'text': 'Once.'}]}))
        os.utime(src, (1, 1))
        old, os.environ['RETAKE_INBOX'] = os.environ.get('RETAKE_INBOX'), box
        self.addCleanup(lambda: os.environ.__setitem__('RETAKE_INBOX', old) if old else os.environ.pop('RETAKE_INBOX'))
        p = {'folder': folder}
        inbox.open_item(p, 'tale')
        v = inbox.videos(p)['tale']
        self.assertEqual(store.kind(v['versions'][-1]['file']), 'sound')
        from retake import script
        self.assertEqual(script.load(p, v['versions'][-1])['lines'][0]['text'], 'Once.')
        Path(src).write_text(json.dumps({'lines': [{'id': 'a', 'kind': 'say', 'text': 'Twice.'}]}))
        os.utime(src, (2, 2))
        inbox.open_item(p, 'tale')
        v = inbox.videos(p)['tale']
        self.assertEqual((v['latest'], script.load(p, v['versions'][-1])['lines'][0]['text']), (1, 'Twice.'))


class FullDisk(unittest.TestCase):
    def test_a_save_with_no_space_left_keeps_the_old_file_and_says_so(self):
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp)
        path = os.path.join(tmp, 'notes.json')
        store.jsave(path, {'kept': 'old'})

        def full(fd):
            raise OSError(28, 'No space left on device')
        was, os.fsync = os.fsync, full
        self.addCleanup(setattr, os, 'fsync', was)
        with self.assertRaises(OSError):
            store.jsave(path, {'kept': 'new'})
        self.assertEqual((store.jload(path, None), sorted(os.listdir(tmp))), ({'kept': 'old'}, ['notes.json']))

    def test_a_damaged_file_is_set_aside_before_anything_is_written_over_it(self):
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp)
        path = os.path.join(tmp, 'notes.json')
        Path(path).write_text('{"notes": [')
        store.jsave(path, {'notes': []})
        kept = [f for f in os.listdir(tmp) if '.broken-' in f]
        self.assertEqual(Path(tmp, kept[0]).read_text(), '{"notes": [')


class Pictures(unittest.TestCase):
    def test_a_note_keeps_its_picture_and_a_fix_says_which_to_look_at(self):
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp)
        self.addCleanup(setattr, store, 'HOME', store.HOME)
        self.addCleanup(setattr, store, 'REGISTRY', store.REGISTRY)
        store.HOME, store.REGISTRY = tmp, os.path.join(tmp, 'p.json')
        from retake import script
        Path(tmp, 's_v1.wav').write_bytes(script.silence())
        Path(tmp, 's_v1.script.json').write_text(json.dumps({'lines': [{'id': 'a', 'kind': 'say', 'text': 'Once.'}]}))
        p = store.create_project('P', tmp)
        n = store.add_note(p, 's', text='x', author='Me', line_id='a', pic='item~1~door-2.png', of='door', into=2.911)
        self.assertEqual((n['pic'], n['of'], n['into']), ('item~1~door-2.png', 'door', 2.91))
        self.assertIsNone(store.fixed_note(p, 's', n['id'], 'done')['look'])
        got = store.fixed_note(p, 's', n['id'], 'done', shot='door', picture='3')['look']
        self.assertEqual((got['shot'], got['picture'], 't' in got), ('door', '3', False))
        self.assertEqual(store.fixed_note(p, 's', n['id'], 'done', at=2)['look']['t'], 2)


class Pauses(unittest.TestCase):
    def test_a_pause_is_kept_by_line_and_outlives_the_words(self):
        from retake import script
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp)
        p = {'folder': tmp}
        d = {'lines': [{'id': 'a', 'kind': 'say', 'text': 'Once.'}, {'id': 'b', 'kind': 'pause', 'secs': 1}]}
        script.word(p, 'i', d, 'a', pause=1.5)
        script.word(p, 'i', d, 'b', pause=2)
        self.assertEqual((script.wording(p, 'i', d)['a']['pause_before'], script.wording(p, 'i', d)['b']['secs']), (1.5, 2))
        d['lines'][0]['text'] = 'Twice.'
        self.assertEqual(script.wording(p, 'i', d)['a']['pause_before'], 1.5)
        self.assertNotIn('own', script.wording(p, 'i', d)['a'])
        script.word(p, 'i', d, 'a', own='Mine.')
        self.assertEqual(script.wording(p, 'i', d)['a']['pause_before'], 1.5)
        script.word(p, 'i', d, 'a', pause='')
        self.assertNotIn('pause_before', script.wording(p, 'i', d)['a'])

    def test_nothing_new_from_the_reviewer_stays_marked_as_acted_on(self):
        from retake import script
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp)
        p = {'folder': tmp}
        d = {'lines': [{'id': 'a', 'kind': 'say', 'text': 'Once.'}]}

        def acted_on():
            items = script.all_wording(p)
            items['i']['a']['taken'] = '2000-01-01T00:00:00+0000'
            script._save_wording(p, items)
        for new in ({'keep': 'Tried.'}, {'say_as': 'wunce'}, {'say_as': ''}, {'pause': 1}, {'pause': ''}, {'own': 'Mine.'}):
            script.word(p, 'i', d, 'a', pause=None, own=None)
            acted_on()
            script.word(p, 'i', d, 'a', **new)
            self.assertIsNone(script.all_wording(p)['i']['a']['taken'], new)
        acted_on()
        script.word(p, 'i', d, 'a', own='Mine.')      # the same again is nothing new
        self.assertTrue(script.all_wording(p)['i']['a']['taken'])

    def test_a_line_starts_from_the_reading_the_script_chose_for_it(self):
        from retake import script
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp)
        p, d = {'folder': tmp}, {'lines': [{'id': 'a', 'kind': 'say', 'text': 'Once.', 'take': 28}]}
        self.assertEqual(script.word(p, 'i', d, 'a', pause=1)['a']['take'], 28)
        self.assertEqual(script.word(p, 'i', d, 'a', own='Twice.')['a']['take'], 0)      # other words, other reading
        self.assertEqual(script.word(p, 'i', d, 'a', own='')['a']['take'], 28)
        self.assertEqual(script.word(p, 'i', d, 'a', take_no=3)['a']['take'], 3)

    def test_words_saved_on_a_line_that_then_changed_are_not_dropped_by_the_next_write(self):
        from retake import script
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp)
        p = {'folder': tmp}
        d = {'lines': [{'id': 'a', 'kind': 'say', 'text': 'Once.'}]}
        script.word(p, 'i', d, 'a', own='Mine.')
        d['lines'][0]['text'] = 'Twice.'
        script.word(p, 'i', d, 'a', keep='Tried.')
        self.assertEqual(script.all_wording(p)['i']['a']['earlier'], ['Mine.', 'Tried.'])

    def test_words_waiting_in_the_queue_are_not_pushed_out_by_newer_ones(self):
        from retake import drafts
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp)
        self.addCleanup(setattr, store, 'HOME', store.HOME)
        store.HOME, p = tmp, {'folder': tmp, 'id': 'p'}
        for body in ({'keep': 'One.'}, {'keep': 'Two.'}, {'own': 'Three.'}, {'own': ''}):
            drafts.add(p, 'wording', 'i', {'line': 'a'} | body, 'Me')
        got = drafts.mine(p, 'Me')[0]['body']
        self.assertEqual((got['own'], got['keep'], got['kept']), ('', 'Two.', ['One.', 'Three.']))
        self.assertTrue(drafts.summary({'id': 1, 'kind': 'wording', 'item': 'i', 'at': '', 'body': {'line': 'a', 'keep': 'x', 'own': ''}}, 't')['tried'])

    def test_a_pause_line_and_a_silence_before_the_next_line_are_one_pause_and_the_later_wins(self):
        from retake import script
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp)
        p = {'folder': tmp}
        d = {'lines': [{'id': 'p', 'kind': 'pause', 'secs': 2}, {'id': 'a', 'kind': 'say', 'text': 'Once.'}]}

        def saved(before, line):
            items = {'a': {'own': '', 'take': 0, 'sig': script.sig(d['lines'][1]), 'pause_before': 1.5, 'at': before}}
            if line:
                items['p'] = {'own': '', 'take': 0, 'sig': script.sig(d['lines'][0]), 'secs': 1.0, 'at': line}
            script._save_wording(p, {'i': items})
            got = script.wording(p, 'i', d)
            self.assertNotIn('pause_before', got['a'])
            return got['p']['secs']
        self.assertEqual(saved('2000-01-01', '2000-01-02'), 1.0)      # the pause line was set later
        self.assertEqual(saved('2000-01-03', '2000-01-02'), 1.5)      # the silence before the line was
        self.assertEqual(saved('2000-01-01', None), 1.5)              # nothing else was said about the spot
        script.word(p, 'i', d, 'p', pause=3)
        self.assertEqual(script.wording(p, 'i', d)['p']['secs'], 3)

    def test_a_proposal_replaces_the_earlier_one_and_touches_nothing_saved(self):
        from retake import script
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp)
        d = {'lines': [{'id': 'a', 'kind': 'say', 'text': 'Once.'}]}
        Path(tmp, 's_v1.wav').write_bytes(script.silence())
        Path(tmp, 's_v1.script.json').write_text(json.dumps(d))
        p = {'folder': tmp, 'id': 'p', 'title': 'P'}
        script.word(p, 's', d, 'a', own='Mine.')
        before = Path(script.wording_file(p)).read_text()
        script.propose(p, 's', 'a', why='Because.', wording_='Twice.', author='W')
        script.propose(p, 's', 'a', why='Better.', pause_before=1.5, author='W')
        notes = store.read_notes(p, 's')['notes']
        self.assertEqual([(n['text'], n.get('wording'), n.get('pause_before')) for n in notes], [('Better.', None, 1.5)])
        self.assertEqual(Path(script.wording_file(p)).read_text(), before)


class Boards(unittest.TestCase):
    def test_one_card_for_what_a_board_took_over_and_its_pictures_are_not_items(self):
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp)
        old = store.HOME, store.PROBE_FILE
        store.HOME, store.PROBE_FILE = tmp, os.path.join(tmp, 'probe.json')
        self.addCleanup(lambda: (setattr(store, 'HOME', old[0]), setattr(store, 'PROBE_FILE', old[1])))
        box, folder = os.path.join(tmp, 'box'), os.path.join(tmp, 'p')
        os.makedirs(box), os.makedirs(folder)
        from retake import script
        files = {'flat.png': b'x', 'voice.wav': script.silence(), 'a.png': b'y',
                 'tale-board.script.json': json.dumps({'shots': [{'id': '1', 'images': ['a.png'], 'secs': 2}], 'replaces': {'tracks': 'voice', 'board': 'flat'},
                                                      'tracks': [{'id': '1', 'lines': [{'id': 'a', 'kind': 'say', 'text': 'Once.', 'shots': ['1']}]},
                                                                 {'id': '2', 'lines': [{'id': 'a', 'kind': 'say', 'text': 'Twice.', 'shots': ['1']}]}]}).encode()}
        for name, data in files.items():
            Path(box, name).write_bytes(data if isinstance(data, bytes) else data.encode())
            os.utime(Path(box, name), (1, 1))
        log = Path(tmp, 'log.md')
        log.write_text('## Waiting for review\n\n1. **The tale** (`tale-board`): look.\n2. **Words** (`voice`): by ear. [1 | 2]\n3. **Board** (`flat`): see. [yes | no]\n')
        for k, v in (('RETAKE_INBOX', box), ('RETAKE_LOG', str(log))):
            was = os.environ.get(k)
            os.environ[k] = v
            self.addCleanup(lambda k=k, was=was: os.environ.__setitem__(k, was) if was else os.environ.pop(k))
        p = {'folder': folder, 'id': 'p', 'title': 'P'}
        got = inbox.listing(p)
        ids = [r['id'] for r in got['items'] + got['older']]
        self.assertEqual(ids, ['tale-board'])
        row = got['items'][0]
        self.assertEqual([q['id'] for q in row['questions']], ['voice', 'flat'])
        self.assertEqual(row['picture'], 'shot/tale-board/1/a.png')
        log.write_text('## Waiting for review\n\n2. **Words** (`voice`): by ear. [1 | 2]\n3. **Board** (`flat`): see. [yes | no]\n')
        self.assertEqual([r['id'] for r in inbox.listing(p)['items']], ['tale-board'], 'waiting even with no line of its own')
        inbox.answer(p, 'voice', '2', 'T')
        inbox.answer(p, 'flat', 'yes', 'T')
        self.assertEqual({k: v['choice'] for k, v in inbox.answers(p).items()}, {'voice': '2', 'flat': 'yes'})
        v = inbox.videos(p)['tale-board']
        self.assertEqual([x['id'] for x in script.load(p, v['versions'][-1])['lines']], ['1.a', '2.a'])

    def test_a_redrawn_board_is_the_next_version_and_changed_words_alone_are_not(self):
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp)
        old = store.HOME, store.PROBE_FILE
        store.HOME, store.PROBE_FILE = tmp, os.path.join(tmp, 'probe.json')
        self.addCleanup(lambda: (setattr(store, 'HOME', old[0]), setattr(store, 'PROBE_FILE', old[1])))
        box, folder = os.path.join(tmp, 'box'), os.path.join(tmp, 'p')
        os.makedirs(box), os.makedirs(folder)
        was = os.environ.get('RETAKE_INBOX')
        os.environ['RETAKE_INBOX'] = box
        self.addCleanup(lambda: os.environ.__setitem__('RETAKE_INBOX', was) if was else os.environ.pop('RETAKE_INBOX'))
        p = {'folder': folder, 'id': 'p', 'title': 'P'}

        def put(shots, words, stamp):
            for name, data in (('a.png', b'1'), ('tale.script.json', json.dumps({'shots': shots, 'lines': [{'id': 'x', 'kind': 'say', 'text': words}]}).encode())):
                Path(box, name).write_bytes(data)
                os.utime(Path(box, name), (stamp, stamp))
            inbox.open_item(p, 'tale')
            return inbox.videos(p)['tale']['latest']
        one = [{'id': '1', 'title': 'Door', 'images': ['a.png'], 'secs': 2}]
        self.assertEqual(put(one, 'Once.', 10), 1)
        self.assertEqual(put(one, 'Once, then.', 20), 1)
        self.assertEqual(put(one + [{'id': '2', 'title': 'Stairs', 'images': ['a.png'], 'secs': 2}], 'Once, then.', 30), 2)

    def test_a_reworded_shot_stays_itself_and_a_moved_one_is_followed(self):
        from retake import script

        shots = lambda *x: {'shots': [{'id': i, 'title': t} for i, t in x], 'lines': []}
        old = shots(('1', 'Door'), ('2', 'Stairs'))
        self.assertEqual(script.moved(old, shots(('1', 'The door, wider'), ('2', 'Stairs'), ('3', 'Roof')))['shots'], {'1': '1', '2': '2'})
        self.assertEqual(script.moved(old, shots(('1', 'New first'), ('2', 'Door')))['shots'], {'1': '2', '2': None})
        tracks = {'lines': [{'id': '2.x', 'text': 'Once.'}]}
        self.assertEqual(script.moved(tracks, {'lines': [{'id': 'x', 'text': 'Once, then.'}]})['lines'], {'2.x': 'x'})

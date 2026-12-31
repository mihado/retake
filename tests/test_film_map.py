import json
import os
import shutil
import tempfile
import unittest
from pathlib import Path

from retake import filmmap, inbox, store


class FilmMapTest(unittest.TestCase):
    def setUp(self):
        self.box = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.box)
        was = os.environ.get('RETAKE_INBOX')
        os.environ['RETAKE_INBOX'] = self.box
        self.addCleanup(lambda: os.environ.__setitem__('RETAKE_INBOX', was) if was else os.environ.pop('RETAKE_INBOX', None))
        self.project = {'id': 'p', 'folder': self.box, 'title': 'P'}

    def put(self, name, data):
        Path(self.box, name).write_text(json.dumps(data))

    def test_without_a_map_there_are_no_scenes(self):
        self.assertEqual(filmmap.overview(self.project), {})

    def test_what_is_drawn_and_what_is_not_is_worked_out_from_the_words(self):
        self.put('tale.script.json', {'lines': [{'id': f'l{i}', 'kind': 'say', 'text': f'Line {i}.'} for i in range(1, 6)]})
        self.put('board.script.json', {'shots': [{'id': '1', 'title': 'Door', 'secs': 2, 'images': ['a.png']}],
                                       'lines': [{'id': 'b1', 'kind': 'say', 'text': 'Line 3.', 'shots': ['1']}]})
        self.put('film-map.json', {'title': 'F', 'parts': [{'id': '1', 'title': 'One', 'scenes': [
            {'id': 'S1', 'title': 'Start', 'script': 'tale', 'from': 'l1', 'to': 'l1'},
            {'id': 'S2', 'title': 'House', 'script': 'tale', 'from': 'l2', 'to': 'l5'}]}],
            'boards': [{'item': 'board', 'scene': 'S2', 'lines': {'b1': 'l3'}}], 'films': [{'item': 'cut', 'scene': 'S1'}]})
        one, two = filmmap.overview(self.project)['parts'][0]['scenes']
        self.assertEqual((one['pictures'], one['film']), ('none', 'all'))
        self.assertEqual((two['pictures'], two['drawn'], two['lines']), ('some', 1, 4))
        got = filmmap.build(self.project, 'scene-s2')
        doc = got['doc']
        self.assertEqual([(bool(c.get('gap')), c['lines']) for c in doc['shots']], [(True, ['l2']), (False, ['l3']), (True, ['l4', 'l5'])])
        self.assertEqual(doc['scene']['prev']['id'], 'scene-s1')
        self.assertEqual(got['where'], {('board', '', '1'): 'board~1'})
        # a note on the board's line shows on the script's line; a note written on a picture goes to the board
        note = filmmap.place(self.project, got, 'board', {'id': 3, 'version': 0, 'line_id': 'b1'})
        self.assertEqual((note['line_id'], note['id'], note['num']), ('l3', filmmap.STEP + 3, 3))
        data = {'shot': 'board~1', 'text': 'x'}
        self.assertEqual(filmmap.route(got, '/api/notes/scene-s2', data), ('/api/notes/board', 'board'))
        self.assertEqual(data['shot'], '1')
        with self.assertRaises(store.RetakeError):
            filmmap.build(self.project, 'scene-s9')

    def test_a_question_is_opened_on_a_shot_a_line_or_a_scene_and_shows_under_its_scene(self):
        for k in ('HOME', 'REGISTRY'):
            self.addCleanup(setattr, store, k, getattr(store, k))
        home = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, home)
        store.HOME, store.REGISTRY = home, os.path.join(home, 'p.json')
        inside = os.path.join(home, 'project')
        os.mkdir(inside)
        p = store.create_project('P', inside)
        self.put('tale.script.json', {'lines': [{'id': f'l{i}', 'kind': 'say', 'text': f'Line {i}.'} for i in (1, 2, 3)]})
        self.put('new.board.json', {'scene': 'S1', 'shots': [{'id': 'S1-door', 'title': 'Door', 'covers': ['l2'], 'pictures': ['b.png', 'c.png']}]})
        self.put('film-map.json', {'parts': [{'id': '1', 'scenes': [{'id': 'S1', 'title': 'One', 'script': 'tale', 'from': 'l1', 'to': 'l2'}, {'id': 'S2', 'title': 'Two', 'script': 'tale', 'from': 'l3', 'to': 'l3'}]}]})
        for f in os.listdir(self.box):
            os.utime(os.path.join(self.box, f), (1, 1))      # it has arrived
        n, item, page = filmmap.ask(p, 'S1', 'Which door?', choices='Red | Blue', shot='S1-door', picture='2', author='A')
        self.assertEqual((item, page, n['shot'], n['pic'], n['kind'], n['replies'][0]['choices']), ('tale', 'scene-s1', 'new~S1-door', 'c.png', 'agent', ['Red', 'Blue']))
        self.assertEqual(filmmap.ask(p, 'tale', 'And here?', choices='a | b', line='l3')[2], 'scene-s2')
        self.assertEqual(filmmap.ask(p, 'scene-s1', 'All of it?', choices='a | b')[0]['shot'], 'new~S1-door')      # a scene: its first shot
        self.assertEqual(filmmap.ask(p, 'S2', 'All of it?', choices='a | b')[0]['line_id'], 'l3')                     # or its first line
        asks = inbox.waiting(p, [])
        filmmap.at_scenes(p, asks)
        self.assertEqual({(a['question'], a['page']) for a in asks}, {('Which door?', 'scene-s1'), ('And here?', 'scene-s2'), ('All of it?', 'scene-s1'), ('All of it?', 'scene-s2')})
        inbox.choose(p, 'tale', n['id'], 0, 'Blue', 'Me')
        self.assertEqual(inbox.answers(p)[f'tale#{n["id"]}.0']['title'], 'Which door?')
        for bad in ({'shot': 'S1-window'}, {'shot': 'S1-door', 'picture': '9'}, {'line': 'l3'}):
            with self.assertRaises(store.RetakeError):
                filmmap.ask(p, 'S1', 'x', choices='a | b', **bad)
        with self.assertRaises(store.RetakeError):
            filmmap.ask(p, 'S1', 'x', choices='only one')

    def test_a_board_that_was_taken_over_keeps_its_notes_on_the_new_shots(self):
        self.put('tale.script.json', {'lines': [{'id': 'l1', 'kind': 'say', 'text': 'Once.'}]})
        self.put('old.script.json', {'shots': [{'id': '1', 'images': ['a.png']}], 'lines': []})
        self.put('new.board.json', {'scene': 'S1', 'shots': [{'id': 'S1-door', 'covers': ['l1'], 'pictures': ['b.png']}]})
        self.put('replaced.json', {'old': {'by': 'new', 'shots': {'1': 'S1-door'}}})
        self.put('film-map.json', {'parts': [{'id': '1', 'scenes': [{'id': 'S1', 'script': 'tale', 'from': 'l1', 'to': 'l1'}]}]})
        got = filmmap.build(self.project, 'scene-s1')
        self.assertEqual([c['id'] for c in got['doc']['shots']], ['new~S1-door'])
        self.assertEqual(got['doc']['scene']['asks'], ['new', 'old'])
        note = filmmap.place(self.project, got, 'old', {'id': 4, 'version': 0, 'shot': '1'})
        self.assertEqual((note['shot'], note['num']), ('new~S1-door', 4))

    def test_a_boards_pictures_are_not_items_of_their_own(self):
        Path(self.box, 'door.png').write_bytes(b'x')
        Path(self.box, 'loose.png').write_bytes(b'x')
        self.put('house.board.json', {'scene': 'S1', 'shots': [{'id': 'S1-door', 'pictures': ['door.png']}]})
        self.assertEqual(list(inbox.files()), ['loose'])

    def test_dropping_a_question_leaves_the_notes_alone(self):
        Path(self.box, 'room_v1.png').write_bytes(b'x')
        store.add_note(self.project, 'room', text='Warmer.', author='R', version=1)
        inbox.discard(self.project, 'room', by='R', question=True)
        self.assertEqual(store.read_notes(self.project, 'room')['notes'][0]['status'], 'open')
        inbox.discard(self.project, 'room', by='R', undo=True)
        self.assertEqual(inbox.answers(self.project)['room#discard']['choice'], inbox.BACK)

    def test_a_clip_runs_over_the_shots_it_covers(self):
        Path(self.box, 'a.png').write_bytes(b'x')
        Path(self.box, 'b.png').write_bytes(b'x')
        Path(self.box, 'c.png').write_bytes(b'x')
        self.put('tale.script.json', {'lines': [{'id': f'l{i}', 'kind': 'say', 'text': f'Line {i}.'} for i in range(1, 4)]})
        self.put('board.board.json', {'scene': 'S1', 'shots': [
            {'id': 'S1-one', 'title': 'One', 'covers': ['l1'], 'pictures': ['a.png'], 'secs': 2},
            {'id': 'S1-two', 'title': 'Two', 'covers': ['l2'], 'pictures': ['b.png'], 'secs': 2, 'clip': 'drive.mp4', 'clip_to': 'S1-three'},
            {'id': 'S1-three', 'title': 'Three', 'covers': ['l3'], 'pictures': ['c.png'], 'secs': 2},
            {'id': 'S1-four', 'title': 'Four', 'covers': [], 'silent': True, 'pictures': ['c.png'], 'secs': 2}]})
        self.put('film-map.json', {'parts': [{'id': '1', 'scenes': [{'id': 'S1', 'title': 'One', 'script': 'tale', 'from': 'l1', 'to': 'l3'}]}]})
        shots = filmmap.build(self.project, 'scene-s1')['doc']['shots']
        self.assertEqual([(s.get('clip'), s.get('clip_base'), s.get('clip_from'), s.get('clip_len')) for s in shots],
                         [(None, None, None, None), ('drive.mp4', 'board~S1-two', 0.0, 2.0), ('drive.mp4', 'board~S1-two', 2.0, 2.0), (None, None, None, None)])
        # a board note whose shot was renamed still follows its picture
        note = filmmap.place(self.project, filmmap.build(self.project, 'scene-s1'), 'tale', {'id': 1, 'version': 0, 'shot': 'board~S1-old', 'pic': 'b.png', 'into': 0.7})
        self.assertEqual((note['shot'], note['pic'], note['into']), ('board~S1-two', 'b.png', 0.7))

    def test_a_line_changed_by_someone_else_shows_what_it_was(self):
        self.put('tale.script.json', {'lines': [{'id': 'l1', 'kind': 'say', 'text': 'New.', 'earlier': [{'was': 'Old.', 'who': 'Writer'}]}]})
        self.put('film-map.json', {'parts': [{'id': '1', 'scenes': [{'id': 'S1', 'script': 'tale', 'from': 'l1', 'to': 'l1'}]}]})
        self.put('why.json', [{'line': 'l1', 'why': 'Plainer.'}])
        line = filmmap.build(self.project, 'scene-s1', 'Reader')['doc']['lines'][0]
        self.assertEqual((line['parts'], line['why']), ([['-', 'Old.'], ['+', 'New.']], 'Plainer.'))
        self.assertEqual(filmmap.overview(self.project, 'Reader')['parts'][0]['scenes'][0]['news'], 1)


if __name__ == '__main__':
    unittest.main()

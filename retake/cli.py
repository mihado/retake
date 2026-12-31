"""retake: frame-accurate video review between people and AI agents.

  retake new "Acme launch" ~/Videos/acme      make a project from a folder of videos
  retake start [--share]                       run the server in the background (and the outside link)
  retake open                                  open your projects in the browser (lets this browser in)
  retake share | unshare                       turn the outside link on / off
  retake link <project>                        the link to send to the client
  retake projects | videos <project>
  retake notes <project> [--video V] [--status todo|open|fixed|approved|still_there|all] [--json]
  retake reply <project> <video> <note> "what changed" [--fixed] [--version N] [--as Claude]
  retake ask <project> <scene|item> "question" --choices "A | B" [--shot S3-bowl | --line p2-061]   open a question with buttons
  retake status <project> <video> <note> open|fixed|approved|still_there
  retake publish <file> --project P [--video V] [--move]   add a file as the next version
  retake serve [--port 8780] [--share]         run the server in this terminal
  retake stop                                  stop the background server and the outside link
  retake mcp                                   MCP server on stdio, for Claude Code and other agents
  retake service install|uninstall             start Retake when you log in (macOS only)
"""
from __future__ import annotations

import argparse
import json
import os
import plistlib
import subprocess
import sys
import time
import urllib.request
import webbrowser

from . import __version__, store, tunnel

LABEL = 'net.marcai.retake'


def port() -> int:
    return int(tunnel.config().get('port') or os.environ.get('RETAKE_PORT') or 8780)


def running(p: int | None = None) -> bool:
    try:
        with urllib.request.urlopen(f'http://127.0.0.1:{p or port()}/static/icon.svg', timeout=2) as r:
            return r.status == 200
    except Exception:
        return False


def start_background(share=False) -> None:
    if running():
        if share:
            tunnel.start(port())
        return
    os.makedirs(tunnel.LOGDIR, exist_ok=True)
    log = open(os.path.join(tunnel.LOGDIR, 'server.log'), 'a')
    pkg_parent = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    env = dict(os.environ, PYTHONPATH=pkg_parent + os.pathsep + os.environ.get('PYTHONPATH', ''))
    subprocess.Popen([sys.executable, '-m', 'retake', 'serve', '--port', str(port())], stdout=log, stderr=log,
                     stdin=subprocess.DEVNULL, start_new_session=True, env=env)
    for _ in range(40):
        if running():
            break
        time.sleep(0.25)
    else:
        raise store.RetakeError(f'The server did not start. Log: {os.path.join(tunnel.LOGDIR, "server.log")}')
    if share:
        tunnel.start(port())


def links(p: dict) -> dict:
    st = tunnel.status()
    return {'local': f'http://localhost:{port()}/p/{p["token"]}/',
            'outside': f'{st["url"]}/p/{p["token"]}/' if st['on'] else None}


def fmt_t(t):
    if t is None:
        return ''
    m = int(t // 60)
    return f'{m:02d}:{t - m * 60:05.2f}'


def still_thinking(p: dict):
    from . import drafts, inbox
    for line in inbox.discards(p):
        print(line, file=sys.stderr)
    n = drafts.count(p)
    if n:
        print(f'{n} not sent yet, the reviewer is still thinking.', file=sys.stderr)


def print_notes(p: dict, videos: list, status: str, as_json: bool):
    out, shown = [], 0
    for v in videos:
        data = store.read_notes(p, v['id'])
        ns = [n for n in data['notes'] if status == 'all' or n['status'] == status or
              (status == 'todo' and n['status'] in ('open', 'still_there'))]
        if not ns:
            continue
        shown += len(ns)
        if as_json:
            for n in ns:
                n = dict(n, video=v['id'], image_path=os.path.join(p['folder'], n['image']) if n.get('image') else None)
                out.append(n)
            continue
        print(f'\n{p["title"]} · {v["title"]}  [{v["id"]}]  latest: v{v["latest"]}')
        for n in ns:
            when = fmt_t(n['t']) + (f' → {fmt_t(n["t2"])}' if n.get('t2') is not None else '')
            fr = f'frame {n.get("frame")}' + (f'–{n.get("frame2")}' if n.get('frame2') is not None else '')
            extra = []
            if n.get('pin'):
                extra.append(f'point {round(n["pin"][0] * 100)}% from left, {round(n["pin"][1] * 100)}% from top')
            if n.get('drawing'):
                extra.append(f'{len(n["drawing"])} drawing(s)')
            print(f'  #{n["id"]} [{when} · {fr} · on v{n["version"]}] {n["status"]}' +
                  (f' (fixed in v{n["fixed_in"]})' if n.get('fixed_in') else '') + f' · {n.get("author", "")}')
            if n['status'] == 'discarded':
                why = (n.get('discarded') or {}).get('why')
                print(f'     DISCARDED: undo it, don\'t make another version' + (f' · why: {why}' if why else ''))
            print(f'     {n["text"]}')
            if n.get('line_id') is not None:
                print(f'     on line {n["line_id"]}: {n.get("line", "")}')
            if n.get('shot') is not None:
                board, _, num = str(n['shot']).rpartition('.')
                print(f'     on {board + ", " if board else ""}shot {num}: {n.get("line", "")}')
            if n.get('wording'):
                print(f'       proposed: {n["wording"]}')
            if n.get('pause_before') is not None:
                print(f'       proposed pause before: {n["pause_before"]} s')
            if extra:
                print(f'     ({"; ".join(extra)})')
            if n.get('image'):
                print(f'     image: {os.path.join(p["folder"], n["image"])}')
            for r in n.get('replies', []):
                if r.get('text') or r.get('wording'):
                    print(f'     ↳ {r["author"]}: {r["text"]}')
                if r.get('wording'):
                    print(f'       proposed: {r["wording"]}')
                if r.get('say_as'):
                    print(f'       say it: {r["say_as"]}')
                if r.get('attach'):
                    print('       attached: ' + ', '.join(f'{x["label"]} ({x["kind"]})' for x in r['attach']))
                if r.get('choices'):
                    print('       choices: ' + ' | '.join(r['choices']))
                if r.get('see'):
                    print(f'       see: {r["see"]}')
    if as_json:
        print(json.dumps(out, ensure_ascii=False, indent=1))
    elif not shown:
        print(f'No {status} notes.' if status != 'todo' else 'Nothing to do: no open notes.')


def service(action: str):
    if sys.platform != 'darwin':
        raise store.RetakeError('`retake service` uses launchd, so it is macOS only. On Linux, run `retake serve --share` '
                                'from a systemd user service or similar.')
    path = os.path.expanduser(f'~/Library/LaunchAgents/{LABEL}.plist')
    if action == 'install':
        pkg_parent = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        os.makedirs(tunnel.LOGDIR, exist_ok=True)
        plist = {'Label': LABEL, 'RunAtLoad': True, 'KeepAlive': True,
                 'ProgramArguments': [sys.executable, '-m', 'retake', 'serve', '--port', str(port()), '--share'],
                 'EnvironmentVariables': {'PYTHONPATH': pkg_parent,
                                          'PATH': '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin'},
                 'StandardOutPath': os.path.join(tunnel.LOGDIR, 'server.log'),
                 'StandardErrorPath': os.path.join(tunnel.LOGDIR, 'server.log')}
        subprocess.run(['launchctl', 'bootout', f'gui/{os.getuid()}', path], capture_output=True)
        if running():
            stop_server()     # the tunnel keeps running, so client links keep working
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as fh:
            plistlib.dump(plist, fh)
        subprocess.run(['launchctl', 'bootstrap', f'gui/{os.getuid()}', path], check=False)
        print('Retake now starts when you log in, with the outside link on.')
    elif action == 'uninstall':
        subprocess.run(['launchctl', 'bootout', f'gui/{os.getuid()}', path], capture_output=True)
        if os.path.exists(path):
            os.remove(path)
        print('Retake no longer starts by itself.')
    else:
        print('installed' if os.path.exists(path) else 'not installed')


def stop_server():
    st = store.jload(tunnel.STATE, {})
    if tunnel.alive(st.get('server_pid')):
        tunnel.with_kill(st['server_pid'])
        for _ in range(40):
            if not running():
                break
            time.sleep(0.25)


def stop_all():
    tunnel.stop()
    stop_server()


def main(argv=None):
    ap = argparse.ArgumentParser(prog='retake', description='Frame-accurate video review between people and AI agents.',
                                 formatter_class=argparse.RawDescriptionHelpFormatter, epilog=__doc__)
    ap.add_argument('--version', action='version', version=f'retake {__version__}')
    sub = ap.add_subparsers(dest='cmd')
    s = sub.add_parser('serve'); s.add_argument('--port', type=int); s.add_argument('--share', action='store_true')
    s = sub.add_parser('start'); s.add_argument('--share', action='store_true')
    sub.add_parser('stop'); s = sub.add_parser('open'); s.add_argument('--print-url', action='store_true', help=argparse.SUPPRESS)
    sub.add_parser('share'); sub.add_parser('unshare'); sub.add_parser('mcp')
    s = sub.add_parser('new'); s.add_argument('title'); s.add_argument('folder')
    sub.add_parser('projects')
    s = sub.add_parser('link'); s.add_argument('project')
    s = sub.add_parser('newlink', help='make a new secret link for a project (the old one stops working)'); s.add_argument('project')
    s = sub.add_parser('videos'); s.add_argument('project')
    s = sub.add_parser('notes'); s.add_argument('project'); s.add_argument('--video'); s.add_argument('--status', default='todo')
    s.add_argument('--json', action='store_true')
    s = sub.add_parser('reply'); s.add_argument('project'); s.add_argument('video'); s.add_argument('note', type=int)
    s.add_argument('text'); s.add_argument('--fixed', action='store_true'); s.add_argument('--version', type=int)
    s.add_argument('--as', dest='author', default='Agent')
    s.add_argument('--wording', default='', help='new words proposed for the line of a script; the reviewer can hear and use them')
    s.add_argument('--attach', action='append', default=[], metavar='[LABEL=]FILE', help='a sound, picture or film to show in the reply; repeat for more')
    s.add_argument('--choices', default='', help='"A | B | C": buttons under the reply; the tap lands in `retake answers`')
    s.add_argument('--see', default='', help='an item to link to; the reviewer can come back to this spot')
    s.add_argument('--say-as', default='', help='how the voice should say the line of a script; the written words stay')
    s = sub.add_parser('ask', help='open a question with buttons on a scene, a shot or a line')
    s.add_argument('project'); s.add_argument('item', help='a scene (S18), a script or board, or any item'); s.add_argument('text')
    s.add_argument('--choices', required=True, help='"A | B | C"'); s.add_argument('--shot', default='', help='e.g. S18-counts'); s.add_argument('--line', default='', help='e.g. p7-001')
    s.add_argument('--picture', help='the picture of the shot it is about: a number from 1, or the file name')
    s.add_argument('--attach', action='append', default=[], metavar='[LABEL=]FILE', help='a label that is also a choice gets its button beside it')
    s.add_argument('--see', default=''); s.add_argument('--as', dest='author', default='Agent')
    s = sub.add_parser('propose', help='suggest other words or a pause on a line of a script')
    s.add_argument('project'); s.add_argument('item', nargs='?'); s.add_argument('line', nargs='?')
    s.add_argument('--wording', default=''); s.add_argument('--pause-before', type=float); s.add_argument('--why', default='')
    s.add_argument('--as', dest='author', default='Agent')
    s.add_argument('--file', help='many at once: a JSON list of {item, line, wording, pause_before, why, was}; `was` must still be the line')
    s = sub.add_parser('name', help='a title for an item that is not on the list')
    s.add_argument('project'); s.add_argument('item'); s.add_argument('title')
    s = sub.add_parser('round', help='what the reviewer sent together: the last round, or one by number')
    s.add_argument('project'); s.add_argument('number', nargs='?', type=int)
    s = sub.add_parser('url', help='the address people open this server by, for the links `reply` prints')
    s.add_argument('project'); s.add_argument('address')
    s = sub.add_parser('agent', help="who answers the reviewer: the name the page asks them by")
    s.add_argument('project'); s.add_argument('who')
    s = sub.add_parser('status'); s.add_argument('project'); s.add_argument('video'); s.add_argument('note', type=int)
    s.add_argument('status', choices=store.STATUSES)
    s = sub.add_parser('publish'); s.add_argument('file'); s.add_argument('--project', required=True)
    s.add_argument('--video'); s.add_argument('--move', action='store_true')
    s.add_argument('--json', dest='film', help="the film's json: shots, lines, at"); s.add_argument('--json-en', dest='film_en')
    s = sub.add_parser('fixed', help='mark a note fixed, say what changed and where to look')
    s.add_argument('project'); s.add_argument('video'); s.add_argument('note', type=int); s.add_argument('text')
    s.add_argument('--at', help='where to look in the fixed version, e.g. 1:09.5'); s.add_argument('--version', type=int)
    s.add_argument('--shot', help="storyboard: the shot to look at, e.g. S3-bowl"); s.add_argument('--picture', help='and its picture: a number from 1, or the file name')
    s.add_argument('--as', dest='author', default='Agent')
    s = sub.add_parser('answers', help='the choices tapped on the page'); s.add_argument('project'); s.add_argument('--take', help='item id: acted on, it can no longer be changed')
    s = sub.add_parser('take', help="say who is fixing a note ('' to clear)")
    s.add_argument('project'); s.add_argument('video'); s.add_argument('note', type=int); s.add_argument('who')
    s = sub.add_parser('service'); s.add_argument('action', choices=['install', 'uninstall', 'status'])
    a = ap.parse_args(argv)

    try:
        if a.cmd in ('notes', 'videos', 'fixed', 'take', 'answers'):
            from . import inbox
            if inbox.source():      # first take in whatever has changed in the folder
                inbox.listing(store.get_project(a.project))
        if a.cmd is None:
            ap.print_help()
        elif a.cmd == 'serve':
            from . import server
            server.serve(a.port or port(), share=a.share)
        elif a.cmd == 'mcp':
            from . import mcp
            mcp.run()
        elif a.cmd == 'start':
            start_background(a.share)
            print(f'Retake is running: http://localhost:{port()}/  (first time in a browser: retake open)')
            if a.share:
                print(f'Outside link: {tunnel.status()["url"]}')
        elif a.cmd == 'open':
            start_background(False)
            url = f'http://localhost:{port()}/?key={store.owner_key()}'
            if a.print_url:  # used by the Mac app, which shows the dashboard in its own window
                print(url)
            elif not webbrowser.open(url):
                print(f'Open this address in your browser (it is private, do not share it):\n  {url}')
            else:
                print('Opened Retake in your browser. That browser can now see your projects.')
        elif a.cmd == 'stop':
            stop_all()
            print('Stopped. No one outside can open the links now.')
        elif a.cmd == 'share':
            start_background(False)
            st = tunnel.start(port())
            print(f'Outside link is on: {st["url"]}')
            for p in store.load_projects().values():
                if p.get('active', True):
                    print(f'  {p["title"]}: {links(p)["outside"]}')
            if not st.get('fixed'):
                print('Note: this address changes when the tunnel restarts (for example after a reboot).')
        elif a.cmd == 'unshare':
            tunnel.stop()
            print('Outside link is off.')
        elif a.cmd == 'new':
            p = store.create_project(a.title, a.folder)
            l = links(p)
            print(f'Project "{p["title"]}" ({p["id"]}) ready.\n  On this computer: {l["local"]}')
            print(f'  For the client:   {l["outside"] or "turn on the outside link first: retake share"}')
        elif a.cmd == 'projects':
            for p in store.load_projects().values():
                vids = store.scan(p, with_probe=False)
                todo = sum(store.summary(p, v['id'])['pending'] for v in vids)
                print(f'{p["id"]:<24} {p["title"]}  · {len(vids)} videos · {todo} to do · {p["folder"]}')
        elif a.cmd == 'link':
            p = store.get_project(a.project)
            l = links(p)
            print(l['outside'] or f'{l["local"]}   (outside link is off: retake share)')
        elif a.cmd == 'newlink':
            p = store.new_token(store.get_project(a.project)['id'])
            print(f'New link: {links(p)["outside"] or links(p)["local"]}  (the old one no longer opens)')
        elif a.cmd == 'videos':
            p = store.get_project(a.project)
            for v in store.scan(p):
                s = store.summary(p, v['id'])
                vers = ', '.join(f'v{x["v"]} {x["file"]} ({x["fps"]} fps, {x["duration"]} s)' for x in v['versions'])
                print(f'{v["id"]:<28} {s["pending"]} to do, {s["fixed"]} fixed · {vers}')
        elif a.cmd == 'notes':
            p = store.get_project(a.project)
            vids = [store.get_video(p, a.video, with_probe=False)] if a.video else store.scan(p, with_probe=False)
            print_notes(p, vids, a.status, a.json)
            still_thinking(p)
        elif a.cmd == 'reply':
            p = store.get_project(a.project)
            n = store.reply_note(p, a.video, a.note, text=a.text, author=a.author, fixed=a.fixed, fixed_in=a.version, wording=a.wording, attach=a.attach, choices=a.choices, see=a.see, say_as=a.say_as)
            print(f'Note #{n["id"]}: {n["status"]}' + (f' (fixed in v{n["fixed_in"]})' if n.get('fixed_in') else ''))
            base = os.environ.get('RETAKE_URL') or p.get('url') or 'http://localhost:8780'
            print(f'{base.rstrip("/")}/p/{p["token"]}/#/{a.video}/note/{n["id"]}')
        elif a.cmd == 'ask':
            from . import filmmap
            p = store.get_project(a.project)
            n, item, page = filmmap.ask(p, a.item, a.text, choices=a.choices, shot=a.shot, line=a.line, picture=a.picture, author=a.author, attach=a.attach, see=a.see)
            print(f'Asked: {item} note #{n["id"]}, answer in `retake answers` as {item}#{n["id"]}.0')
            base = os.environ.get('RETAKE_URL') or p.get('url') or 'http://localhost:8780'
            print(f'{base.rstrip("/")}/p/{p["token"]}/#/{page}/note/{n["id"]}')
        elif a.cmd == 'propose':
            from . import inbox, script
            p = store.get_project(a.project)
            todo = store.jload(a.file, None) if a.file else [{'item': a.item, 'line': a.line, 'wording': a.wording, 'pause_before': a.pause_before, 'why': a.why}]
            if not isinstance(todo, list):
                raise store.RetakeError('The file is not a JSON list.')
            found, left = inbox.files(), 0
            for x in todo:
                stem = next((s for s in found if inbox.vid_of(s) == x['item']), None)
                if stem:      # a part nobody has opened yet
                    inbox.sync(p, stem, found[stem])
                video = store.get_video(p, x['item'])
                d = script.load(p, store.version_of(video, None))
                line = d and script.line_of(d, x['line'])
                if x.get('was') and (not line or ' '.join(x['was'].split()) != ' '.join(str(line.get('text') or '').split())):
                    print(f'NOT put: {x["item"]} {x["line"]} no longer says what the proposal was written for')
                    left += 1
                    continue
                n = script.propose(p, x['item'], x['line'], why=x.get('why') or '', wording_=x.get('wording') or '',
                                   pause_before=x.get('pause_before'), author=a.author)
                print(f'{x["item"]} {x["line"]}: note #{n["id"]}' + (' wording' if n.get('wording') else '') + (f' pause {n["pause_before"]} s' if 'pause_before' in n else ''))
            if left:
                sys.exit(1)
        elif a.cmd == 'name':
            p = store.get_project(a.project)
            store.update_project(p['id'], titles=p.get('titles', {}) | {a.item: a.title[:120]})
            print(f'{a.item}: {a.title}')
        elif a.cmd == 'round':
            from . import drafts
            p = store.get_project(a.project)
            all_ = drafts.rounds(p)
            got = next((r for r in all_ if r['n'] == a.number), None) if a.number else (all_[-1] if all_ else None)
            if not got:
                print('No round has been sent.')
            else:
                print(f'Round {got["n"]} · {got["at"]} · {got["by"]} · {len(got["items"])} items')
                for i, x in enumerate(got['items'], 1):
                    note = f' #{x["note"]}' if x.get('note') else ''
                    where = f' on {x["where"]}' if x['where'] else ''
                    print(f'{i:>3}. {x["item"]} · {x["kind"]}{note}{where}: {x["text"]}')
            still_thinking(p)
        elif a.cmd == 'url':
            store.update_project(store.get_project(a.project)['id'], url=a.address.rstrip('/'))
            print(a.address)
        elif a.cmd == 'agent':
            store.update_project(store.get_project(a.project)['id'], agent=a.who.strip()[:40])
            print(a.who)
        elif a.cmd == 'status':
            n = store.set_status(store.get_project(a.project), a.video, a.note, a.status)
            print(f'Note #{n["id"]}: {n["status"]}')
        elif a.cmd == 'publish':
            p = store.get_project(a.project)
            r = store.publish(p, a.file, a.video, a.move, {'vi': a.film, 'en': a.film_en})
            if not a.film:
                print('Warning: no --json. Notes will be matched to this version by the second, not by the moment.')
            print(f'Published {r["file"]} as version {r["version"]} of "{r["video"]}". It is already in the client link.')
        elif a.cmd == 'service':
            service(a.action)
        elif a.cmd == 'answers':
            from . import inbox
            p = store.get_project(a.project)
            from . import script
            if a.take:
                took = script.take(p, a.take)
                if a.take in inbox.answers(p) or not took:
                    inbox.take(p, a.take)
            for k, x in inbox.answers(p).items():
                if k.endswith('#discard'):
                    said = f'DISCARDED: {inbox.UNDO_IT}' if x['choice'] == inbox.GONE else 'brought back: it is wanted again'
                    print(f'{k:<28} {said}  {x["at"]}  {x.get("by") or ""}  {"taken" if x.get("taken") else "new"}  · {x["title"]}' + (f' · why: {x["why"]}' if x.get('why') else ''))
                    continue
                print(f'{k:<28} {x["choice"]:<16} {x["at"]}  {x.get("by") or ""}  {"taken" if x.get("taken") else "new"}  · {x["title"]}')
            for k, lines in script.all_wording(p).items():
                for n, x in lines.items():
                    for name in ('pause_before', 'secs'):
                        if name in x:
                            print(f'{k:<28} line {n:<6} {name:<14} {x[name]} s  {"taken" if x.get("taken") else "new"}  · {x.get("was", "")[:60]}')
                    if x.get('own'):
                        print(f'{k:<28} line {n:<6} own wording    {x["at"]}  {x.get("by") or ""}  {"taken" if x.get("taken") else "new"}')
                        print(f'     was: {x["was"]}\n     now: {x["own"]}')
            for k, lines in script.everything(p).items():
                for n, x in lines.items():
                    if x.get('verdict'):
                        print(f'{k:<28} line {n:<6} {"good" if x["verdict"] == "good" else "keep the old":<14} {x["at"]}  {x.get("by") or ""}  {"taken" if x.get("taken") else "new"}  · {x["text"][:60]}')
            still_thinking(p)
        elif a.cmd == 'take':
            n = store.take_note(store.get_project(a.project), a.video, a.note, a.who)
            print(f'Note #{n["id"]}: {n.get("taken_by") or "nobody"} is fixing it')
        elif a.cmd == 'fixed':
            at = None
            if a.at:
                m, _, s = a.at.rpartition(':')
                at = int(m or 0) * 60 + float(s)
            n = store.fixed_note(store.get_project(a.project), a.video, a.note, a.text, author=a.author,
                                 version=a.version, at=at, shot=a.shot, picture=a.picture)
            print(f'Note #{n["id"]}: fixed in v{n["fixed_in"]}' + (f', look at {a.at}' if a.at else '') + (f', look at {a.shot or "its shot"} picture {a.picture or 1}' if a.shot or a.picture else ''))
    except store.RetakeError as e:
        print(f'retake: {e}', file=sys.stderr)
        return 1
    return 0

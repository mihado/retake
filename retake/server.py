"""Retake web server. Listens only on 127.0.0.1; the outside world reaches it through the tunnel.

Two kinds of visitor:
- the owner, on this computer (http://localhost:<port>/): sees every project, turns the outside link on and off,
  can delete any note. Three things must all be true: a local Host header, no proxy headers, and the owner
  cookie, which a browser only gets from `retake open` (a one-time link with the secret in ~/.retake/owner.key).
- a guest with a project link (/p/<secret token>/): sees only that project's videos, writes notes,
  deletes only the notes their browser wrote, approves or reopens fixes. Writes are rate limited.
"""
from __future__ import annotations

import collections
import hmac
import hashlib
import json
import mimetypes
import os
import pickle
import re
import secrets
import sys
import threading
import time
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote, unquote, urlparse

from . import drafts, film, filmmap, history, inbox, mcp, media, script, store, tunnel, voice


import faulthandler, signal
faulthandler.register(signal.SIGUSR1, all_threads=True)      # kill -USR1: what is every thread doing right now?


_stamp_names: dict = {}
_stamp_cache: dict = {}


def _stamp_dir_names(d: str) -> list:
    try:
        m = os.stat(d).st_mtime_ns
    except OSError:
        return []
    got = _stamp_names.get(d)
    if got is not None and got[0] == m:
        return got[1]
    try:
        names = [n for n in os.listdir(d) if n.endswith('.json')]
    except OSError:
        names = []
    if len(_stamp_names) > 100:
        _stamp_names.clear()
    _stamp_names[d] = (m, names)
    return names


def _project_stamp(p: dict) -> tuple:
    """A cheap signature of the files that change what the overview, listing and project answer say."""
    folder = p.get('folder') or ''
    got = _stamp_cache.get(folder)
    now = time.monotonic()
    if got is not None and now - got[0] < 0.5:
        return got[1]
    try:
        src = inbox.source() or folder
    except Exception:
        src = folder
    dirs = (folder, os.path.join(folder, 'review'), src, os.path.join(src, 'versions'), os.path.join(src, 'en'))
    vals = []
    for d in dirs:
        try:
            st = os.stat(d)
            vals.append((d, st.st_mtime_ns, st.st_size))
        except OSError:
            vals.append((d, 0, 0))
    for d in dirs:
        for n in _stamp_dir_names(d):
            try:
                st = os.stat(os.path.join(d, n))
                vals.append((d, n, st.st_mtime_ns, st.st_size))
            except OSError:
                pass
    out = tuple(vals)
    if len(_stamp_cache) > 200:
        _stamp_cache.clear()
    _stamp_cache[folder] = (now, out)
    return out


class Shared:
    """One answer for everybody who asks within a few seconds. Working out the film and the list takes a second, and every open tab asks every four: on 1 January the page stood still.
    Asked at the same moment, it's worked out once and the others wait for it. Anything saved (POST) throws it away"""
    def __init__(self, f, secs=5.0, stamped=False):
        self.f, self.secs, self.got, self.guard, self.age, self.stamped = f, secs, {}, threading.Lock(), 0, stamped

    def __call__(self, p, *a, **k):
        key = (p.get('id') or p.get('folder'), p.get('folder'), *a, *sorted(k.items()))
        stamp = _project_stamp(p) if self.stamped else None
        with self.guard:
            lock = self.got.setdefault(key, [threading.Lock(), 0, None, -1, None])
        with lock[0]:
            fresh = lock[3] == self.age and ((self.stamped and lock[4] == stamp) or (not self.stamped and time.time() - lock[1] <= self.secs))
            if not fresh:
                lock[2], lock[1], lock[3], lock[4] = pickle.dumps(self.f(p, *a, **k), -1), time.time(), self.age, stamp
            return pickle.loads(lock[2])

    def forget(self):
        self.age += 1


_overview, _listing = Shared(filmmap.overview, stamped=True), Shared(inbox.listing, stamped=True)
_lists: dict = {}
_scene_prev_cache: dict = {}
_scene_prev_locks: dict = {}
_scene_prev_guard = threading.Lock()
_build = Shared(filmmap.build, stamped=True)      # asked again for every single picture of a scene
_scan_real = store.scan
_scan_got: dict = {}


class _ScanShared:
    """store.scan shared for two seconds, keyed by project folder and its mtime so editing files is seen."""
    age = 0
    def __call__(self, p, *a, **k):
        folder = p.get('folder') or ''
        try:
            sig = (folder, os.stat(folder).st_mtime_ns)
        except OSError:
            sig = (folder, 0)
        key = (sig, a, *sorted(k.items()))
        with _scan_guard:
            now = time.time()
            had = _scan_got.get(key)
            if had and now - had[0] <= 2.0:
                return pickle.loads(had[1])
            val = _scan_real(p, *a, **k)
            raw = pickle.dumps(val, -1)
            if len(_scan_got) > 200:
                _scan_got.clear()
            _scan_got[key] = (now, raw)
            return pickle.loads(raw)
    def forget(self):
        with _scan_guard:
            _scan_got.clear()


_scan_guard = threading.Lock()
store.scan = _ScanShared()      # every picture and every line asks which videos there are

for _t, _e in (('image/webp', '.webp'), ('image/avif', '.avif'), ('audio/mp4', '.m4a'), ('audio/wav', '.wav')):
    mimetypes.add_type(_t, _e)

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'web')
DEFAULT_PORT = 8780
MAX_BODY = 12 * 1024 * 1024
TOKEN_PATH = re.compile(r'^/p/([A-Za-z0-9_-]{16,64})(/.*)?$')
STATIC = {'grafite.css', 'timing.js', 'script.js', 'scene.js', 'review.js', 'review.css', 'icon.svg'}
# the new page (ui/dist), cut over by kind of page: scene, clip, picture, front -> old | new
UI_DIST = os.path.realpath(os.environ.get('RETAKE_UI') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'ui', 'dist'))
PAGE_KINDS = ('scene', 'clip', 'picture', 'front', 'sheets')


def page_settings() -> dict:
    """Which page kind is served by the new build. data/pages.json, overridden by RETAKE_PAGES=scene=new,front=old."""
    out = {k: 'old' for k in PAGE_KINDS}
    try:
        with open(os.path.join(store.HOME, 'pages.json'), encoding='utf-8') as fh:
            data = json.load(fh)
        if isinstance(data, dict):
            for k in PAGE_KINDS:
                val = data.get(k)
                if val not in ('old', 'new') and k == 'sheets':
                    val = data.get('shot-sheets', data.get('shots'))
                if val in ('old', 'new'):
                    out[k] = val
    except (OSError, ValueError):
        pass
    alias = {'shot-sheets': 'sheets', 'shots': 'sheets'}
    for part in os.environ.get('RETAKE_PAGES', '').split(','):
        k, _, v = part.partition('=')
        k = alias.get(k.strip(), k.strip())
        if k in out and v.strip() in ('old', 'new'):
            out[k] = v.strip()
    return out
# guest writes (notes, replies, status changes, deletes): per visitor, and for the whole link
LIMITS = {'visitor': (30, 60.0), 'link': (120, 60.0)}
VOICE_LIMIT = (1500, 600.0)      # new lines the voice makes for one link; what is kept costs nothing


class RateLimit:
    def __init__(self):
        self.hits = collections.defaultdict(collections.deque)
        self.lock = threading.Lock()

    def allow(self, key, limit: int, window: float) -> bool:
        now = time.monotonic()
        with self.lock:
            q = self.hits[key]
            while q and q[0] <= now - window:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            if len(self.hits) > 5000:       # forget idle visitors
                for k in [k for k, v in self.hits.items() if not v or v[-1] <= now - window]:
                    del self.hits[k]
            return True


RATE = RateLimit()


_app: list = [None, '']


def app_version() -> str:
    """Changes when the page's own files do, so an open page can say so."""
    files = [os.path.join(WEB, f) for f in sorted(os.listdir(WEB))]
    stamp = tuple(os.path.getmtime(f) for f in files)
    if _app[0] != stamp:
        h = hashlib.sha1()
        for f in files:
            with open(f, 'rb') as fh:
                h.update(fh.read())
        _app[:] = [stamp, h.hexdigest()[:12]]
    return _app[1]


def project_payload(p: dict, outside: str | None) -> dict:
    vids = store.scan(p, with_probe=False)
    out = {'id': p['id'], 'title': p['title'], 'folder': p['folder'], 'videos': len(vids),
           'local': f'/p/{p["token"]}/', 'link': f'{outside}/p/{p["token"]}/' if outside else None,
           'pending': 0, 'fixed': 0, 'updated': max([v['updated'] for v in vids] + [0])}
    for v in vids:
        s = store.summary(p, v['id'])
        out['pending'] += s['pending']
        out['fixed'] += s['fixed']
    return out


def project_view(p: dict, by: str, owner: bool, app: str) -> dict:
    vids = store.scan(p)
    out = []
    for v in vids:
        vers = [{k: x.get(k) for k in ('v', 'fps', 'width', 'height', 'duration', 'added', 'audio', 'langs')} |
                {'ready': media.playable(p, v['id'], x) is not None, 'poster': media.poster_time(p, v['id'], x), 'strip': media.strip_info(p, v['id'], x),
                 'film': film.load(p, x) is not None, 'script': script.load(p, x) is not None} for x in v['versions']]
        for x in v['versions']:
            media.thumb(p, v['id'], x)
        out.append({'id': v['id'], 'title': v['title'], 'latest': v['latest'], 'versions': vers, 'kind': store.kind(v['versions'][-1]['file']),
                    'notes': store.summary(p, v['id']), 'notes_mtime': store.notes_mtime(p, v['id'])})
    for part in _overview(p, by).get('parts') or []:      # each scene is a thing to open
        for sc in part['scenes']:
            out.append({'id': filmmap.vid(sc['id']), 'title': f'{sc["id"]} · {sc["title"]}', 'latest': 1, 'kind': 'sound', 'notes': {'total': 0}, 'notes_mtime': 0,
                        'versions': [{'v': 1, 'script': True, 'ready': True}]})
    return {'title': p['title'], 'videos': out, 'owner': owner, 'app': app}


_project_shared = Shared(project_view, 5.0, stamped=True)
_lists_guard = threading.Lock()
_list_locks: dict = {}


class Handler(BaseHTTPRequestHandler):
    server_version = 'Retake'
    sys_version = ''
    protocol_version = 'HTTP/1.1'
    unread, bad_body = 0, False     # body bytes still waiting in the connection

    # ------------------------------------------------------------ basics
    def log_message(self, fmt, *args):
        if len(args) > 1 and str(args[1])[:1] in '45':
            sys.stderr.write('%s %s\n' % (time.strftime('%d/%m %H:%M:%S'), fmt % args))

    @property
    def port(self):
        return self.server.server_address[1]

    def local_host(self):
        return self.headers.get('Host', '') in {f'127.0.0.1:{self.port}', f'localhost:{self.port}'}

    def local_request(self):
        # requests that come through a tunnel carry these headers; local ones do not
        return self.local_host() and not (self.headers.get('Cf-Connecting-Ip') or self.headers.get('X-Forwarded-For')
                                          or self.headers.get('Forwarded') or self.headers.get('X-Real-Ip'))

    @property
    def cookie_name(self):
        return f'retake_owner_{self.port}'

    def has_owner_cookie(self):
        try:
            c = SimpleCookie(self.headers.get('Cookie') or '')
        except CookieError:
            return False
        m = c.get(self.cookie_name)
        return bool(m) and hmac.compare_digest(m.value, store.owner_key())

    def is_owner(self):
        # the Host and proxy headers alone are not enough: a proxy could rewrite Host to localhost
        return self.local_request() and self.has_owner_cookie()

    def visitor(self):
        fwd = (self.headers.get('X-Forwarded-For') or '').split(',')[0].strip()
        return self.headers.get('Cf-Connecting-Ip') or fwd or self.client_address[0]

    def host_ok(self):
        h = self.headers.get('Host', '')
        if self.local_host() or re.fullmatch(r'[a-z0-9-]+\.trycloudflare\.com', h):
            return True
        fixed = urlparse(tunnel.config().get('public_url') or '').netloc
        return bool(fixed) and h == fixed

    def origin_ok(self):
        o = self.headers.get('Origin')
        h = self.headers.get('Host', '')
        return o is None or o in {f'https://{h}', f'http://{h}'}

    # A connection is reused for the next request, so a body nobody read must never stay in it.
    def parse_request(self):
        self.unread, self.bad_body = 0, False
        if not super().parse_request():
            return False
        sizes = self.headers.get_all('Content-Length') or []
        if self.headers.get('Transfer-Encoding') or len(set(sizes)) > 1 or (sizes and not re.fullmatch(r'[0-9]{1,12}', sizes[0])):
            self.bad_body = True
        elif sizes:
            self.unread = int(sizes[0])
        return True

    def drop_body(self):
        while 0 < self.unread <= MAX_BODY:
            got = len(self.rfile.read(min(1 << 16, self.unread)))
            if not got:
                break
            self.unread -= got
        if self.unread or self.bad_body:
            self.unread, self.bad_body = 0, False
            self.send_header('Connection', 'close')     # also tells http.server to close it

    def end_headers(self):
        self.drop_body()
        if getattr(self, 'csp', None):
            self.send_header('Content-Security-Policy', self.csp)
            self.csp = None
        self.send_header('X-Robots-Tag', 'noindex, nofollow')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        super().end_headers()

    def send_bytes(self, b: bytes, ctype: str, code=200, cache='no-store'):
        if self.command == 'POST':      # before the answer goes out, so the page never reads the old list
            _overview.forget(), _listing.forget(), _build.forget(), store.scan.forget(), _project_shared.forget()
            _stamp_cache.clear()
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(b)))
        self.send_header('Cache-Control', cache)
        tag = getattr(self, '_etag', None)
        if tag:
            self.send_header('ETag', tag)
            self._etag = None
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(b)

    def send_json(self, obj, code=200):
        raw = json.dumps(obj, ensure_ascii=False).encode()
        if code == 200 and self.command in ('GET', 'HEAD'):
            tag = '"' + hashlib.sha1(raw).hexdigest() + '"'
            inm = self.headers.get('If-None-Match') or ''
            if tag in [x.strip() for x in inm.split(',')]:
                self.send_response(304)
                self.send_header('ETag', tag)
                self.send_header('Content-Length', '0')
                self.send_header('Cache-Control', 'no-cache')
                self.end_headers()
                return
            self._etag = tag
        self.send_bytes(raw, 'application/json; charset=utf-8', code)

    def fail(self, msg, code=400):
        self.send_json({'error': msg}, code)

    def not_found(self):
        page = ('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
                '<title>Retake</title><body style="font:16px/1.5 -apple-system,system-ui,sans-serif;background:#F0F0F3;'
                'color:#1D1D1F;display:grid;place-items:center;min-height:90vh;margin:0;padding:16px;text-align:center">'
                '<div><p style="font-weight:600;font-size:20px;margin:0 0 6px">Retake</p>'
                '<p style="margin:0;color:#5E5E63">This link is not valid or was turned off. Ask for a new one.<br>'
                'Este link não vale mais ou foi desligado. Peça um novo.</p></div>')
        self.send_bytes(page.encode(), 'text/html; charset=utf-8', 404)

    def body_json(self):
        n = self.unread
        if n <= 0 or n > MAX_BODY:
            raise store.RetakeError('Invalid size.')
        self.unread = 0
        raw = self.rfile.read(n)
        try:
            data = json.loads(raw)
        except ValueError:
            raise store.RetakeError('Invalid JSON.')
        if not isinstance(data, dict):
            raise store.RetakeError('Invalid JSON.')
        return data

    def redirect(self, where: str):
        self.send_response(302)
        self.send_header('Location', where)
        self.send_header('Content-Length', '0')
        self.end_headers()

    def serve_file(self, p: str | None, inside: str, cache='no-cache'):
        if not p:
            return self.not_found()
        p = os.path.realpath(p)
        inside = os.path.realpath(inside)
        if not (p.startswith(inside + os.sep)) or not os.path.isfile(p):
            return self.not_found()
        size = os.path.getsize(p)
        ctype = mimetypes.guess_type(p)[0] or 'application/octet-stream'
        if p.lower().endswith(('.mov', '.m4v')):
            ctype = 'video/mp4'   # browsers play H.264 .mov files when told it is mp4
        start, end = 0, size - 1
        m = re.match(r'bytes=(\d*)-(\d*)$', self.headers.get('Range') or '')
        if m and size and (m.group(1) or m.group(2)):
            if m.group(1):
                start = int(m.group(1))
                end = int(m.group(2)) if m.group(2) else size - 1
            else:
                start = max(0, size - int(m.group(2)))
            end = min(end, size - 1)
            if start > end:
                self.send_response(416)
                self.send_header('Content-Range', f'bytes */{size}')
                self.send_header('Content-Length', '0')
                self.end_headers()
                return
            self.send_response(206)
            self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
        else:
            self.send_response(200)
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(end - start + 1))
        self.send_header('Cache-Control', cache)
        self.end_headers()
        if self.command == 'HEAD':
            return
        try:
            with open(p, 'rb') as fh:
                fh.seek(start)
                left = end - start + 1
                while left > 0:
                    chunk = fh.read(min(1 << 20, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def page(self, name: str, cfg: dict, path: str | None = None):
        with open(path or os.path.join(WEB, name), encoding='utf-8') as fh:
            html = fh.read()
        nonce = secrets.token_urlsafe(16)
        inj = '<script>window.RETAKE = ' + json.dumps(cfg, ensure_ascii=False).replace('<', '\\u003c') + ';</script>'
        if cfg.get('cutover'):
            # the old page stays as it is; this small gate sends a kind that moved over to the new address, same #/ link
            cut = json.dumps(cfg['cutover'], ensure_ascii=False).replace('<', '\\u003c')
            inj += ('<script>window.RETAKE_CUTOVER = ' + cut + ';'
                    '(function(){var C=window.RETAKE_CUTOVER;'
                    'function kind(h){if(/^#\\/scene-/.test(h))return "scene";if(h==="#/sheets"||h.indexOf("#/sheets?")===0||h==="#/shot-sheets"||h.indexOf("#/shot-sheets?")===0)return "sheets";if(h===""||h==="#"||h==="#/")return "front";return "";}'
                    'function check(){var h=location.hash||"#/";var k=kind(h);'
                    'if(k&&C.pages&&C.pages[k]==="new"){location.replace(C.newBase+"/"+h);return true;}return false;}'
                    'if(check())return;window.addEventListener("hashchange",check);})();</script>')
        html = html.replace('<!--RETAKE-CONFIG-->', inj, 1).replace('<script', f'<script nonce="{nonce}"')
        # only our own scripts run, even if some text ever slipped into the page as HTML
        self.csp = (f"default-src 'self'; script-src 'nonce-{nonce}' 'self'; style-src 'self' 'unsafe-inline'; "
                    "img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; "
                    "base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
        self.send_bytes(html.encode(), 'text/html; charset=utf-8')

    def new_page(self, cfg: dict):
        index = os.path.join(UI_DIST, 'index.html')
        if not os.path.isfile(index):
            return self.not_found()
        try:
            with open(index, 'rb') as fh:
                cfg = cfg | {'build': hashlib.sha1(fh.read()).hexdigest()[:12]}
        except OSError:
            pass
        return self.page('index.html', cfg, path=index)

    def ui_asset(self, rest: str):
        """Static files of the new build: /assets/... at the root, /new/assets/... under the preview address."""
        rel = rest.lstrip('/')
        if rel.startswith('new/'):
            rel = rel[4:]
        if not rel.startswith('assets/') or '..' in rel.split('/'):
            return None
        return self.serve_file(os.path.join(UI_DIST, rel), UI_DIST, cache='public, max-age=31536000, immutable')

    def owner_door(self):
        """/ on this computer: with ?key=<owner key> set the owner cookie; without the cookie, say how to get in."""
        key = (parse_qs(urlparse(self.path).query).get('key') or [''])[0]
        if key and hmac.compare_digest(key, store.owner_key()):
            self.send_response(303)
            self.send_header('Set-Cookie', f'{self.cookie_name}={key}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Strict')
            self.send_header('Location', '/')
            self.send_header('Content-Length', '0')
            self.end_headers()
            return
        page = ('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
                '<title>Retake</title><body style="font:16px/1.5 -apple-system,system-ui,sans-serif;background:#F0F0F3;'
                'color:#1D1D1F;display:grid;place-items:center;min-height:90vh;margin:0;padding:16px;text-align:center">'
                '<div><p style="font-weight:600;font-size:20px;margin:0 0 6px">Retake</p>'
                '<p style="margin:0 0 12px;color:#5E5E63">Open the Retake app, or run <code>retake open</code> '
                'in the Terminal to open your projects in this browser.</p>'
                '<p style="margin:0;color:#5E5E63">Abra o app Retake, ou rode <code>retake open</code> no Terminal '
                'para abrir seus projetos neste navegador.</p></div>')
        self.send_bytes(page.encode(), 'text/html; charset=utf-8', 401)

    # ------------------------------------------------------------ routing
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        self.__dict__.pop('send_json', None)
        if not self.host_ok():
            return self.send_error(403)
        try:
            self.route_get()
        except store.RetakeError as e:
            self.fail(str(e), 404)

    def do_POST(self):
        self.__dict__.pop('send_json', None)
        if not self.host_ok() or not self.origin_ok():
            return self.send_error(403)
        try:
            self.route_post()
        except store.Conflict as e:
            self.fail(str(e), 409)
        except store.RetakeError as e:
            self.fail(str(e), 400)
        except (TypeError, ValueError, KeyError, AttributeError):
            self.fail('Invalid request.', 400)
        except OSError as e:      # nothing half written: the old file is still there
            self.fail(f'Not saved: the server could not write ({e.strerror or e}). Your words are still on the page.', 507)

    def route_get(self):
        path = urlparse(self.path).path
        if path.startswith('/static/') and path[8:] in STATIC:
            return self.serve_file(os.path.join(WEB, path[8:]), WEB, cache='no-cache')
        m = TOKEN_PATH.match(path)
        if m:
            return self.project_get(m.group(1), m.group(2) or '/')
        if not self.local_request():
            return self.not_found()
        if path in ('/', '/index.html') and (not self.has_owner_cookie() or 'key' in parse_qs(urlparse(self.path).query)):
            return self.owner_door()
        if not self.is_owner():
            return self.fail('Run `retake open` on this computer.', 401)
        if path in ('/', '/index.html'):
            return self.page('home.html', {'port': self.port, 'mcp': mcp.command()})
        if path == '/api/projects':
            outside = tunnel.status()
            items = [project_payload(p, outside['url']) for p in store.load_projects().values() if p.get('active', True)]
            items.sort(key=lambda x: -x['updated'])
            return self.send_json({'projects': items, 'share': outside})
        if path == '/api/share':
            return self.send_json(tunnel.status())
        return self.not_found()

    def route_post(self):
        path = urlparse(self.path).path
        m = TOKEN_PATH.match(path)
        if m:
            return self.project_post(m.group(1), m.group(2) or '/')
        if not self.local_request():
            return self.not_found()
        if not self.is_owner():
            return self.fail('Run `retake open` on this computer.', 401)
        data = self.body_json()
        if path == '/api/share':
            st = tunnel.start(self.port) if data.get('on') else tunnel.stop()
            return self.send_json(st)
        if path == '/api/projects':
            p = store.create_project(str(data.get('title') or ''), str(data.get('folder') or ''))
            return self.send_json(project_payload(p, tunnel.status()['url']))
        return self.not_found()

    # ------------------------------------------------------------ one project (guest link)
    def who(self):
        """The visitor's browser id and name. Sent by the page: over plain HTTP it can't hash its own id."""
        if self.is_owner():
            return store.OWNER, ''
        return self.headers.get('X-Retake-Browser'), unquote(self.headers.get('X-Retake-Name') or '')

    def project_get(self, token, rest):
        p = store.project_by_token(token)
        if not p:
            return self.not_found()
        if rest.startswith('/new/assets/') or rest.startswith('/assets/'):
            got = self.ui_asset(rest)
            if got is not None:
                return got
        if rest == '/new/build.json':
            try:
                with open(os.path.join(UI_DIST, 'index.html'), 'rb') as fh:
                    build = hashlib.sha1(fh.read()).hexdigest()[:12]
            except OSError:
                build = ''
            return self.send_json({'build': build})
        if rest in ('/new', '/new/'):
            if not self.path.split('?')[0].endswith('/'):
                return self.redirect(f'/p/{token}/new/')
            if not os.path.isfile(os.path.join(UI_DIST, 'index.html')):
                return self.not_found()
            cfg = {'base': f'/p/{token}', 'title': p['title'], 'owner': self.is_owner(), 'preview': True,
                   'readOnly': bool(os.environ.get('RETAKE_NEW_READONLY')),
                   'pages': page_settings(), 'oldBase': f'/p/{token}', 'newBase': f'/p/{token}/new'}
            return self.new_page(cfg)
        if rest in ('/old', '/old/'):
            if not self.path.split('?')[0].endswith('/'):
                return self.redirect(f'/p/{token}/old/')
            cfg = {'base': f'/p/{token}', 'title': p['title'], 'owner': self.is_owner()}
            return self.page('review.html', cfg)
        if rest in ('/', ''):
            if not self.path.split('?')[0].endswith('/'):
                self.send_response(301)
                self.send_header('Location', f'/p/{token}/')
                self.send_header('Content-Length', '0')
                self.end_headers()
                return
            settings = page_settings()
            cfg = {'base': f'/p/{token}', 'title': p['title'], 'owner': self.is_owner()}
            if any(v == 'new' for v in settings.values()):
                cfg['cutover'] = {'pages': settings, 'newBase': f'/p/{token}/new'}
            if cfg['owner']:    # guests never learn where the videos are on this computer
                base, n = store.split_version(os.path.splitext(store.EXAMPLE_FILE)[0])
                cfg |= {'folder': p['folder'], 'example': [store.EXAMPLE_FILE, n, base]}
            return self.page('review.html', cfg)
        if rest == '/api/map':
            return self.send_json(_overview(p, self.who()[1]))
        if (m := re.fullmatch(r'/(?:api/(script|notes|open|peaks)|shot|img|attach|clip)/(scene-[a-z0-9-]{1,40})(?:/(.*))?', rest)) and filmmap.is_scene(p, m.group(2)):
            return self.scene_get(p, rest.split('/')[2] if m.group(1) else rest.split('/')[1], m.group(2), m.group(3) or '')
        if rest == '/api/project':
            return self.send_json(_project_shared(p, self.who()[1], self.is_owner(), app_version()))
        m = re.fullmatch(r'/preview/clip/([0-9a-f]{8,40})(?:/.*)?', rest)
        if m:
            for root in media.preview_dirs(p):
                d = os.path.join(root, 'clips')
                f = os.path.join(d, m.group(1) + '.mp4')
                if os.path.isfile(f):
                    return self.serve_file(f, d, cache='public, max-age=31536000, immutable')
            return self.not_found()
        m = re.fullmatch(r'/preview/([0-9a-f]{8,40})(?:/.*)?', rest)
        if m:
            for root in media.preview_dirs(p):
                f = os.path.join(root, m.group(1) + '.webp')
                if os.path.isfile(f):
                    return self.serve_file(f, root, cache='public, max-age=31536000, immutable')
            return self.not_found()
        m = re.fullmatch(r'/small/([0-9a-f]{8,40})(?:/.*)?', rest)
        if m:
            for root in media.preview_dirs(p):
                f = os.path.join(root, 'smalls', m.group(1) + '.webp')
                if os.path.isfile(f):
                    return self.serve_file(f, os.path.join(root, 'smalls'), cache='public, max-age=31536000, immutable')
            return self.not_found()
        if rest == '/api/sheets':
            dirs = [os.path.join(p['folder'], 'review'), inbox.source()]
            found = {}
            for d in dirs:
                if not d or not os.path.isdir(d):
                    continue
                try:
                    names = os.listdir(d)
                except OSError:
                    continue
                for name in names:
                    if not re.fullmatch(r'sheet-.*\.jpg', name, re.I):
                        continue
                    path = os.path.join(d, name)
                    if not os.path.isfile(path):
                        continue
                    try:
                        st = os.stat(path)
                    except OSError:
                        continue
                    old = found.get(name)
                    if old is None or st.st_mtime > old['mtime']:
                        found[name] = {'name': name, 'url': f'/p/{token}/sheet/{quote(name)}', 'mtime': st.st_mtime, 'size': st.st_size}
            sheets = sorted(found.values(), key=lambda x: (-x['mtime'], x['name']))
            return self.send_json({'sheets': sheets})
        if rest == '/api/list':
            by = self.who()[1]; key = (p['id'], p.get('folder'), by)
            with _lists_guard:
                lock = _list_locks.setdefault(key, threading.Lock())
            with lock:
                had = _lists.get(key)
                stamp = _project_stamp(p)
                if had and had[1] == _listing.age and had[3] == stamp:
                    got = had[2]
                else:
                    age = _listing.age
                    got = _listing(p)
                    if by:
                        pend, tapped = drafts.answers(p, by), drafts.chosen(p, by)
                        for r in got['items'] + got['older'] + got['replaced'] + ([got['main']] if got['main'] else []):
                            if r['id'] in pend and pend[r['id']]['choice'] in r['choices']:
                                r['answer'] = pend[r['id']]
                        got['asks'] = [a for a in got['asks'] if (a['id'], a['note'], a['reply']) not in tapped]
                        out = drafts.discarded(p, by)
                        if out:
                            moved = [r | {'discarded': out[r['id']]} for r in got['items'] + got['older'] + got['replaced'] + ([got['main']] if got['main'] else []) if r['id'] in out]
                            for k in ('items', 'older', 'replaced'):
                                got[k] = [r for r in got[k] if r['id'] not in out]
                            got['main'] = None if got['main'] and got['main']['id'] in out else got['main']
                            got['discarded'] = moved + got['discarded']
                            got['asks'] = [a for a in got['asks'] if a['id'] not in out]
                    self.by_scene(p, got)
                    got['asks'] = [a for a in got['asks'] if not (a.get('id') == 'script-part-2' and a.get('note') in (46, 47))]
                    filmmap.at_scenes(p, got['asks'])
                    self.ask_pictures(p, got['asks'], by)
                    got['film'] = _overview(p, by)
                    scene_of = {}
                    for part in got['film'].get('parts') or []:
                        for sc in part.get('scenes') or []:
                            ids = {str(sc.get('script')), str(sc.get('id')), filmmap.vid(str(sc.get('id')))} | set(sc.get('boards') or [])
                            for x in ids:
                                if x:
                                    scene_of.setdefault(x, sc)
                    for r in got['items'] + got['older'] + got['replaced'] + ([got['main']] if got['main'] else []):
                        if r.get('small') or not r.get('picture'):
                            continue
                        hit = scene_of.get(r.get('id'))
                        if hit and hit.get('small'):
                            r['small'] = hit['small']
                            continue
                        mm = re.fullmatch(r'shot/([a-z0-9-]{1,120})/(\d{1,4})/(.+)', str(r['picture']))
                        if mm and not mm.group(1).startswith('scene-'):
                            try:
                                ver = store.version_of(store.get_video(p, mm.group(1)), int(mm.group(2)))
                                path = script.picture(p, mm.group(1), ver, unquote(mm.group(3)))
                                if path and os.path.isfile(path):
                                    h, y = media.small_for(p, path)
                                    if h and (y >= media.DARK_YAVG or not (hit and hit.get('small'))):
                                        r['small'] = h
                            except store.RetakeError:
                                pass
                    if len(_lists) > 100:
                        _lists.clear()
                    _lists[key] = (time.time(), age, got, stamp)
            return self.send_json(got)
        if rest == '/api/queue':
            return self.send_json({'items': self.queued(p, self.who()[1])})
        m = re.fullmatch(r'/api/open/([a-z0-9-]{1,120})', rest)
        if m:
            inbox.open_item(p, m.group(1))
            return self.send_json({'ok': True})
        m = re.fullmatch(r'/strip/([a-z0-9-]{1,120})/(\d{1,4})', rest)
        if m:
            video = store.get_video(p, m.group(1))
            return self.serve_file(media.strip_path(p, video['id'], int(m.group(2))), p['folder'], cache='max-age=60')
        m = re.fullmatch(r'/api/script/([a-z0-9-]{1,120})/(\d{1,4})', rest)
        if m:
            iid = m.group(1)
            video = store.get_video(p, iid)
            found = inbox.files()
            stem = next((s for s in found if inbox.vid_of(s) == iid and found[s].endswith(script.SUFFIX)), None)
            if stem:
                inbox.sync(p, stem, found[stem])
                video = store.get_video(p, iid)
            wanted = store.version_of(video, int(m.group(2)))
            latest = video['versions'][-1]
            ver_obj = latest if latest['v'] > wanted['v'] and script.load(p, latest) else wanted
            d = script.load(p, ver_obj)
            if not d:
                return self.not_found()
            d = self.script_edition(p, d, iid)
            known = {inbox.vid_of(s) for s in found} | {v['id'] for v in store.scan(p, with_probe=False)}
            by = self.who()[1]
            earlier = {x['v']: script.load(p, x) for x in video['versions'] if x['v'] < ver_obj['v']}
            sigs = {str(x['id']): script.sig(x) for x in d['lines']}
            hkey = script.wording_key(iid, d)
            return self.send_json({'script': d, 'version': ver_obj['v'], 'agent': p.get('agent') or '', **script.neighbours(m.group(1), known),
                                   'moved': {v: script.moved(old, d) for v, old in earlier.items() if old},
                                   'verdicts': {} if d.get('translation') else drafts.verdicts(p, iid, by, script.verdicts(p, iid, d)),
                                   'wording': drafts.wording(p, iid, by, d, script.wording(p, iid, d)), 'voice': self.script_voice(d),
                                   'sigs': sigs, 'verdict_sigs': sigs, 'history': history.flags_all(p, hkey)})
        m = re.fullmatch(r'/api/wave/([a-z0-9-]{1,120})/(\d{1,4})', rest)
        if m:
            video = store.get_video(p, m.group(1))
            ver = store.version_of(video, int(m.group(2)))
            a = (parse_qs(urlparse(self.path).query).get('a') or ['0'])[0]
            a = int(a) if re.fullmatch(r'\d', a) and int(a) < len(ver.get('langs') or [1]) else 0
            return self.send_json(media.wave(p, video['id'], ver, a))
        m = re.fullmatch(r'/poster/([a-z0-9-]{1,120})/(\d{1,4})', rest)
        if m:
            video = store.get_video(p, m.group(1))
            return self.serve_file(media.poster_path(p, video['id'], int(m.group(2))), p['folder'], cache='max-age=60')
        m = re.fullmatch(r'/api/film/([a-z0-9-]{1,120})/(\d{1,4})', rest)
        if m:
            ver = store.version_of(store.get_video(p, m.group(1)), int(m.group(2)))
            return self.send_json({'vi': film.load(p, ver), 'en': film.load(p, ver, 'en')})
        m = re.fullmatch(r'/api/map/([a-z0-9-]{1,120})/(\d{1,4})/(\d{1,4})', rest)
        if m:
            video = store.get_video(p, m.group(1))
            a, b = (film.load(p, store.version_of(video, int(m.group(i)))) for i in (2, 3))
            return self.send_json({'segments': film.segments(a, b) if a and b else None})
        m = re.fullmatch(r'/(media|thumb)/([a-z0-9-]{1,120})/(\d{1,4})', rest)
        if m:
            video = store.get_video(p, m.group(2))
            ver = store.version_of(video, int(m.group(3)))
            f = media.playable(p, video['id'], ver) if m.group(1) == 'media' else media.thumb(p, video['id'], ver)
            a = (parse_qs(urlparse(self.path).query).get('a') or [''])[0]
            if f and m.group(1) == 'media' and re.fullmatch(r'\d', a):
                f = media.with_sound(p, video['id'], ver, f, int(a))
            return self.serve_file(f, p['folder'], cache='no-cache' if m.group(1) == 'media' else 'max-age=60')
        m = re.fullmatch(r'/api/notes/([a-z0-9-]{1,120})', rest)
        if m:
            data = store.read_notes(p, m.group(1))
            who, name = self.who()
            notes = [{k: x for k, x in n.items() if k not in ('browser', 'history')} | {'mine': store.mine(n, who, name)}
                     for n in data['notes']]
            taps = inbox.answers(p)
            for n in notes:
                n['replies'] = [r | {'chosen': taps.get(f'{m.group(1)}#{n["id"]}.{i}', {}).get('choice')} if r.get('choices') else r
                                for i, r in enumerate(n.get('replies') or [])]
            if name:
                notes = drafts.notes(p, m.group(1), name, notes, self.line_of(p, m.group(1)))
            return self.send_json({'notes': self.script_notes(notes), 'mtime': max(store.notes_mtime(p, m.group(1)), drafts.changed_at(p))})
        m = re.fullmatch(r'/attach/([a-z0-9-]{1,120})/([\w-]{1,60}\.[a-z0-9]{2,5})', rest)
        if m:
            return self.serve_file(os.path.join(p['folder'], 'review', m.group(1), 'attach', m.group(2)),
                                   os.path.join(p['folder'], 'review'), cache='max-age=3600')
        m = re.fullmatch(r'/shot/([a-z0-9-]{1,120})/(\d{1,4})/([^/]{1,120})', rest)
        if m:
            ver = store.version_of(store.get_video(p, m.group(1)), int(m.group(2)))
            return self.serve_file(script.picture(p, m.group(1), ver, unquote(m.group(3))), p['folder'], cache='no-cache')
        m = re.fullmatch(r'/img/([a-z0-9-]{1,120})/(\d{1,6})\.jpg', rest)
        if m:
            return self.serve_file(os.path.join(p['folder'], store.image_rel(m.group(1), int(m.group(2)))),
                                   os.path.join(p['folder'], 'review'), cache='max-age=30')
        m = re.fullmatch(r'/sheet/(sheet-[A-Za-z0-9_.-]{1,120}\.jpg)', rest, re.I)
        if m:
            for d in (os.path.join(p['folder'], 'review'), inbox.source()):
                if d:
                    f = os.path.join(d, m.group(1))
                    if os.path.isfile(f):
                        return self.serve_file(f, d, cache='no-cache')
            return self.not_found()
        return self.not_found()

    def scene_picture_small(self, p, sc, cell, k):
        """Hash of the small clean thumb for a shot picture; if it is black, the first bright picture of the scene."""
        def cell_path(c, j):
            imgs = c.get('images') or []
            cleans = c.get('cleans') or []
            if not imgs:
                return None
            j = max(0, min(len(imgs) - 1, j))
            tok = cleans[j] if (cleans and (len(cleans) == len(imgs) or len(cleans) == 1)) else imgs[j]
            path = self.picture_file(p, tok)
            if path and os.path.isfile(path):
                return path
            name = os.path.basename(str(tok).split('~')[-1])
            return media.find_picture(p, name)
        path = cell_path(cell, k) if cell else None
        first_h = ''
        if path:
            h, y = media.small_for(p, path)
            if h:
                first_h = h
                if y >= media.DARK_YAVG:
                    return h
        for c in sc['doc'].get('shots') or []:
            if c is cell:
                continue
            for j in range(max(1, len(c.get('images') or []))):
                cp = cell_path(c, j)
                if not cp:
                    continue
                h, y = media.small_for(p, cp)
                if h and not first_h:
                    first_h = h
                if h and y >= media.DARK_YAVG:
                    return h
        return first_h

    def ask_pictures(self, p, asks, by=''):
        """A question without a picture of its own gets the picture of its shot's place in the board."""
        for a in asks:
            if any(x.get('kind') in ('picture', 'film') for x in a.get('attach') or []):
                continue
            page = a.get('page')
            if not page:
                continue
            try:
                sc = _build(p, page, by)
                cells = sc['doc'].get('shots') or []
                pic = a.get('pic')
                cell = None
                if pic:
                    cell = next((c for c in cells if any(str(f).split('~')[-1] == pic for f in c.get('images') or [])), None)
                if not cell:
                    shot = str(a.get('shot') or '')
                    name = shot.split('~')[-1]
                    cell = next((c for c in cells if str(c.get('name')) == name or str(c.get('id')) == shot), None)
                if not cell and a.get('line'):
                    cell = next((c for c in cells if str(a.get('line')) in [str(x) for x in c.get('lines') or []] and c.get('images')), None)
                if not cell:
                    cell = next((c for c in cells if c.get('images')), None)
                if cell and cell.get('images'):
                    k = next((i for i, f in enumerate(cell['images']) if pic and str(f).split('~')[-1] == pic), 0)
                    img = str(cell['images'][k])
                    a['picture'] = f'shot/{page}/1/{quote(img, safe="")}'
                    h = self.scene_picture_small(p, sc, cell, k)
                    if h:
                        a['small'] = h
            except store.RetakeError:
                pass

    def line_of(self, p, vid):
        """For a queued note: the version it is on, that version's frame rate, and the words or shot it is about."""
        def of(b):
            video = store.get_video(p, vid)
            ver = store.version_of(video, int(b.get('version') or 0) or None)
            d = script.load(p, ver)
            words = ''
            if d and b.get('shot') is not None:
                words = next((str(s.get('title') or '') for s in d.get('shots') or [] if str(s.get('id')) == str(b['shot'])), '')
            elif d and b.get('line_id') is not None:
                if b.get('lang') == 'eng' and script.english_file(vid):
                    d = script.edition(d, vid, 'en')
                line = script.line_of(d, b['line_id']) or {}
                words = (line.get('text') or '') if line.get('translation') != 'missing' else ''
            return ver['v'], ver.get('fps') or 30, words[:500]
        return of

    def queued(self, p, by) -> list:
        titles = {}
        waiting = drafts.mine(p, by) if by else []
        got = _listing(p) if waiting else {'items': [], 'older': [], 'main': None, 'discarded': []}
        under = {q['id']: r['id'] for r in got['items'] + got['older'] + got['discarded'] + ([got['main']] if got['main'] else []) for q in r.get('questions') or []}
        over = _overview(p, by) if waiting else {}
        scenes = {filmmap.vid(s['id']): s for part in over.get('parts') or [] for s in part['scenes']}
        under.update({b: v for v, s in scenes.items() for b in s['boards']})

        def title(iid):
            if iid in scenes:
                return f'{scenes[iid]["id"]} · {scenes[iid]["title"]}'
            if iid not in titles:
                row = inbox.item(p, iid)
                titles[iid] = row['title'] if row else p.get('titles', {}).get(iid) or iid
            return titles[iid]
        out = []
        for x in waiting:
            at = x['body'].get('scene') or under.get(x['item'], x['item'])
            out.append(drafts.summary(x, title(at)) | {'item': at})
        return out

    def queue_write(self, p, rest, data, by):
        """"Add to queue": keep the write, answer as if it were done, for its author's eyes only."""
        data.pop('author', None)
        browser = data.pop('browser', None)
        m = re.fullmatch(r'/api/(verdict|wording|answer|choose|discard)/([a-z0-9-]{1,120})', rest)
        if m:
            kind, iid = m.group(1), m.group(2)
            if kind == 'verdict':
                d = self.script_of(p, iid, data)
                if not data.get('all'):
                    script.check_sig(script.line_of(d, data.get('line')), data.get('sig'))
                if data.get('all'):
                    seen = drafts.verdicts(p, iid, by, script.verdicts(p, iid, d))
                    skip = {str(x) for x in (data.get('skip') or [])[:2000]}
                    for x in d['lines']:
                        if script.changed(x) and str(x.get('id')) not in seen and str(x.get('id')) not in skip:
                            drafts.add(p, kind, iid, {'line': x['id'], 'verdict': 'good', 'version': data.get('version')}, by)
                else:
                    drafts.add(p, kind, iid, data, by)
                return self.send_json({'verdicts': drafts.verdicts(p, iid, by, script.verdicts(p, iid, d))})
            if kind == 'wording':
                d = self.script_of(p, iid, data)
                x = script.line_of(d, data.get('line'))
                if not x or (x.get('translation') == 'missing' and any(data.get(k) is not None for k in ('own', 'keep', 'say_as'))):
                    raise store.RetakeError('That line is no longer there. Reload the page.')
                script.check_sig(x, data.get('sig'))
                drafts.add(p, kind, iid, data, by)
                return self.send_json({'wording': drafts.wording(p, iid, by, d, script.wording(p, iid, d))})
            if kind == 'discard':
                drafts.add(p, kind, iid, {'note': data.get('note'), 'why': ' '.join(str(data.get('why') or '').split())[:600], 'question': bool(data.get('question'))}, by)
                return self.send_json({'ok': True, 'queued': True})
            drafts.add(p, kind, iid, data, by)
            return self.send_json({'answer': {'choice': data.get('choice'), 'at': store.now_iso(), 'by': by, 'queued': True}})
        m = re.fullmatch(r'/api/notes/([a-z0-9-]{1,120})(?:/(\d{1,6}))?', rest)
        if not m:
            raise store.RetakeError('Unknown action.')
        vid = m.group(1)
        store.get_video(p, vid)
        if m.group(2) is None:
            if not str(data.get('text') or '').strip():
                raise store.RetakeError('The note is empty.')
            entry = drafts.add(p, 'note', vid, data | {'browser': store.browser_hash(browser) and browser}, by)
            note = drafts.notes(p, vid, by, [], self.line_of(p, vid))
            return self.send_json({'note': next(n for n in note if n['id'] == -entry['id']), 'mtime': drafts.changed_at(p)})
        nid, action = int(m.group(2)), data.get('action')
        if action not in ('reply', 'status') or (action == 'reply' and not str(data.get('text') or '').strip()):
            raise store.RetakeError('Unknown action.')
        drafts.add(p, action, vid, {'note': nid} | {k: data[k] for k in ('text', 'status', 'scene', 'shown') if k in data}, by)
        real = store.read_notes(p, vid)['notes']
        n = next(n for n in drafts.notes(p, vid, by, real, self.line_of(p, vid)) if n['id'] == nid)
        return self.send_json({'note': {k: x for k, x in n.items() if k not in ('browser', 'history')}, 'mtime': drafts.changed_at(p)})

    def script_of(self, p, iid, data):
        d = script.load(p, store.version_of(store.get_video(p, iid), int(data.get('version') or 0) or None))
        if not d:
            raise store.RetakeError('This has no script.')
        return script.edition(d, iid, data.get('script_lang'))

    def wanted_board(self, data=None):
        raw = (data or {}).get('board_version')
        if raw in (None, ''):
            raw = parse_qs(urlparse(self.path).query).get('board', [None])[0]
        try:
            return int(raw) if raw not in (None, '') else None
        except (TypeError, ValueError):
            return None

    def script_edition(self, p, d, iid):
        language = parse_qs(urlparse(self.path).query).get('script_lang', [None])[0]
        path_ = script.english_file(iid)
        if not path_ or not os.path.isfile(path_):
            language = None
        film = script.film_edition(p, d, language) if language == 'en' else None
        return script.edition(d, iid, language, film=film)

    def script_voice(self, d):
        return bool(voice.configured()) and (not d.get('translation') or os.environ.get('RETAKE_ENGLISH_VOICE') == '1')

    def script_notes(self, notes):
        query = parse_qs(urlparse(self.path).query)
        language = query.get('script_lang', [None])[0]
        if language not in ('vi', 'en'):
            return notes
        include = query.get('include_note', [''])[0]
        return [n for n in notes if (n.get('lang') == 'eng') == (language == 'en') or str(n['id']) == include or str(n.get('num')) == include]

    def send_queue(self, p, by, pick=None):
        def apply(x, n):
            iid, b, kind = x['item'], x['body'], x['kind']
            made = None
            if kind == 'note':
                made = store.add_note(p, iid, text=str(b.get('text') or ''), author=by, version=b.get('version'), t=b.get('t') or 0, t2=b.get('t2'),
                                      pin=b.get('pin'), drawing=b.get('drawing'), image_data_url=b.get('image'), browser=b.get('browser'),
                                      lang=b.get('lang'), line_id=b.get('line_id'), shot=b.get('shot'),
                                      pic=b.get('pic'), into=b.get('into'), of=b.get('of'),
                                      board_version=b.get('board_version'))['id']
            elif kind == 'reply':
                store.reply_note(p, iid, int(b['note']), text=b.get('text') or '', author=by, kind='person')
                made = b['note']
            elif kind == 'status':
                store.set_status(p, iid, int(b['note']), str(b.get('status') or ''), author=by)
            elif kind == 'verdict':
                d = _build(p, b['scene'], by)['doc'] if b.get('scene') else self.script_of(p, iid, b)
                script.record(p, iid, d, line_id=b.get('line'), verdict=b.get('verdict'), by=by)
            elif kind == 'wording':
                d = self.script_of(p, iid, b)
                script.word(p, iid, d, b.get('line'), own=b.get('own'), take_no=b.get('take'), keep=b.get('keep'),
                            pause=b.get('pause'), say_as=b.get('say_as'), by=by)
                for words in b.get('kept', []):
                    script.word(p, iid, d, b.get('line'), keep=words, by=by)
            elif kind == 'answer':
                inbox.answer(p, iid, str(b.get('choice') or ''), by)
            elif kind == 'discard':
                inbox.discard(p, iid, note=b.get('note'), why=b.get('why') or '', by=by, question=bool(b.get('question')))
                return b.get('note')
            elif kind == 'choose':
                inbox.choose(p, iid, int(b.get('note') or 0), int(b.get('reply') or 0), str(b.get('choice') or ''), by)
            if made is not None:      # the note says which round brought it
                with store.editing_notes(p, iid, store.get_video(p, iid, with_probe=False)) as notes_:
                    note = store._find(notes_, made)
                    (note['replies'][-1] if kind == 'reply' else note)['round'] = n
            return made

        def title(iid):
            row = inbox.item(p, iid)
            return row['title'] if row else p.get('titles', {}).get(iid) or iid
        return drafts.send(p, by, apply, title, pick=pick)

    def flush_for(self, p, by, iid):
        """Send what is waiting on this item (or scene), so an answer goes with its notes."""
        if not by:
            return
        items = {iid}
        scenes = set()
        def add_scene(sid):
            scenes.add(sid); items.add(sid)
            try:
                sc = _build(p, sid)
                items.update(sc.get('items') or [])
                items.update(b['item'] for b in sc.get('boards') or [])
            except store.RetakeError:
                pass
        if iid.startswith('scene-'):
            add_scene(iid)
        # a question on one item of a scene takes that scene's waiting notes with it
        try:
            over = _overview(p, '')
            for part in over.get('parts') or []:
                for sc in part.get('scenes') or []:
                    mine = {str(sc.get('script')), str(sc.get('id')), filmmap.vid(str(sc.get('id')))} | set(sc.get('boards') or [])
                    if iid in mine:
                        add_scene(filmmap.vid(str(sc.get('id'))))
        except Exception:
            pass
        # a row that replaced an older item stands with it: their papers go together
        try:
            got = _listing(p)
            rows = [r for r in [got.get('main')] + list(got.get('items') or []) + list(got.get('older') or []) + list(got.get('replaced') or []) if r]
            related = {iid}
            changed = True
            while changed:
                changed = False
                for r in rows:
                    qs = {q.get('id') for q in r.get('questions') or [] if q.get('id')}
                    if r.get('id') in related or (qs & related):
                        before = len(related)
                        related.add(r.get('id')); related |= qs
                        if len(related) != before:
                            changed = True
            items |= related
        except Exception:
            pass
        def pick(x):
            sc = x['body'].get('scene')
            if sc:
                key = str(sc).lower().removeprefix('scene-')
                return ('scene-' + key) in scenes
            return x['item'] in items
        try:
            self.send_queue(p, by, pick=pick)
        except store.RetakeError:
            pass
    # ------------------------------------------------ a scene's page: put together from its script and boards
    def item_notes(self, p, item):
        """An item's notes as its own page gets them."""
        who, name = self.who()
        taps = inbox.answers(p)
        notes = [{k: x for k, x in n.items() if k not in ('browser', 'history')} | {'mine': store.mine(n, who, name)}
                 for n in store.read_notes(p, item)['notes']]
        for n in notes:
            n['replies'] = [r | {'chosen': taps.get(f'{item}#{n["id"]}.{i}', {}).get('choice')} if r.get('choices') else r
                            for i, r in enumerate(n.get('replies') or [])]
        return notes

    def picture_file(self, p, token):
        parts = str(token).split('~', 2)
        if len(parts) != 3:
            return None
        item, v, file = parts
        try:
            v = int(v)
        except ValueError:
            return None
        if v == 0:
            for d in (inbox.source(), os.path.join(p['folder'], 'review')):
                if d and os.path.isfile(os.path.join(d, file)):
                    return os.path.join(d, file)
            return None
        try:
            return script.picture(p, item, store.version_of(store.get_video(p, item, with_probe=False), v), file)
        except store.RetakeError:
            return None

    def clip_file(self, p, name):
        for d in (inbox.source(), p['folder']):
            if d and os.path.isfile(os.path.join(d, name)):
                return os.path.join(d, name)
        return None

    def scene_previews(self, p, sc):
        """Preview hashes for the scene's pictures and clips, as {token: hash} / {clip: hash}. """
        shots = (sc.get('doc') or {}).get('shots') or []
        msig = []
        for root in media.preview_dirs(p):
            try:
                msig.append(os.stat(os.path.join(root, 'manifest.json')).st_mtime_ns)
            except OSError:
                pass
        key = (p.get('folder'), tuple(msig), tuple(t for s in shots for t in (list(s.get('images') or []) + list(s.get('cleans') or []))),
               tuple(str(s.get('clip')) for s in shots if s.get('clip')))
        with _scene_prev_guard:
            got = _scene_prev_cache.get(key)
            if got is not None:
                return got
            lock = _scene_prev_locks.setdefault(key, threading.Lock())
        with lock:
            got = _scene_prev_cache.get(key)
            if got is not None:
                return got
            man = media.preview_manifest(p)
            mp, mc = man.get('pictures') or {}, man.get('clips') or {}
            roots = media.preview_dirs(p)
            def hashed(path, kind):
                name = os.path.basename(path)
                ent = (mp if kind == 'picture' else mc).get(name)
                if ent and len(ent) >= 3:
                    try:
                        st = os.stat(path)
                        if st.st_size == ent[1] and st.st_mtime_ns == ent[2]:
                            sub = '' if kind == 'picture' else 'clips'
                            ext = '.webp' if kind == 'picture' else '.mp4'
                            for root in roots:
                                if os.path.isfile(os.path.join(root, sub, f'{ent[0]}{ext}')):
                                    return ent[0]
                    except OSError:
                        pass
                return media.ensure_preview(p, path, kind)
            pics, clips = {}, {}
            for sh in shots:
                for tok in list(sh.get('images') or []) + list(sh.get('cleans') or []):
                    if tok in pics:
                        continue
                    path = self.picture_file(p, tok)
                    if path:
                        h = hashed(path, 'picture')
                        if h:
                            pics[tok] = h
                name = sh.get('clip')
                if name and name not in clips:
                    path = self.clip_file(p, str(name))
                    if path:
                        h = hashed(path, 'clip')
                        if h:
                            clips[str(name)] = h
            out = (pics, clips)
            if len(_scene_prev_cache) > 200:
                _scene_prev_cache.clear()
            _scene_prev_cache[key] = out
            return out

    def scene_get(self, p, what, sid, tail):
        if what == 'open':
            try:
                inbox.mark_scene_seen(p, sid)
            except OSError:
                pass
            return self.send_json({'ok': True})
        by = self.who()[1]
        sc = _build(p, sid, by, self.wanted_board())
        here = lambda i: store.version_of(store.get_video(p, i), None)
        if what == 'script':
            have = lambda i: any(v['id'] == i for v in store.scan(p, with_probe=False))
            d = self.script_edition(p, sc['doc'], sc['script'])
            if d.get('bilingual'):
                d = d | {'wording_item': sc['script']}
            source = script.load(p, here(sc['script'])) if have(sc['script']) else None
            whole = self.script_edition(p, source, sc['script']) if source else None
            sigs = {str(x['id']): script.sig(x) for x in (whole or d)['lines']}
            verdict_sigs = {str(x['id']): script.sig(x) for x in d['lines']}
            hkey = script.wording_key(sc['script'], d)
            prevs, clip_prev = self.scene_previews(p, sc)
            d = d | {'previews': prevs, 'clip_previews': clip_prev}
            return self.send_json({'script': d, 'agent': p.get('agent') or '', 'prev': None, 'next': None, 'moved': {},
                                   'verdicts': {} if d.get('translation') else drafts.verdicts(p, sc['script'], by, filmmap.verdicts(p, sc)), 'voice': self.script_voice(d),
                                   'wording': drafts.wording(p, sc['script'], by, d, script.wording(p, sc['script'], whole)) if whole else {},
                                   'sigs': sigs, 'verdict_sigs': verdict_sigs, 'history': history.flags_all(p, hkey)})
        if what == 'notes':
            items = {v['id'] for v in store.scan(p, with_probe=False)}
            mtime = max([store.notes_mtime(p, i) for i in sc['items'] if i in items] + [drafts.changed_at(p)])
            seen = lambda i: drafts.notes(p, i, by, self.item_notes(p, i), self.line_of(p, i)) if by else self.item_notes(p, i)
            notes = filmmap.notes(p, sc, lambda i: seen(i) if i in items else [])
            return self.send_json({'notes': self.script_notes(notes), 'mtime': mtime})
        if what == 'peaks':      # every cached line's small shape in one answer; never makes a voice
            d = self.script_edition(p, sc['doc'], sc['script'])
            have = lambda i: any(v['id'] == i for v in store.scan(p, with_probe=False))
            source = script.load(p, here(sc['script'])) if have(sc['script']) else None
            whole = self.script_edition(p, source, sc['script']) if source else None
            wording = drafts.wording(p, sc['script'], by, d, script.wording(p, sc['script'], whole)) if whole else {}
            verdicts = {} if d.get('translation') else drafts.verdicts(p, sc['script'], by, filmmap.verdicts(p, sc))
            out = {}
            for x in d['lines']:
                if x.get('kind') != 'say' or x.get('translation') == 'missing':
                    continue
                key = str(x['id']); w = wording.get(key) or {}; own = w.get('own') or ''
                verdict = (verdicts.get(key) or {}).get('verdict')
                has_old = script.changed(x) or (bool(x.get('earlier')) and x.get('kind') != 'cut')
                which = 'text' if own else ('old' if has_old and verdict == 'old' else 'new')
                if which == 'text':
                    text, exact = own, False
                elif which == 'old':
                    text, exact = script.spoken(x, 'old')
                else:
                    text, exact = script.spoken(x, 'new')
                    if w.get('say_as'):
                        text, exact = w['say_as'], True
                if which == 'new' and x.get('audio'):
                    continue
                if not text:
                    continue
                if which == 'old':
                    take = 0
                elif w.get('take') is not None:
                    take = w['take']
                else:
                    take = script.own_take(x)
                seed = 1 + max(0, min(99, int(take)))
                lang = 'en' if d.get('lang') == 'en' else str(d.get('lang') or 'en')[:8]
                got = voice.peaks(p, text, lang, seed, exact)
                if got:
                    out[key] = got
            return self.send_json({'peaks': out})
        if what == 'img' and (m := re.fullmatch(r'(\d{1,8})\.jpg', tail)):
            k, nid = divmod(int(m.group(1)), filmmap.STEP)
            if k < len(sc['items']):
                return self.serve_file(os.path.join(p['folder'], store.image_rel(sc['items'][k], nid)), p['folder'], cache='no-cache')
        if what == 'attach' and re.fullmatch(r'[\w-]{1,60}\.[a-z0-9]{2,5}', tail):
            for item in sc['items']:
                f = os.path.join(p['folder'], 'review', item, 'attach', tail)
                if os.path.isfile(f):
                    return self.serve_file(f, p['folder'])
        if what == 'shot':
            name = unquote(tail.partition('/')[2])
            got = next((f for s in sc['doc']['shots'] for f in (list(s.get('images') or []) + list(s.get('cleans') or [])) if f == name), None)
            if got:
                path = self.picture_file(p, got)
                if not path:
                    return self.not_found()
                full = parse_qs(urlparse(self.path).query).get('full', [''])[0] == '1'
                if full:
                    return self.serve_file(path, p['folder'] if path.startswith(p['folder']) else inbox.source(), cache='no-cache')
                h = media.ensure_preview(p, path, 'picture')
                if h:
                    tok = self.path.split('?')[0].split('/')[2] if self.path.startswith('/p/') else ''
                    return self.redirect(f'/p/{tok}/preview/{h}/{sid}/{quote(tail, safe="/")}')
                return self.serve_file(path, p['folder'] if path.startswith(p['folder']) else inbox.source(), cache='no-cache')
        if what == 'clip':
            name = unquote(tail)
            refs = {s.get('clip') for s in sc['doc']['shots'] if s.get('clip')}
            if re.fullmatch(r'[\w-][\w. -]*\.(mp4|mov|webm)', name) and name in refs:
                path = self.clip_file(p, name)
                if path:
                    full = parse_qs(urlparse(self.path).query).get('full', [''])[0] == '1'
                    if full:
                        return self.serve_file(path, inbox.source() if path.startswith(inbox.source() or '') else p['folder'], cache='no-cache')
                    h = media.ensure_preview(p, path, 'clip')
                    if h:
                        tok = self.path.split('?')[0].split('/')[2] if self.path.startswith('/p/') else ''
                        return self.redirect(f'/p/{tok}/preview/clip/{h}/{sid}/{quote(name, safe="/")}')
                    return self.serve_file(path, inbox.source() if path.startswith(inbox.source() or '') else p['folder'], cache='max-age=3600')
        return self.not_found()

    def scene_post(self, p, rest, kind, sid, data):
        """Send a write made on a scene's page to the item it belongs to, and answer in the scene's terms.
        Returns the new path, or None when it has been answered here."""
        sc = _build(p, sid, self.who()[1] or str(data.get('author') or ''), self.wanted_board(data))
        if data.get('queue') and kind != 'verdict':
            data['scene'] = sid
            shot = next((s for s in sc['doc']['shots'] if s['id'] == str(data.get('shot'))), None)
            if shot:
                data['shown'] = f'shot {shot["num"]}'
        if kind == 'verdict':      # about the line as this page shows it, with what it was before
            if data.get('script_lang') == 'en':
                raise store.RetakeError('English has no Vietnamese changes to accept.')
            changes = {x['id'] for x in sc['doc']['lines'] if script.changed(x)}
            by = str(data.get('author') or '').strip()[:60]
            seen = lambda: drafts.verdicts(p, sc['script'], by, filmmap.verdicts(p, sc))
            done = seen()
            queue = data.pop('queue', False)

            d_word = self.script_of(p, sc['script'], {'version': sc['version']})
            hkey = script.wording_key(sc['script'], d_word)
            step = data.get('step')

            def judge(line, verdict):
                nonlocal d_word, hkey
                if queue:
                    drafts.add(p, 'verdict', sc['script'], {'line': line, 'verdict': verdict, 'scene': sid}, by)
                    return None
                x = script.line_of(sc['doc'], line)
                if not queue:
                    script.check_sig(x, data.get('sig'))
                before = history.state(p, sc['script'], d_word, line, sc['doc'])
                script.record(p, sc['script'], sc['doc'], line_id=line, verdict=verdict, by=by)
                after = history.state(p, sc['script'], d_word, line, sc['doc'])
                return history.remember(p, hkey, line, before, after, step)
            if data.get('all'):
                skip = {str(x) for x in (data.get('skip') or [])[:2000]}
                for i in changes - set(done) - skip:
                    judge(i, 'good')
                self.send_json({'verdicts': seen()})
                return None
            hflags = judge(data.get('line'), data.get('verdict'))
            out = {'verdicts': seen()}
            if hflags:
                out['history'] = {str(data.get('line')): hflags}
            self.send_json(out)
            return None
        to, item = filmmap.route(sc, rest, data)
        if kind == 'voice' and data.get('which') == 'old' and data.get('script_lang') != 'en':      # the earlier words are on this page's line, not the script's
            x = script.line_of(sc['doc'], data.get('line'))
            if x:
                data.update(which='text', text=script.spoken(x, 'old')[0])
        send = self.send_json

        def back(obj, *a):
            if isinstance(obj, dict) and isinstance(obj.get('note'), dict) and item in sc['items']:
                obj = obj | {'note': filmmap.place(p, sc, item, obj['note'])}
            return send(obj, *a)
        self.send_json = back
        return to

    def by_scene(self, p, got):
        """On the list of what waits, a board is its scene: one row, with the board's questions on it."""
        over = _overview(p, self.who()[1])
        if not over:
            return
        of = {b: sc for part in over['parts'] for sc in part['scenes'] for b in sc['boards']}
        rows, seen_ = [], {}
        for r in got['items']:
            sc = of.get(r['id'])
            if not sc:
                rows.append(r)
                continue
            if sc['id'] not in seen_:
                seen_[sc['id']] = r | {'id': filmmap.vid(sc['id']), 'title': f'{sc["id"]} · {sc["title"]}', 'choices': [], 'answer': None, 'questions': []}
                rows.append(seen_[sc['id']])
            row = seen_[sc['id']]
            row['text'] = f'{sc["shots"]} shot{"" if sc["shots"] == 1 else "s"}, {sc["drawn"]} of {sc["lines"]} lines have pictures'
            row['questions'] += [q for q in r.get('questions') or [] if q['what'] != 'tracks']
            if r['choices']:      # the item that is judged now comes before what it took over
                row['questions'] = [q for q in row['questions'] if q['what'] != 'board'] + [{'id': r['id'], 'what': 'board'}]
            got['replaced'].append(r)
        for r in got.get('discarded') or []:
            sc = of.get(r['id'])
            if not sc:
                continue
            vid = filmmap.vid(sc['id'])
            if sc['id'] not in seen_ and (sc['news'] or sc['check']):
                seen_[sc['id']] = r | {'id': vid, 'title': f'{sc["id"]} · {sc["title"]}', 'choices': [], 'answer': None, 'questions': [], 'discarded': None,
                                       'text': f'{sc["shots"]} shots, {sc["drawn"]} of {sc["lines"]} lines have pictures'}
                rows.append(seen_[sc['id']])
            r.update(title=f'{sc["id"]} · {r["title"]}', scene=vid)
        got['items'] = rows

    def project_post(self, token, rest):
        p = store.project_by_token(token)
        if not p:
            return self.not_found()
        owner = self.is_owner()
        if not owner and not re.fullmatch(r'/api/(verdict|voice|wording|undo|redo)/[a-z0-9-]{1,120}|/api/queue/send', rest):     # taps and lines read aloud have their own bounds
            for kind, key in (('visitor', (token, self.visitor())), ('link', token)):
                if not RATE.allow((kind, key), *LIMITS[kind]):
                    return self.fail('Too many notes in a short time. Wait a minute and try again.', 429)
        data = self.body_json()
        by = str(data.get('author') or '').strip()[:60]
        if (m := re.fullmatch(r'/api/(notes|wording|voice|verdict|choose|discard|undo|redo)/(scene-[a-z0-9-]{1,40})(/.*)?', rest)) and filmmap.is_scene(p, m.group(2)):
            rest = self.scene_post(p, rest, m.group(1), m.group(2), data)
            if rest is None:
                return
        if rest == '/api/queue/send':
            only = data.get('item')
            pick = None
            if only:
                sc = filmmap.build(p, only) if str(only).startswith('scene-') else None
                its = {only} | ({b['item'] for b in sc['boards']} | set(sc.get('items') or []) if sc else set())
                pick = lambda x: x['item'] in its
            return self.send_json(self.send_queue(p, by, pick=pick))
        if rest == '/api/queue/item':      # change or take back what waits
            text = data.get('text')
            x = next((x for x in drafts.mine(p, by) if x['id'] == data.get('id')), None)
            field = {'wording': 'own', 'discard': 'why'}.get(x and x['kind'], 'text')
            body = None if data.get('delete') else {field: str(text or '').strip()[:4000]}
            if body is not None and field != 'why' and not any(body.values()):
                body = None
            drafts.revise(p, int(data.get('id') or 0), by, body=body)
            return self.send_json({'items': self.queued(p, by)})
        m = re.fullmatch(r'/api/notes/([a-z0-9-]{1,120})/-(\d{1,6})', rest)
        if m:      # a note that is still waiting: edit it or take it back; nothing else can happen to it yet
            if data.get('action') == 'delete':
                drafts.revise(p, int(m.group(2)), by, body=None)
                return self.send_json({'note': None, 'mtime': drafts.changed_at(p)})
            if data.get('action') == 'edit':
                drafts.revise(p, int(m.group(2)), by, body={k: data[k] for k in ('text', 'drawing', 'pin', 'image') if data.get(k) is not None})
            note = next((n for n in drafts.notes(p, m.group(1), by, [], self.line_of(p, m.group(1))) if n['id'] == -int(m.group(2))), None)
            return self.send_json({'note': note, 'mtime': drafts.changed_at(p)})
        m = re.fullmatch(r'/api/discard/([a-z0-9-]{1,120})', rest)
        if m and data.get('undo'):      # taken back: what only waits is dropped; what was sent is brought back at once
            iid, note = m.group(1), data.get('note')
            waiting = [x for x in drafts.mine(p, by) if x['kind'] == 'discard' and x['item'] == iid and x['body'].get('note') == note]
            if waiting:
                drafts.remove(p, {x['id'] for x in waiting})
            else:
                inbox.discard(p, iid, note=note, by=by, undo=True)
            return self.send_json({'ok': True})
        answer_m = re.fullmatch(r'/api/(answer|choose)/([a-z0-9-]{1,120})', rest)
        if answer_m and by:
            self.flush_for(p, by, answer_m.group(2))
        if data.pop('queue', False):
            if answer_m:
                data.pop('queue', None)      # an answer sends itself at once, with its notes
            else:
                return self.queue_write(p, rest, data, by)
        if m := re.fullmatch(r'/api/discard/([a-z0-9-]{1,120})', rest):
            if not by:
                raise store.RetakeError('Missing author name.')
            inbox.discard(p, m.group(1), note=data.get('note'), why=data.get('why') or '', by=by, question=bool(data.get('question')))
            return self.send_json({'ok': True})
        m = re.fullmatch(r'/api/verdict/([a-z0-9-]{1,120})', rest)
        if m:
            d = script.load(p, store.version_of(store.get_video(p, m.group(1)), int(data.get('version') or 0) or None))
            if not d:
                raise store.RetakeError('This has no script.')
            line_id, step, by = data.get('line'), data.get('step'), str(data.get('author') or '')
            hflags = None
            if not data.get('all'):
                x = script.line_of(d, line_id)
                script.check_sig(x, data.get('sig'))
                key = script.wording_key(m.group(1), d)
                before = history.state(p, m.group(1), d, line_id)
                got = script.record(p, m.group(1), d, line_id=line_id, verdict=data.get('verdict'), by=by)
                after = history.state(p, m.group(1), d, line_id)
                hflags = history.remember(p, key, line_id, before, after, step)
            else:
                got = script.record(p, m.group(1), d, line_id=line_id, verdict=data.get('verdict'), all_rest=True,
                                    by=by, skip={str(x) for x in (data.get('skip') or [])[:2000]})
            out = {'verdicts': got}
            if hflags:
                out['history'] = {str(line_id): hflags}
            return self.send_json(out)
        m = re.fullmatch(r'/api/(undo|redo)/([a-z0-9-]{1,120})', rest)
        if m:
            item, undo = m.group(2), m.group(1) == 'undo'
            d = self.script_of(p, item, data)
            key = script.wording_key(item, d)
            line_id, by = data.get('line'), str(data.get('author') or '')
            ok = history.back(p, item, d, line_id, undo=undo, by=by)
            if not ok:
                raise store.RetakeError('nothing to undo' if undo else 'nothing to redo')
            out = {'wording': script.wording(p, item, d), 'history': {str(line_id): history.flags(p, key, line_id)}}
            if not d.get('translation'):
                out['verdicts'] = script.verdicts(p, item, d)
            return self.send_json(out)
        m = re.fullmatch(r'/api/(voice|wording)/([a-z0-9-]{1,120})', rest)
        if m:
            d = self.script_of(p, m.group(2), data)
            if m.group(1) == 'wording':
                item = m.group(2)
                line_id, step, by = data.get('line'), data.get('step'), str(data.get('author') or '')
                x = script.line_of(d, line_id)
                script.check_sig(x, data.get('sig'))
                key = script.wording_key(item, d)
                before = history.state(p, item, d, line_id)
                got = script.word(p, item, d, line_id, own=data.get('own'), take_no=data.get('take'), keep=data.get('keep'), pause=data.get('pause'), say_as=data.get('say_as'), by=by)
                after = history.state(p, item, d, line_id)
                hflags = history.remember(p, key, line_id, before, after, step)
                return self.send_json({'wording': got, 'history': {str(line_id): hflags}})
            x = script.line_of(d, data.get('line'))
            if not x:
                raise store.RetakeError('That line is no longer there. Reload the page.')
            if d.get('translation') and (not self.script_voice(d) or x.get('translation') == 'missing'):
                return self.fail('No voice for this line.', 503)
            which = data.get('which')
            if which == 'new' and x.get('audio'):
                f = script.recording(p, x['audio'])
                if not f:
                    return self.fail(f"The recording {x['audio']} isn't there.", 404)
                return self.send_bytes(voice.played(f), 'audio/wav')
            if which in ('text', 'say_as'):      # typed words; or how a line is to be said, spelled for the voice
                text, exact = ' '.join(str(data.get('text') or '').split())[:600], which == 'say_as'
            else:
                text, exact = script.spoken(x, which)
                mine = which == 'new' and script.wording(p, m.group(2), d).get(str(x.get('id')), {}).get('say_as')
                if mine:
                    text, exact = mine, True
            if not text:
                raise store.RetakeError('Nothing to say.')
            seed, lang = 1 + max(0, min(99, int(data.get('take') or 0))), 'en' if d.get('lang') == 'en' else str(d.get('lang') or 'en')[:8]
            sound = voice.cached(p, text, lang, seed, exact)
            if not sound:
                if not RATE.allow(('voice', token), *VOICE_LIMIT):
                    return self.fail('Too much to read in a short time. Wait a few minutes.', 429)
                try:
                    sound = voice.say(p, text, lang, seed, exact)
                except voice.Silent as e:
                    return self.fail(str(e), 503)
            return self.send_bytes(sound, 'audio/wav')
        m = re.fullmatch(r'/api/choose/([a-z0-9-]{1,120})', rest)
        if m:
            got = inbox.choose(p, m.group(1), int(data.get('note') or 0), int(data.get('reply') or 0), str(data.get('choice') or ''), str(data.get('author') or ''))
            return self.send_json({'answer': got})
        m = re.fullmatch(r'/api/answer/([a-z0-9-]{1,120})', rest)
        if m:
            a = inbox.answer(p, m.group(1), str(data.get('choice') or ''), str(data.get('author') or ''))
            return self.send_json({'answer': a})
        m = re.fullmatch(r'/api/notes/([a-z0-9-]{1,120})', rest)
        if m:
            n = store.add_note(p, m.group(1), text=str(data.get('text') or ''), author=str(data.get('author') or ''),
                               version=data.get('version'), t=data.get('t') or 0, t2=data.get('t2'),
                               pin=data.get('pin'), drawing=data.get('drawing'), image_data_url=data.get('image'),
                               browser=data.get('browser'), lang=data.get('lang'), line_id=data.get('line_id'), shot=data.get('shot'),
                               pic=data.get('pic'), into=data.get('into'), of=data.get('of'), board_version=data.get('board_version'))
            return self.send_json({'note': n | {'mine': True, 'browser': None}, 'mtime': store.notes_mtime(p, m.group(1))})
        m = re.fullmatch(r'/api/notes/([a-z0-9-]{1,120})/(\d{1,6})', rest)
        if m:
            vid, nid = m.group(1), int(m.group(2))
            action = data.get('action')
            author = str(data.get('author') or '').strip()[:60]
            if action == 'status':
                st = str(data.get('status') or '')
                if st not in ('approved', 'still_there', 'open'):
                    raise store.RetakeError('Invalid status.')
                n = store.set_status(p, vid, nid, st, author=author, comment=str(data.get('comment') or ''))
            elif action == 'fixed':
                # a person editing the video (the owner, e.g. a human editor) marks the note fixed; clients cannot
                if not owner:
                    return self.fail('Only the owner can mark a note fixed.', 403)
                ver = data.get('version')
                n = store.reply_note(p, vid, nid, text=str(data.get('text') or ''), author=author or 'Editor',
                                     fixed=True, fixed_in=int(ver) if str(ver or '').isdigit() else None, kind='person')
            elif action == 'reply':
                if not author:
                    raise store.RetakeError('Missing author name.')
                n = store.reply_note(p, vid, nid, text=str(data.get('text') or ''), author=author, kind='person')
            elif action == 'delete':
                store.delete_note(p, vid, nid, browser=store.OWNER if owner else data.get('browser'), name=author)
                n = None
            elif action == 'edit':
                n = store.edit_note(p, vid, nid, browser=store.OWNER if owner else data.get('browser'), name=author,
                                    text=str(data.get('text') or ''), drawing=data.get('drawing'), pin=data.get('pin'),
                                    image_data_url=data.get('image'))
            else:
                raise store.RetakeError('Unknown action.')
            if n:
                n = {k: x for k, x in n.items() if k not in ('browser', 'history')}
            return self.send_json({'note': n, 'mtime': store.notes_mtime(p, vid)})
        return self.not_found()


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 256      # twelve tabs at once must not overflow the listen backlog


def serve(port: int = DEFAULT_PORT, share: bool = False):
    srv = Server(('127.0.0.1', port), Handler)
    srv.daemon_threads = True
    st = store.jload(tunnel.STATE, {})
    st['server_pid'], st['port'] = os.getpid(), port
    store.jsave(tunnel.STATE, st)
    print(f'Retake is running: http://localhost:{port}/  (Ctrl+C to stop)', flush=True)
    print('First time in a browser? Run `retake open` to let it see your projects.', flush=True)
    if share:
        try:
            s = tunnel.start(port, wait=False)
            print(f'Outside link: {s["url"]}', flush=True)
        except store.RetakeError as e:
            print(f'Outside link failed: {e}', flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        if share and not tunnel.status().get('fixed'):
            tunnel.stop()

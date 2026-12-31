"""Light copies (720p H.264) and thumbnails, made with ffmpeg in the background.

The original file is never touched. Everything here lives in <project>/review/_media/ and can be deleted.
"""
from __future__ import annotations

import array
import math
import os
import queue
import re
import shutil
import subprocess
import threading

from . import store

PROXY_OVER_MB = 40          # bigger files get a light copy so phones load fast
WEB_CODECS = {'h264', 'vp8', 'vp9', 'av1'}

_jobs: queue.Queue = queue.Queue()
_pending: set = set()
_lock = threading.Lock()
_worker = None


def ffmpeg() -> str | None:
    return shutil.which('ffmpeg') or ('/opt/homebrew/bin/ffmpeg' if os.path.exists('/opt/homebrew/bin/ffmpeg') else None)


def media_dir(project: dict) -> str:
    return os.path.join(project['folder'], 'review', '_media')


def proxy_path(project, vid, v) -> str:
    return os.path.join(media_dir(project), f'{vid}_v{v}.mp4')


def thumb_path(project, vid, v) -> str:
    return os.path.join(media_dir(project), f'{vid}_v{v}.jpg')


def needs_proxy(version: dict) -> bool:
    if store.kind(version.get('file', '')) not in (None, 'film'):
        return False
    return version.get('size_mb', 0) > PROXY_OVER_MB or (version.get('codec') or 'h264') not in WEB_CODECS


def fresh(out: str, src: str) -> bool:
    return os.path.isfile(out) and os.path.getsize(out) > 0 and os.path.getmtime(out) >= os.path.getmtime(src)


def playable(project: dict, vid: str, version: dict) -> str | None:
    """Path the browser should get, or None while the light copy is being made for a file it cannot play."""
    src = os.path.join(project['folder'], version['file'])
    if needs_proxy(version):
        out = proxy_path(project, vid, version['v'])
        if fresh(out, src):
            return out
        request(project, vid, version)
        if (version.get('codec') or 'h264') not in WEB_CODECS:
            return None
    return src


def poster_path(project, vid, n) -> str:
    return os.path.join(media_dir(project), f'{vid}_v{n}.poster.jpg')


def poster_time(project: dict, vid: str, version: dict) -> float | None:
    """Seconds of the first bright picture (the poster), or None while it is being made."""
    if store.kind(version['file']) != 'film':
        return None
    out = poster_path(project, vid, version['v'])
    if fresh(out, os.path.join(project['folder'], version['file'])):
        try:
            with open(out[:-4] + '.txt') as fh:
                return float(fh.read())
        except (OSError, ValueError):
            return None
    request(project, vid, version)
    return None


def first_bright(levels: list) -> int:
    """Index of the first picture that is out of the black, once its fade-in has stopped rising."""
    i = next((k for k, y in enumerate(levels) if y >= 24), max(range(len(levels)), key=levels.__getitem__))
    while i + 1 < len(levels) and levels[i + 1] > levels[i] * 1.03:
        i += 1
    return i


def make_poster(ff: str, project: dict, vid: str, version: dict):
    src = os.path.join(project['folder'], version['file'])
    out = poster_path(project, vid, version['v'])
    r = subprocess.run([ff, '-nostdin', '-v', 'error', '-t', '12', '-i', src, '-an', '-vf',
                        'fps=4:round=down,scale=160:-2,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-',
                        '-f', 'null', '-'], capture_output=True, text=True, timeout=300)
    levels = [float(x) for x in re.findall(r'YAVG=([0-9.]+)', r.stdout)]
    if not levels:
        return
    fps = version.get('fps') or 30
    n = round(first_bright(levels) / 4 * fps)
    tmp = out + '.tmp.jpg'
    subprocess.run([ff, '-nostdin', '-v', 'error', '-y', '-ss', f'{n / fps:.4f}', '-i', src, '-frames:v', '1',
                    '-q:v', '3', tmp], check=False, timeout=120)
    if os.path.isfile(tmp):
        with open(out[:-4] + '.txt', 'w') as fh:
            fh.write(f'{(n + 0.5) / fps:.6f}')
        os.replace(tmp, out)


def strip_path(project, vid, n) -> str:
    return os.path.join(media_dir(project), f'{vid}_v{n}.strip.jpg')


def strip_info(project: dict, vid: str, version: dict) -> dict | None:
    """The sheet of small pictures shown while the hand moves along the timeline, or None while it is being made."""
    out = strip_path(project, vid, version['v'])
    if store.kind(version['file']) != 'film':
        return None
    if not fresh(out, os.path.join(project['folder'], version['file'])):
        request(project, vid, version)
        return None
    return store.jload(out[:-4] + '.json', None)


def make_strip(ff: str, project: dict, vid: str, version: dict):
    src = os.path.join(project['folder'], version['file'])
    out = strip_path(project, vid, version['v'])
    dur, cols = version.get('duration') or 0, 10
    if not dur:
        return
    step = max(1, math.ceil(dur / 150))
    n = max(1, math.ceil(dur / step))
    h = round(160 * (version.get('height') or 9) / (version.get('width') or 16) / 2) * 2
    tmp = out + '.tmp.jpg'
    subprocess.run([ff, '-nostdin', '-v', 'error', '-y', '-i', src, '-an', '-vf',
                    f'fps=1/{step}:round=up,scale=160:{h},tile={cols}x{math.ceil(n / cols)}', '-frames:v', '1', '-q:v', '5', tmp],
                   check=False, timeout=600)
    if os.path.isfile(tmp):
        store.jsave(out[:-4] + '.json', {'step': step, 'cols': cols, 'n': n, 'h': h})
        os.replace(tmp, out)


def wave(project: dict, vid: str, version: dict, track: int = 0) -> dict:
    """Peaks of the sound, 20 a second, 0 to 100. Made once, so the page never downloads the film to draw it."""
    src = os.path.join(project['folder'], version['file'])
    out = os.path.join(media_dir(project), f'{vid}_v{version["v"]}.wave{track}.json')
    if fresh(out, src):
        return store.jload(out, {'rate': 20, 'peaks': []})
    ff, peaks = ffmpeg(), []
    if ff:
        raw = subprocess.run([ff, '-nostdin', '-v', 'error', '-i', src, '-map', f'0:a:{track}', '-ac', '1', '-ar', '8000',
                              '-f', 's16le', '-'], capture_output=True, timeout=300).stdout
        a = array.array('h', raw[:len(raw) // 2 * 2])
        peaks = [max(max(a[i:i + 400]), -min(a[i:i + 400])) for i in range(0, len(a), 400)]
    top = max(peaks, default=0) or 1
    data = {'rate': 20, 'peaks': [round(p * 100 / top) for p in peaks]}
    os.makedirs(media_dir(project), exist_ok=True)
    store.jsave(out, data)
    return data


_one = threading.Lock()


def with_sound(project: dict, vid: str, version: dict, src: str, i: int) -> str | None:
    """A copy of `src` with only audio track i (streams copied, so the picture is bit for bit the same).
    Chrome cannot switch the audio tracks of one file, so each language gets its own file."""
    if not 0 < i < len(version.get('langs') or []):
        return src          # track 0 is what the browser plays anyway
    out = os.path.join(media_dir(project), f'{vid}_v{version["v"]}_a{i}.mp4')
    with _one:
        if fresh(out, src):
            return out
        ff = ffmpeg()
        if not ff:
            return None
        os.makedirs(media_dir(project), exist_ok=True)
        tmp = out + '.tmp.mp4'
        r = subprocess.run([ff, '-nostdin', '-v', 'error', '-y', '-i', src, '-map', '0:v:0', '-map', f'0:a:{i}',
                            '-c', 'copy', '-movflags', '+faststart', tmp], check=False, timeout=600)
        if r.returncode:
            return None
        os.replace(tmp, out)
    return out


def thumb(project: dict, vid: str, version: dict) -> str | None:
    src = os.path.join(project['folder'], version['file'])
    out = thumb_path(project, vid, version['v'])
    if fresh(out, src):
        return out
    request(project, vid, version)
    return None


def request(project: dict, vid: str, version: dict):
    key = (project['folder'], vid, version['v'])
    with _lock:
        if key in _pending:
            return
        _pending.add(key)
    _jobs.put((project, vid, dict(version)))
    _ensure_worker()


def _ensure_worker():
    global _worker
    with _lock:
        if _worker and _worker.is_alive():
            return
        _worker = threading.Thread(target=_run, name='retake-media', daemon=True)
        _worker.start()


def _run():
    while True:
        project, vid, version = _jobs.get()
        try:
            make(project, vid, version)
        except Exception:   # a broken file must not stop the worker
            pass
        finally:
            with _lock:
                _pending.discard((project['folder'], vid, version['v']))


def make(project: dict, vid: str, version: dict):
    ff = ffmpeg()
    if not ff:
        return
    src = os.path.join(project['folder'], version['file'])
    if not os.path.isfile(src):
        return      # taken away while it waited in the queue
    os.makedirs(media_dir(project), exist_ok=True)
    th = thumb_path(project, vid, version['v'])
    kind = store.kind(version['file'])
    if kind != 'film':
        if not fresh(th, src):
            tmp = th + '.tmp.jpg'
            args = (['-i', src, '-vf', "scale='min(480,iw)':-2", '-frames:v', '1'] if kind == 'picture' else
                    ['-i', src, '-filter_complex', 'color=c=white:s=480x270[bg];[0:a]showwavespic=s=480x270:colors=0x2F6BFF[w];[bg][w]overlay', '-frames:v', '1'])
            subprocess.run([ff, '-nostdin', '-v', 'error', '-y', *args, '-q:v', '4', tmp], check=False, timeout=120)
            if os.path.isfile(tmp):
                os.replace(tmp, th)
        return
    if not fresh(th, src):
        at = min(1.0, (version.get('duration') or 2) / 3)
        tmp = th + '.tmp.jpg'
        subprocess.run([ff, '-nostdin', '-v', 'error', '-y', '-ss', f'{at:.2f}', '-i', src, '-frames:v', '1',
                        '-vf', "scale='if(gt(iw,ih),640,-2)':'if(gt(iw,ih),-2,640)'", '-q:v', '4', tmp],
                       check=False, timeout=120)
        if os.path.isfile(tmp):
            os.replace(tmp, th)
    if not fresh(poster_path(project, vid, version['v']), src):
        make_poster(ff, project, vid, version)
    if not fresh(strip_path(project, vid, version['v']), src):
        make_strip(ff, project, vid, version)
    if needs_proxy(version):
        out = proxy_path(project, vid, version['v'])
        if not fresh(out, src):
            tmp = out + '.tmp.mp4'
            r = subprocess.run([ff, '-nostdin', '-v', 'error', '-y', '-i', src,
                                '-map', '0:v:0', '-map', '0:a?',      # keep every language
                                '-vf', "scale='if(gt(iw,ih),1280,-2)':'if(gt(iw,ih),-2,1280)':flags=lanczos",
                                '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-maxrate', '3500k',
                                '-bufsize', '7000k', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k',
                                '-movflags', '+faststart', tmp], check=False, timeout=3600)
            if r.returncode == 0 and os.path.isfile(tmp):
                os.replace(tmp, out)
            elif os.path.isfile(tmp):
                os.remove(tmp)


# ---------------------------------------------------------------- light previews for board pictures and clips
import hashlib
import struct

PREVIEW_WIDTH = 1600
PREVIEW_QUALITY = 82
PREVIEW_CLIP_WIDTH = 640
_pic_hash: dict = {}
_pic_lock = threading.Lock()
_pic_size: dict = {}


def file_hash(path: str) -> str:
    """A short content hash: same bytes, same address; republished bytes get a new one."""
    try:
        st = os.stat(path)
        key = (path, st.st_mtime_ns, st.st_size)
    except OSError:
        return ''
    with _pic_lock:
        got = _pic_hash.get(key)
    if got:
        return got
    h = hashlib.sha1()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    out = h.hexdigest()[:16]
    with _pic_lock:
        _pic_hash[key] = out
    return out


def image_size(path: str) -> tuple[int, int] | None:
    """Width and height from the picture header (PNG, JPEG, WebP), else ffprobe."""
    try:
        st = os.stat(path)
        key = (path, st.st_mtime_ns, st.st_size)
    except OSError:
        return None
    with _pic_lock:
        if key in _pic_size:
            return _pic_size[key]
    w = h = 0
    try:
        with open(path, 'rb') as fh:
            head = fh.read(32)
            if head[:8] == b'\x89PNG\r\n\x1a\n' and len(head) >= 24:
                w, h = struct.unpack('>II', head[16:24])
            elif head[:2] == b'\xff\xd8':
                fh.seek(2)
                while True:
                    b = fh.read(1)
                    if not b:
                        break
                    if b != b'\xff':
                        continue
                    m = fh.read(1)
                    while m == b'\xff':
                        m = fh.read(1)
                    if not m:
                        break
                    if m[0] in (0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf):
                        seg = fh.read(7)
                        if len(seg) >= 7:
                            h, w = struct.unpack('>HH', seg[3:7])
                        break
                    ln = fh.read(2)
                    if len(ln) < 2:
                        break
                    skip = struct.unpack('>H', ln)[0] - 2
                    if skip < 0:
                        break
                    fh.seek(skip, 1)
            elif head[:4] == b'RIFF' and head[8:12] == b'WEBP':
                kind = head[12:16]
                if kind == b'VP8X' and len(head) >= 30:
                    w = 1 + int.from_bytes(head[24:27], 'little')
                    h = 1 + int.from_bytes(head[27:30], 'little')
                elif kind == b'VP8 ' and len(head) >= 30:
                    w = int.from_bytes(head[26:28], 'little') & 0x3fff
                    h = int.from_bytes(head[28:30], 'little') & 0x3fff
                elif kind == b'VP8L' and len(head) >= 25:
                    bits = int.from_bytes(head[21:25], 'little')
                    w = (bits & 0x3fff) + 1
                    h = ((bits >> 14) & 0x3fff) + 1
    except OSError:
        return None
    if not w or not h:
        ff = shutil.which('ffprobe')
        if ff:
            try:
                r = subprocess.run([ff, '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height',
                                    '-of', 'csv=p=0:s=x', path], capture_output=True, text=True, timeout=10)
                parts = r.stdout.strip().split('x')
                if len(parts) == 2 and parts[0].isdigit() and parts[1].isdigit():
                    w, h = int(parts[0]), int(parts[1])
            except (OSError, subprocess.TimeoutExpired):
                pass
    if not w or not h:
        return None
    out = (w, h)
    with _pic_lock:
        _pic_size[key] = out
    return out


def preview_dirs(project: dict) -> list[str]:
    from . import inbox
    out = []
    src = inbox.source()
    if src:
        out.append(os.path.join(src, 'previews'))
    if project and project.get('folder'):
        out.append(os.path.join(project['folder'], 'review', '_previews'))
    return out


def preview_name(path: str, kind: str = 'picture') -> str:
    h = file_hash(path)
    return f'{h}.webp' if kind == 'picture' else f'{h}.mp4'


def preview_path_for(project: dict, path: str, kind: str = 'picture') -> str | None:
    name = preview_name(path, kind)
    sub = '' if kind == 'picture' else 'clips'
    for root in preview_dirs(project):
        f = os.path.join(root, sub, name)
        if os.path.isfile(f) and os.path.getsize(f) > 0:
            return f
    return None


def make_preview(src: str, dest: str, kind: str = 'picture') -> bool:
    ff = ffmpeg()
    if not ff or not os.path.isfile(src):
        return False
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = f'{dest}.{os.getpid()}.{threading.get_ident()}.tmp.{os.path.splitext(dest)[1].lstrip(".") or "bin"}'
    if kind == 'picture':
        args = [ff, '-nostdin', '-v', 'error', '-y', '-i', src, '-frames:v', '1',
                '-vf', f"scale='min({PREVIEW_WIDTH},iw)':-2", '-c:v', 'libwebp', '-quality', str(PREVIEW_QUALITY),
                '-compression_level', '4', tmp]
    else:
        args = [ff, '-nostdin', '-v', 'error', '-y', '-i', src, '-an',
                '-vf', f"scale='min({PREVIEW_CLIP_WIDTH},iw)':-2", '-c:v', 'libx264', '-preset', 'veryfast',
                '-crf', '28', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', tmp]
    r = subprocess.run(args, capture_output=True, timeout=600)
    if r.returncode == 0 and os.path.isfile(tmp) and os.path.getsize(tmp) > 0:
        os.replace(tmp, dest)
        return True
    try:
        os.remove(tmp)
    except OSError:
        pass
    return False


def ensure_preview(project: dict, src: str, kind: str = 'picture', write_to: str | None = None) -> str:
    """The preview for `src`, made if needed. `write_to` chooses the folder (publishing); else the project's cache."""
    h = file_hash(src)
    if not h:
        return ''
    name = f'{h}.webp' if kind == 'picture' else f'{h}.mp4'
    sub = '' if kind == 'picture' else 'clips'
    for root in preview_dirs(project):
        f = os.path.join(root, sub, name)
        if os.path.isfile(f) and os.path.getsize(f) > 0:
            return h
    root = write_to or (preview_dirs(project)[-1] if project else '')
    if not root:
        return ''
    dest = os.path.join(root, sub, name)
    if not (os.path.isfile(dest) and os.path.getsize(dest) > 0):
        try:
            make_preview(src, dest, kind)
        except OSError:
            return ''
    return h if os.path.isfile(dest) and os.path.getsize(dest) > 0 else ''


def preview_all_dir(folder: str, workers: int = 8) -> tuple[int, int]:
    """Make previews for every picture and clip a published board names, beside it in previews/."""
    import json
    from concurrent.futures import ThreadPoolExecutor
    pics, clips = set(), set()
    board_files = []
    for d in (folder, os.path.join(folder, 'versions')):
        if os.path.isdir(d):
            board_files += [os.path.join(d, f) for f in os.listdir(d) if f.endswith('.board.json')]
    for bf in board_files:
        try:
            d = json.load(open(bf, encoding='utf-8'))
        except (OSError, ValueError):
            continue
        for s in d.get('shots') or []:
            for key in ('pictures', 'clean', 'images'):
                for f in s.get(key) or []:
                    if isinstance(f, str) and os.path.isfile(os.path.join(folder, os.path.basename(f))):
                        pics.add(os.path.basename(f))
            if s.get('clip'):
                c = os.path.basename(str(s['clip']))
                if os.path.isfile(os.path.join(folder, c)):
                    clips.add(c)
    out = os.path.join(folder, 'previews')
    jobs = [(os.path.join(folder, f), os.path.join(out, f'{file_hash(os.path.join(folder, f))}.webp'), 'picture') for f in sorted(pics)]
    jobs += [(os.path.join(folder, f), os.path.join(out, 'clips', f'{file_hash(os.path.join(folder, f))}.mp4'), 'clip') for f in sorted(clips)]
    todo = [(s, d, k) for s, d, k in jobs if not (os.path.isfile(d) and os.path.getsize(d) > 0)]
    if todo:
        os.makedirs(out, exist_ok=True)
        with ThreadPoolExecutor(max_workers=max(1, workers)) as ex:
            list(ex.map(lambda j: make_preview(*j), todo))
    man = {'pictures': {}, 'clips': {}}
    for src, dest, kind in jobs:
        if os.path.isfile(dest) and os.path.getsize(dest) > 0:
            try:
                st = os.stat(src)
                man['pictures' if kind == 'picture' else 'clips'][os.path.basename(src)] = [file_hash(src), st.st_size, st.st_mtime_ns]
            except OSError:
                pass
    import json as _json
    txt = _json.dumps(man, ensure_ascii=False, indent=1)
    mp = os.path.join(out, 'manifest.json')
    old = open(mp, encoding='utf-8').read() if os.path.isfile(mp) else ''
    if old != txt:
        os.makedirs(out, exist_ok=True)
        open(mp, 'w', encoding='utf-8').write(txt + '\n')
        _manifest_cache.pop(os.path.dirname(out), None)
    return len(pics), len(clips)


_manifest_cache: dict = {}


def preview_manifest(project: dict) -> dict:
    for root in preview_dirs(project):
        f = os.path.join(root, 'manifest.json')
        try:
            st = os.stat(f)
        except OSError:
            continue
        key = (st.st_mtime_ns, st.st_size)
        got = _manifest_cache.get(root)
        if got and got[0] == key:
            return got[1]
        val = store.jload(f, {}) or {}
        _manifest_cache[root] = (key, val)
        return val
    return {}

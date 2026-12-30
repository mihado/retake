"""Light copies (720p H.264) and thumbnails, made with ffmpeg in the background.

The original file is never touched. Everything here lives in <project>/review/_media/ and can be deleted.
"""
from __future__ import annotations

import os
import queue
import re
import shutil
import subprocess
import threading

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
    os.makedirs(media_dir(project), exist_ok=True)
    th = thumb_path(project, vid, version['v'])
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

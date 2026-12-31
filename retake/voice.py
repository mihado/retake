"""Lines read aloud as they are needed, by whatever voice is plugged in.

RETAKE_VOICE is an http(s) URL or a command. It gets {"text", "lang", "seed", "exact"} (a POST body, or on stdin) and
gives back a sound file (the reply, or stdout). `exact` means: already written the way it should be said. One request
at a time. What was made is kept in <project>/review/_voice/, so a line always sounds the same; change
RETAKE_VOICE_ID when the voice itself changes.
"""
from __future__ import annotations

import array
import base64
import hashlib
import io
import json
import math
import os
import re
import shlex
import subprocess
import threading
import urllib.request
import wave

from . import media, store

RATE = 24000
CHUNK = 200        # characters sent at once
SENTENCE_GAP = 0.35
_one = threading.Lock()


class Silent(store.RetakeError):
    """No voice, or it did not answer."""


def configured() -> str:
    return os.environ.get('RETAKE_VOICE', '')


def chunks(text: str) -> list[str]:
    out = ['']
    for x in re.findall(r'[^.!?…]*[.!?…]+["”\']*\s*|[^.!?…]+$', text):
        if out[-1] and len(out[-1]) + len(x) > CHUNK:
            out.append('')
        out[-1] += x
    return [x.strip() for x in out if x.strip()]


def path(project: dict, text: str, lang: str, seed: int, exact: bool) -> str:
    key = json.dumps([os.environ.get('RETAKE_VOICE_ID') or configured(), lang, text, seed, exact], ensure_ascii=False)
    return os.path.join(project['folder'], 'review', '_voice', hashlib.sha1(key.encode()).hexdigest()[:24] + '.wav')


def _ask(req: dict) -> bytes:
    voice = configured()
    body = json.dumps(req, ensure_ascii=False).encode()
    try:
        if re.match(r'https?://', voice):
            with urllib.request.urlopen(urllib.request.Request(voice, data=body, headers={'content-type': 'application/json'}), timeout=90) as r:
                return r.read()
        r = subprocess.run(shlex.split(voice), input=body, capture_output=True, timeout=90)
        if r.returncode or not r.stdout:
            raise OSError(r.stderr.decode(errors='replace')[-300:])
        return r.stdout
    except (OSError, subprocess.TimeoutExpired) as e:
        print(f'voice: {e}', flush=True)
        raise Silent("The voice isn't answering.")


def pcm(sound: bytes) -> array.array:
    """Any sound file as 16 bit mono samples at RATE."""
    r = subprocess.run([media.ffmpeg(), '-nostdin', '-v', 'error', '-i', 'pipe:0', '-ac', '1', '-ar', str(RATE), '-f', 's16le', 'pipe:1'],
                       input=sound, capture_output=True, timeout=60)
    a = array.array('h', r.stdout[:len(r.stdout) // 2 * 2])
    if not a:
        raise Silent('The voice gave back no sound.')
    return a


def level(a: array.array) -> array.array:
    """The same loudness for every piece, its silent ends trimmed, faded so that joining never clicks."""
    step = RATE // 100
    loud = [math.sqrt(sum(x * x for x in a[i:i + step]) / max(1, len(a[i:i + step]))) for i in range(0, len(a), step)]
    floor = max(loud) * 0.02
    voiced = [i for i, v in enumerate(loud) if v > floor]
    if not voiced or max(loud) == 0:
        return a
    a = a[max(0, voiced[0] - 3) * step:(voiced[-1] + 6) * step]
    body = [loud[i] ** 2 for i in voiced if loud[i] > max(loud) * 0.1]
    gain = min(32768 * 10 ** (-20 / 20) / math.sqrt(sum(body) / len(body)),       # -20 dBFS while speaking
               32768 * 10 ** (-1.5 / 20) / max(1, max(max(a), -min(a))))          # and no peak above -1.5
    out = array.array('h', (int(x * gain) for x in a))
    fade = min(RATE // 100, len(out) // 2)
    for i in range(fade):
        out[i] = int(out[i] * i / fade)
        out[-1 - i] = int(out[-1 - i] * i / fade)
    return out


def wav(a: array.array) -> bytes:
    b = io.BytesIO()
    with wave.open(b, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(a.tobytes())
    return b.getvalue()


def played(f: str) -> bytes:
    """A recording, at the loudness of everything else."""
    with open(f, 'rb') as fh:
        return wav(level(pcm(fh.read())))


def peaks(project: dict, text: str, lang: str, seed: int, exact: bool = False, rate: int = 10) -> dict | None:
    """Small waveform for a cached voice, kept beside it. None when that voice has not been made yet."""
    src = path(project, text, lang, seed, exact)
    if not os.path.isfile(src):
        return None
    cache = src + '.peaks.json'
    try:
        with open(cache, encoding='utf-8') as fh:
            got = json.load(fh)
        if isinstance(got, dict) and isinstance(got.get('peaks'), str) and 'dur' in got:
            return got
    except (OSError, ValueError):
        pass
    try:
        with wave.open(src, 'rb') as w:
            ch, sw, sr, n = w.getnchannels(), w.getsampwidth(), w.getframerate() or RATE, w.getnframes()
            if sw != 2:
                return None
            a = array.array('h')
            raw = w.readframes(n)
            a.frombytes(raw[:len(raw) // 2 * 2])
        if ch > 1:
            a = a[::ch]
        dur = len(a) / sr if sr else 0.0
        per = max(1, int(sr / rate))
        vals = bytearray()
        for i in range(0, len(a), per):
            chunk = a[i:i + per]
            if not chunk:
                break
            mx, mn = max(chunk), min(chunk)
            m = mx if mx >= -mn else -mn
            vals.append(min(255, int(m * 255 / 32768)))
        out = {'dur': round(dur, 3), 'rate': rate, 'peaks': base64.b64encode(bytes(vals)).decode()}
        try:
            tmp = cache + '.tmp'
            with open(tmp, 'w', encoding='utf-8') as fh:
                json.dump(out, fh, separators=(',', ':'))
            os.replace(tmp, cache)
        except OSError:
            pass
        return out
    except (OSError, wave.Error, ValueError):
        return None


def cached(project: dict, text: str, lang: str, seed: int, exact: bool = False) -> bytes | None:
    try:
        with open(path(project, text, lang, seed, exact), 'rb') as fh:
            return fh.read()
    except OSError:
        return None


def say(project: dict, text: str, lang: str, seed: int, exact: bool = False) -> bytes:
    if not configured():
        raise Silent('No voice is set up here.')
    with _one:
        have = cached(project, text, lang, seed, exact)
        if have:
            return have
        out = array.array('h')
        for i, part in enumerate(chunks(text)):
            if i:
                out.extend([0] * int(SENTENCE_GAP * RATE))
            out.extend(level(pcm(_ask({'text': part, 'lang': lang, 'seed': seed, 'exact': exact}))))
        if not out:
            raise store.RetakeError('Nothing to say.')
        data, f = wav(out), path(project, text, lang, seed, exact)
        os.makedirs(os.path.dirname(f), exist_ok=True)
        with open(f + '.tmp', 'wb') as fh:
            fh.write(data)
        os.replace(f + '.tmp', f)
        return data

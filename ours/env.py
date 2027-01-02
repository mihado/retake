"""Read .env.local beside the repo root (or use RETAKE_* from the environment), with local defaults."""
from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _file_values() -> dict:
    p = ROOT / '.env.local'
    out = {}
    if not p.is_file():
        return out
    for line in p.read_text(encoding='utf-8').splitlines():
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        k, v = line.split('=', 1)
        k, v = k.strip(), v.strip()
        if len(v) >= 2 and v[0] == v[-1] and v[0] in ('"', "'"):
            v = v[1:-1]
        if k and k.replace('_', '').isalnum():
            out[k] = v
    return out


def get(key: str, default: str | None = None) -> str | None:
    if os.environ.get(key, '') != '':
        return os.environ[key]
    v = _file_values().get(key)
    if v not in (None, ''):
        return v
    return default


def root() -> str:
    return get('RETAKE_ROOT', os.path.join(tempfile.gettempdir(), 'retake'))


def data() -> str:
    return get('RETAKE_DATA', os.path.join(root(), 'data'))


def project() -> str:
    return get('RETAKE_PROJECT', os.path.join(root(), 'project'))


def test_project() -> str:
    return get('RETAKE_TEST', os.path.join(root(), 'test-project'))


def test_home() -> str:
    return get('RETAKE_TEST_HOME', os.path.join(root(), 'test-home'))


def output() -> str:
    return get('RETAKE_OUT', os.path.join(root(), 'shots'))


def review() -> str:
    return get('RETAKE_REVIEW', os.path.join(root(), 'review'))


def repo() -> str:
    return get('RETAKE_REPO', os.path.join(root(), 'repo'))


def token() -> str:
    """The client link's secret: .env.local, else the first active project in RETAKE_DATA/projects.json."""
    v = get('RETAKE_TOKEN', '')
    if v:
        return v
    try:
        projects = json.loads((Path(data()) / 'projects.json').read_text(encoding='utf-8')).get('projects', {})
    except (OSError, ValueError):
        return ''
    for p in projects.values():
        if p.get('active', True) and p.get('token'):
            return str(p['token'])
    return ''

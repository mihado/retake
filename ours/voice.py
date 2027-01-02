"""Our voice for Retake's RETAKE_VOICE: {"text","lang","seed","exact"} on stdin, a wav on stdout.

The reference voice, settings and names are the ones spirited-wanderer/review/server.py uses, so she sounds the same
here. The services listen on the host's localhost only; relay.py carries the call to them over a socket in /voice.
"""
import base64, http.client, json, os, re, socket, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import env as cfg

sys.dont_write_bytecode = True
# the names' and sounds' home: /repo in the page's container, the project itself for the write room, which runs beside it
sys.path[:0] = [os.path.dirname(os.environ.get('VOICE_MASTER', '/repo/voice/master')), os.path.join(cfg.repo(), 'voice')]
from names_vi import for_ear     # a northern r is said like d; the script keeps its r

SOCK = os.environ.get('VOICE_SOCK', '/voice/relay.sock')
MASTER = os.environ.get('VOICE_MASTER', '/repo/voice/master')
NAMES = {'Anya': 'A-nha'}
LIVE = {'xtan': 'tan', 'grát': 'gư-rát', 'xtốc': 'tốc'}     # the service can't take our exact sounds for foreign names
ALWAYS = {'Lê-nin-rát': 'Lê-nin-gư-rát', 'Lê-nin-grát': 'Lê-nin-gư-rát'}     # chosen by ear; wins over a script's say_as


class Unix(http.client.HTTPConnection):
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX)
        self.sock.settimeout(self.timeout)
        self.sock.connect(SOCK)


def said(text, lang, exact):
    t = ' '.join(re.sub(r'\[[^\]]*\]', '', re.sub(r'\*\*[^*]+:\*\*', '', text).replace('*', '')).split())
    if lang == 'vi':
        for x, y in ALWAYS.items():
            t = t.replace(x, y)
        t = for_ear(t)
    if exact:          # the script already wrote it the way it is said
        return t
    if lang == 'vi':
        for x, y in NAMES.items():
            t = t.replace(x, y)
        for x, y in LIVE.items():
            t = re.sub(rf'(?<!gư-){x}', y, t, flags=re.I)
        return t
    return t.replace('Hòa Bình', 'Hwah Bing')


def ask(path, body):
    c = Unix('voice', timeout=85)
    c.request('POST', path, json.dumps(body), {'content-type': 'application/json'})
    r = c.getresponse()
    data = r.read()
    if r.status != 200:
        sys.exit(f'{path}: {r.status} {data[:200]!r}')
    return data


def sample(name):
    with open(f'{MASTER}/{name}.wav', 'rb') as h:
        return 'data:audio/wav;base64,' + base64.b64encode(h.read()).decode()


def main():
    q = json.load(sys.stdin)
    lang, seed = q['lang'], int(q['seed'])
    t = said(q['text'], lang, q.get('exact'))
    if not t:
        sys.exit('nothing to say')
    if lang == 'vi':
        out = ask('/speak', {'texts': [t], 'takes': 1, 'temperature': .7, 'seed': seed, 'ref_audio': sample('harper-sample-7s'), 'denoise': False})
        sys.stdout.buffer.write(base64.b64decode(json.loads(out)['takes'][0]['texts'][0]['wav']))
    else:
        sys.stdout.buffer.write(ask('/v1/audio/speech', {'model': 'ResembleAI/chatterbox', 'voice': 'default', 'input': t, 'ref_audio': sample('harper-sample'),
                                                         'extra_params': {'exaggeration': .5, 'cfg_weight': .3}, 'seed': seed + 5, 'response_format': 'wav'}))


if __name__ == '__main__':
    main()

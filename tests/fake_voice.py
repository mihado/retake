"""A made-up voice for the tests: a tone as long as the words, with silent ends. Fails while <this dir>/down exists."""
import array, io, json, math, os, sys, wave

req = json.load(sys.stdin)
if os.environ.get('FAKE_VOICE_DOWN') and os.path.exists(os.environ['FAKE_VOICE_DOWN']):
    sys.exit('down')
if os.environ.get('FAKE_VOICE_LOG'):
    with open(os.environ['FAKE_VOICE_LOG'], 'a') as fh:
        fh.write(json.dumps(req) + '\n')
rate, loud = 48000, 3000 * req['seed']          # another take, another loudness going in
quiet = [0] * (rate // 4)
a = array.array('h', quiet + [int(loud * math.sin(i / 30)) for i in range(int(rate * max(1.0, len(req['text']) / 30)))] + quiet)
b = io.BytesIO()
with wave.open(b, 'wb') as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(rate)
    w.writeframes(a.tobytes())
sys.stdout.buffer.write(b.getvalue())

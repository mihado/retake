"""The one way from Retake's container to the voice services, which listen on the host's localhost only.

Runs in its own container on the host network and listens on a unix socket in a folder shared with Retake: nothing
new is open to the network. Only the two speaking calls pass, one at a time (the services are shared).
"""
import http.client, os, socketserver, threading
from http.server import BaseHTTPRequestHandler

SOCK = os.environ.get('VOICE_SOCK', '/voice/relay.sock')
TO = {'/speak': 8088, '/v1/audio/speech': 8087}
one = threading.Lock()


class H(BaseHTTPRequestHandler):
    timeout = 90

    def log_message(self, *a):
        pass

    def do_POST(self):
        port, n = TO.get(self.path), self.headers.get('content-length') or '0'
        if not port or not n.isdigit() or int(n) > 4_000_000:
            return self.send_error(404)
        body = self.rfile.read(int(n))
        try:
            with one:
                c = http.client.HTTPConnection('127.0.0.1', port, timeout=80)
                c.request('POST', self.path, body, {'content-type': 'application/json'})
                r = c.getresponse()
                status, data = r.status, r.read()
        except OSError:
            return self.send_error(502)
        self.send_response(status)
        self.send_header('content-length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)


class S(socketserver.ThreadingMixIn, socketserver.UnixStreamServer):
    daemon_threads = True


if os.path.exists(SOCK):
    os.remove(SOCK)
os.umask(0o077)
S(SOCK, H).serve_forever()

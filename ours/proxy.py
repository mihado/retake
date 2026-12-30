"""The only door into Retake. It overwrites X-Forwarded-For and drops cookies, so no visitor can be the owner."""
import http.client, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
DROP = {'x-forwarded-for', 'forwarded', 'cf-connecting-ip', 'x-real-ip', 'cookie', 'connection', 'keep-alive', 'transfer-encoding', 'expect'}

class P(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    timeout = 60
    def log_message(self, *a):
        pass
    def go(self):
        if not self.path.startswith(('/p/', '/static/')):
            return self.send_error(404)
        n = self.headers.get('Content-Length') or '0'
        if self.headers.get('Transfer-Encoding') or not n.isdigit() or int(n) > 12 * 1024 * 1024:
            return self.send_error(413)
        body = self.rfile.read(int(n)) if int(n) else None
        h = {k: v for k, v in self.headers.items() if k.lower() not in DROP}
        h['X-Forwarded-For'] = self.client_address[0]
        c = http.client.HTTPConnection('127.0.0.1', 8780, timeout=60)
        try:
            c.request(self.command, self.path, body, h)
            r = c.getresponse()
            self.send_response_only(r.status, r.reason)
            for k, v in r.getheaders():
                if k.lower() not in ('connection', 'set-cookie'):
                    self.send_header(k, v)
            self.send_header('Connection', 'close')
            self.end_headers()
            while chunk := r.read(1 << 20):
                self.wfile.write(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass
        finally:
            c.close()
            self.close_connection = True
    do_GET = do_POST = do_HEAD = go

s = ThreadingHTTPServer(('0.0.0.0', 8790), P)
s.daemon_threads = True
s.serve_forever()

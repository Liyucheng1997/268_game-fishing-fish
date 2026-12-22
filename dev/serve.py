"""开发用静态服务器：禁缓存；另可接收截图写入 img/（仅本机）。"""
import http.server, functools, os, sys, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def do_POST(self):
        m = re.fullmatch(r'/img/([a-z0-9_-]+\.(?:jpg|png))', self.path)
        if not m: return self.send_error(403)
        os.makedirs(os.path.join(root, 'img'), exist_ok=True)
        with open(os.path.join(root, 'img', m[1]), 'wb') as f: f.write(self.rfile.read(int(self.headers['Content-Length'])))
        self.send_response(204); self.end_headers()
    def log_message(self, *a): pass
port = int(os.environ.get('PORT', sys.argv[1] if len(sys.argv) > 1 else 8791))
http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=root)).serve_forever()

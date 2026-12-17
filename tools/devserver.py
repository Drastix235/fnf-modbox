"""Serveur de test PC : sert assets/web et relaie les appels GameBanana/GitHub (/proxy?url=...)."""
import http.server, os, sys, urllib.parse, urllib.request
WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "android", "assets", "web")
ALLOWED = ("https://gamebanana.com/", "https://api.github.com/")

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=WEB, **k)
    def do_GET(self):
        if self.path.startswith("/proxy?"):
            url = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get("url", [""])[0]
            if not url.startswith(ALLOWED):
                return self.send_error(403)
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "FNF-ModBox-dev"}), timeout=30) as r:
                    body = r.read()
                self.send_response(200); self.send_header("Content-Type", "text/plain; charset=utf-8")
                self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
            except Exception as e:
                self.send_error(502, str(e)[:100])
            return
        return super().do_GET()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8790
http.server.ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()

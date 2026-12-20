"""Python backend for Grassroots Academy. Standard library only (Python 3.9+).
Run:  python server.py   then open http://localhost:3000
"""
import base64, json, os, re, time, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).parent
PUBLIC = (ROOT / "public").resolve()
BASE = "https://cad.onshape.com"
CACHE = {}  # doc key -> (timestamp, data); 3 s cache keeps us far from rate limits

def load_env():
    f = ROOT / ".env"
    if f.exists():
        for line in f.read_text().splitlines():
            m = re.match(r"\s*([A-Z_]+)\s*=\s*(.*?)\s*$", line)
            if m and m.group(1) not in os.environ:
                os.environ[m.group(1)] = m.group(2).strip().strip('"').strip("'")

def verify(url: str) -> dict:
    m = re.search(r"documents/(\w+)/(w|v|m)/(\w+)/e/(\w+)", url or "")
    if not m:
        raise ValueError("Paste a full Onshape document URL (…/documents/…/w/…/e/…).")
    did, wvm, wid, eid = m.groups()
    hit = CACHE.get(m.group(0))
    if hit and time.time() - hit[0] < 3:
        return hit[1]
    access, secret = os.environ.get("ONSHAPE_ACCESS_KEY"), os.environ.get("ONSHAPE_SECRET_KEY")
    if not access or not secret:
        raise ValueError("No API keys. Copy .env.example to .env and fill it in.")
    token = base64.b64encode(f"{access}:{secret}".encode()).decode()
    req = urllib.request.Request(
        f"{BASE}/api/v6/partstudios/d/{did}/{wvm}/{wid}/e/{eid}/features",
        headers={"Authorization": f"Basic {token}", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            j = json.load(r)
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors="replace")[:200]
        hint = {401: "Keys rejected: re-copy both keys, no spaces.", 403: "Key lacks permission: create a key that can read documents.",
                404: "Document not found: check the URL has /documents/…/w/…/e/…"}.get(e.code, "")
        print(f"[Onshape] {e.code} {body}")
        raise ValueError(f"Onshape returned {e.code}. {hint} Details: {body}")
    except urllib.error.URLError as e:
        raise ValueError(f"Could not reach Onshape: {e.reason}")
    feats = j.get("features", [])
    extrudes = []
    for f in feats:
        msg = f.get("message", {})
        if msg.get("featureType") == "extrude":
            depth = next((p["message"].get("expression") for p in msg.get("parameters", [])
                          if p.get("message", {}).get("parameterId") == "depth"), None)
            extrudes.append({"name": msg.get("name"), "depth": depth})
    data = {
        "sketches": sum(1 for f in feats if f.get("message", {}).get("featureType") == "newSketch"),
        "extrudes": extrudes,
        "errors": sum(1 for s in j.get("featureStates", {}).values()
                      if s.get("featureStatus") not in (None, "OK")),
    }
    CACHE[m.group(0)] = (time.time(), data)
    return data

TYPES = {".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json"}

class Handler(BaseHTTPRequestHandler):
    def _send(self, code, body: bytes, ctype="text/plain"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != "/api/verify":
            return self._send(404, b"Not found")
        n = int(self.headers.get("Content-Length", 0))
        try:
            url = json.loads(self.rfile.read(n) or b"{}").get("url", "")
            out = {"ok": True, "data": verify(url)}
        except Exception as e:  # shown to the student as a plain message
            out = {"ok": False, "error": str(e)}
        self._send(200, json.dumps(out).encode(), "application/json")

    def do_GET(self):
        rel = "index.html" if self.path == "/" else self.path.split("?")[0].lstrip("/")
        f = (PUBLIC / rel).resolve()
        if PUBLIC not in f.parents and f != PUBLIC:
            return self._send(403, b"Forbidden")
        if not f.is_file():
            return self._send(404, b"Not found")
        self._send(200, f.read_bytes(), TYPES.get(f.suffix, "text/plain"))

if __name__ == "__main__":
    load_env()
    envfile = ROOT / ".env"
    print("Looking for keys in:", envfile, "(found)" if envfile.exists() else "(NOT FOUND: file must be named exactly .env, not .env.txt)")
    print("Access key:", "loaded" if os.environ.get("ONSHAPE_ACCESS_KEY") else "MISSING", "| Secret key:", "loaded" if os.environ.get("ONSHAPE_SECRET_KEY") else "MISSING")
    port = int(os.environ.get("PORT", 3000))
    print(f"Grassroots Academy running at http://localhost:{port}")
    ThreadingHTTPServer(("", port), Handler).serve_forever()

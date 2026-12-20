// Zero-dependency server: serves /public and proxies one Onshape check.
const http = require("http"), fs = require("fs"), path = require("path");
try { fs.readFileSync(path.join(__dirname, ".env"), "utf8").split("\n").forEach(l => {
  const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2]; }); } catch {}
const PORT = process.env.PORT || 3000, BASE = "https://cad.onshape.com";
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json" };
const cache = new Map(); // docKey -> {t, data}  (3 s cache keeps us far from rate limits)

async function verify(url) {
  const m = String(url).match(/documents\/(\w+)\/(w|v|m)\/(\w+)\/e\/(\w+)/);
  if (!m) throw new Error("Paste a full Onshape document URL (…/documents/…/w/…/e/…).");
  const [, d, wvm, w, e] = m, key = m[0], hit = cache.get(key);
  if (hit && Date.now() - hit.t < 3000) return hit.data;
  const { ONSHAPE_ACCESS_KEY: a, ONSHAPE_SECRET_KEY: s } = process.env;
  if (!a || !s) throw new Error("No API keys. Copy .env.example to .env and fill it in.");
  const r = await fetch(`${BASE}/api/v6/partstudios/d/${d}/${wvm}/${w}/e/${e}/features`, {
    headers: { Authorization: "Basic " + Buffer.from(a + ":" + s).toString("base64"), Accept: "application/json" } });
  if (!r.ok) throw new Error(`Onshape returned ${r.status}. Check keys and document access.`);
  const j = await r.json(), feats = j.features || [];
  const extrudes = feats.filter(f => f.message?.featureType === "extrude").map(f => {
    const p = (f.message.parameters || []).find(p => p.message?.parameterId === "depth");
    return { name: f.message.name, depth: p?.message?.expression ?? null };
  });
  const data = { sketches: feats.filter(f => f.message?.featureType === "newSketch").length, extrudes,
    errors: Object.values(j.featureStates || {}).filter(x => x.featureStatus && x.featureStatus !== "OK").length };
  cache.set(key, { t: Date.now(), data }); return data;
}

http.createServer(async (req, res) => {
  if (req.method === "POST" && req.url === "/api/verify") {
    let b = ""; req.on("data", c => b += c); req.on("end", async () => {
      try { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ ok: true, data: await verify(JSON.parse(b).url) })); }
      catch (err) { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ ok: false, error: err.message })); } });
    return;
  }
  const f = path.join(__dirname, "public", req.url === "/" ? "index.html" : req.url.split("?")[0]);
  if (!f.startsWith(path.join(__dirname, "public"))) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (err, buf) => { if (err) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "text/plain" }); res.end(buf); });
}).listen(PORT, () => console.log(`Grassroots Academy running at http://localhost:${PORT}`));

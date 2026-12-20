(() => {
  if (window.__grassroots) return; window.__grassroots = true;
  const L = window.GRASSROOTS_LESSON;
  const S = { baseline: new Set(), step: 0, challenge: false, api: 0, lastCheck: 0, picking: false, overrides: {}, timer: null };
  console.log("[Grassroots] content script loaded on", location.href);
  const getBase = () => { // read live, because Onshape changes the URL without reloading
    const ids = location.pathname.match(/documents\/(\w+)\/(w|v|m)\/(\w+)\/e\/(\w+)/);
    return ids ? `/api/v6/partstudios/d/${ids[1]}/${ids[2]}/${ids[3]}/e/${ids[4]}` : null;
  };
  chrome.storage.local.get("overrides", r => { S.overrides = r.overrides || {}; });

  // ---------- sidebar (shadow DOM so Onshape CSS can't touch it) ----------
  const host = document.createElement("div"); host.id = "grassroots-host";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>
    *{box-sizing:border-box;font:13px/1.45 system-ui,sans-serif}
    .side{position:fixed;top:60px;right:12px;width:290px;z-index:2147483646;background:#fff;color:#1d2a31;border:1px solid #b9c3ca;border-radius:10px;padding:12px;box-shadow:0 6px 24px rgba(0,0,0,.2)}
    h3{margin:0 0 8px;font-size:14px;display:flex;justify-content:space-between}
    ol{list-style:none;margin:0 0 8px;padding:0}li{padding:5px 7px;border-radius:5px;color:#5d6b73}
    li.cur{background:#e1f1e6;color:#1d2a31;font-weight:600}li.done{color:#2b7a4b}li.done:before{content:"✓ "}
    .msg{padding:7px 9px;border-radius:6px;background:#f1f4f0;margin:8px 0;min-height:34px}
    .ok{background:#e1f1e6;color:#2b7a4b}.bad{background:#fbe3e3;color:#c23b3b}.warn{background:#fff2d1;color:#8a5a00}
    button{padding:5px 10px;border:1px solid #b9c3ca;background:#e8ecef;border-radius:6px;cursor:pointer;margin:2px 2px 0 0}
    button.p{background:#2b7a4b;color:#fff;border-color:#2b7a4b}small{color:#5d6b73;display:block;margin-top:6px}
    .ring{position:fixed;z-index:2147483645;border:3px solid #2b7a4b;border-radius:6px;pointer-events:none;display:none;box-shadow:0 0 0 4px rgba(43,122,75,.25)}
    .ring.red{border-color:#c23b3b}.min .body{display:none}
  </style>
  <div class="ring" id="ring"></div>
  <div class="side" id="side"><h3><span>Grassroots</span><button id="min">–</button></h3><div class="body">
    <div id="title"></div><ol id="steps"></ol><div id="why" class="msg"></div><div id="msg" class="msg"></div>
    <div id="lesson"><button class="p" id="check">Check my step</button><button id="next">Mark done</button><button id="pick">Pick element</button><button id="dump">Log API data</button></div>
    <div id="chal" hidden><div id="brief"></div><button class="p" id="grade">Grade my CAD</button><pre id="res" style="white-space:pre-wrap"></pre></div>
    <button class="p" id="go" hidden>Start challenge mode</button> <button id="restart">↺ Restart demo</button>
    <small>Onshape API calls: <b id="api">0</b> (only on check or grade)</small></div></div>`;
  document.documentElement.appendChild(host);
  const $ = id => root.getElementById(id);
  const say = (t, c = "") => { $("msg").textContent = t; $("msg").className = "msg " + c; };
  $("min").onclick = () => $("side").classList.toggle("min");

  // ---------- finding things on the real page ----------
  const visible = e => e.getClientRects().length > 0;
  function findEl(step) {
    const css = S.overrides[step.id];
    if (css) { const e = document.querySelector(css); if (e && visible(e)) return e; }
    const want = step.label.toLowerCase();
    const c = [...document.querySelectorAll('button,[role="button"],[role="treeitem"],[aria-label],[title],li,span')];
    const txt = e => ((e.getAttribute("aria-label") || e.getAttribute("title") || e.textContent || "").trim().toLowerCase());
    return c.filter(e => visible(e) && txt(e).length < 40 && (txt(e) === want || txt(e).startsWith(want + " ")))
            .sort((a, b) => txt(a).length - txt(b).length)[0] || null;
  }
  function cssPath(e) {
    const parts = [];
    while (e && e.nodeType === 1 && e !== document.body && parts.length < 5) {
      let s = e.tagName.toLowerCase();
      if (e.id) { parts.unshift(s + "#" + CSS.escape(e.id)); break; }
      const a = ["aria-label", "title", "data-testid", "name"].find(n => e.getAttribute(n));
      if (a) s += `[${a}="${e.getAttribute(a)}"]`;
      else if (e.classList.length) s += "." + [...e.classList].slice(0, 2).map(CSS.escape).join(".");
      parts.unshift(s); e = e.parentElement;
    }
    return parts.join(" > ");
  }

  // ---------- pointer overlay ----------
  function placeRing() {
    const ring = $("ring"), step = L.steps[S.step];
    if (S.challenge || !step) { ring.style.display = "none"; return; }
    const e = findEl(step);
    if (!e) { ring.style.display = "none"; return; }
    const r = e.getBoundingClientRect();
    Object.assign(ring.style, { display: "block", left: r.left - 4 + "px", top: r.top - 4 + "px", width: r.width + 8 + "px", height: r.height + 8 + "px" });
  }
  setInterval(placeRing, 300);

  // ---------- rendering ----------
  function render() {
    $("title").innerHTML = `<b>${L.title}</b>`;
    $("steps").innerHTML = L.steps.map((s, i) => `<li class="${i < S.step ? "done" : i === S.step ? "cur" : ""}">${s.title}</li>`).join("");
    const st = L.steps[S.step];
    $("why").textContent = S.challenge ? "Challenge mode" : st ? st.why : "Lesson complete!";
    $("lesson").hidden = S.challenge || !st;
    $("chal").hidden = !S.challenge; $("brief").textContent = L.challenge.brief;
    $("check").hidden = !st || st.type !== "api";
    $("go").hidden = !(!st && !S.challenge);
  }
  $("go").onclick = () => { S.challenge = true; say("Challenge mode: build it yourself.", "warn"); render(); placeRing(); };
  const advance = () => { S.step++; say("Step complete ✓", "ok"); render(); };

  // ---------- Onshape REST ----------
  async function api(path) {
    const base = getBase();
    if (!base) throw new Error("Open a document's Part Studio first (URL should contain /documents/…/e/…)");
    S.api++; $("api").textContent = S.api;
    const r = await fetch(base + path, { credentials: "include", headers: { Accept: "application/json" } });
    if (!r.ok) throw new Error(`Onshape API ${r.status} on ${path}`);
    return r.json();
  }
  const mm = expr => { const m = String(expr ?? "").match(/(-?[\d.]+)\s*(mm|cm|m|in)?/); if (!m) return NaN;
    return parseFloat(m[1]) * ({ mm: 1, cm: 10, m: 1000, in: 25.4 }[m[2] || "mm"]); };
  const CHECKS = {
    // Top plane's built-in id is "JDC". Entity/plane shapes are from memory: use "Log API data" to confirm.
    squareSketchOnTop: (f) => {
      const sk = f.features.filter(x => x.message?.featureType === "newSketch").at(-1);
      if (!sk) return { ok: false, why: "No finished sketch yet. Draw the square, then click the green check." };
      if (!JSON.stringify(sk.message.parameters || []).includes('"JDC"')) return { ok: false, why: "The sketch isn't on the Top plane. Delete it and sketch on Top." };
      const lines = (sk.message.entities || []).filter(e => JSON.stringify(e).includes("Line")).length;
      return lines >= 4 ? { ok: true } : { ok: false, why: `Found ${lines} lines, a square needs 4.` };
    },
    hasSketch: (f) => f.features.some(x => x.message?.featureType === "newSketch")
      ? { ok: true } : { ok: false, why: "No sketch found yet. Click Sketch, draw, then finish." },
    extrudeDepth: (f, st) => {
      const ex = f.features.filter(x => x.message?.featureType === "extrude").at(-1);
      if (!ex) return { ok: false, why: "No extrude yet." };
      const p = (ex.message.parameters || []).find(p => p.message?.parameterId === "depth");
      const d = p?.message?.expression != null ? mm(p.message.expression) : (p?.message?.value ?? NaN) * 1000;
      const bad = Object.values(f.featureStates || {}).some(s => s.featureStatus && s.featureStatus !== "OK");
      if (bad) return { ok: false, why: "A feature has an error. Fix the red feature first." };
      return Math.abs(d - st.expected) < 0.001 ? { ok: true } : { ok: false, why: `Extrude depth is ${d} mm, expected ${st.expected} mm.` };
    } };
  async function checkStep(auto) {
    const st = L.steps[S.step]; if (!st || st.type !== "api" || S.challenge) return;
    if (Date.now() - S.lastCheck < 4000) { if (!auto) say("Easy — checks are limited to one every 4 seconds.", "warn"); return; }
    S.lastCheck = Date.now();
    try { const data = await api("/features"); data.features = (data.features || []).filter(x => !S.baseline.has(x.message?.featureId));
      const res = CHECKS[st.check](data, st);
      if (res.ok) advance(); else { say(res.why, "bad"); $("ring").classList.add("red"); setTimeout(() => $("ring").classList.remove("red"), 2500); }
    } catch (e) { say(e.message + " (see README: API check may need adjusting)", "bad"); console.warn("[Grassroots]", e); }
  }
  $("check").onclick = () => checkStep(false);
  $("next").onclick = () => advance();

  // ---------- live guardrails (no API calls) ----------
  const ancestorText = (e, n) => { let t = ""; for (let i = 0; i < n && e; i++, e = e.parentElement) t += " " + (e.innerText || "").slice(0, 200); return t.toLowerCase(); };
  document.addEventListener("input", ev => {
    const st = L.steps[S.step], t = ev.target;
    if (S.challenge || !st?.watch || !(t instanceof HTMLInputElement)) return;
    if (!ancestorText(t, 3).includes(st.watch.label)) return;
    const n = parseFloat(t.value);
    if (t.value && n !== st.watch.expected) { t.style.outline = "3px solid #f0a500"; say(`Lesson calls for ${st.watch.expected} mm, you typed ${t.value}.`, "warn"); }
    else { t.style.outline = ""; if (t.value) say("Looks right.", "ok"); }
  }, true);
  document.addEventListener("click", ev => {
    if (S.picking) { ev.preventDefault(); ev.stopPropagation(); const css = cssPath(ev.target), st = L.steps[S.step];
      S.overrides[st.id] = css; chrome.storage.local.set({ overrides: S.overrides }); S.picking = false;
      say("Saved selector for this step.", "ok"); return; }
    const st = L.steps[S.step]; if (S.challenge || !st) return;
    const txt = (ev.target.textContent || "").trim().toLowerCase();
    if (st.guard && txt.length < 30 && st.guard.wrong.includes(txt)) {
      ev.target.style.outline = "3px solid #c23b3b"; setTimeout(() => ev.target.style.outline = "", 2500); say(st.guard.message, "bad"); }
    if (st.type === "api") { clearTimeout(S.timer); S.timer = setTimeout(() => checkStep(true), 1500); } // debounced auto-check
  }, true);
  $("dump").onclick = async () => { try { const j = await api("/features"); console.log("[Grassroots] /features response:", j); say("Logged to the Console (F12).", "ok"); } catch (e) { say(e.message, "bad"); } };
  $("restart").onclick = async () => {
    S.step = 0; S.challenge = false; S.lastCheck = 0; S.picking = false; clearTimeout(S.timer);
    $("res").textContent = ""; document.querySelectorAll("input").forEach(i => { if (i.style.outline) i.style.outline = ""; });
    try { const j = await api("/features"); S.baseline = new Set((j.features || []).map(f => f.message?.featureId));
      say("Demo restarted. Features already in this document are ignored. Follow the green ring.", "ok");
    } catch (e) { S.baseline = new Set(); say("Restarted, but couldn't read existing features (" + e.message + "). Delete old features or open a new Part Studio.", "warn"); }
    S.api = 0; $("api").textContent = 0; render(); placeRing(); };
  $("pick").onclick = () => { S.picking = true; say("Click the Onshape element this step should point to…", "warn"); };

  // ---------- challenge grading ----------
  $("grade").onclick = async () => {
    const c = L.challenge, out = [];
    try {
      const [bb, mp] = await Promise.all([api("/boundingboxes"), api("/massproperties")]);
      const dims = [bb.highX - bb.lowX, bb.highY - bb.lowY, bb.highZ - bb.lowZ].map(v => v * 1000).sort((a, b) => a - b);
      const okDims = dims.every((d, i) => Math.abs(d - c.dims[i]) <= c.tolMM);
      const b = mp.bodies && (mp.bodies["-all-"] || Object.values(mp.bodies)[0]);
      const vol = b?.volume?.[0]; const g = vol != null ? vol * 1e6 * c.densityGcm3 : null;
      out.push(`${okDims ? "✓" : "✗"} Size ≈ ${c.dims.join(" × ")} mm (yours: ${dims.map(d => d.toFixed(1)).join(" × ")})`);
      out.push(g == null ? "? Mass: could not read volume (check console)" : `${g <= c.maxMassG ? "✓" : "✗"} Mass ≤ ${c.maxMassG} g (yours: ${g.toFixed(1)} g)`);
      if (g == null) console.log("[Grassroots] massproperties:", mp);
    } catch (e) { out.push("✗ " + e.message); }
    $("res").textContent = out.join("\n");
  };

  render(); placeRing();
})();

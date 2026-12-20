const $ = s => document.querySelector(s), KEY = "grassroots-progress";
let L, st = JSON.parse(localStorage.getItem(KEY) || '{"i":0,"ticks":{}}');
const save = () => localStorage.setItem(KEY, JSON.stringify(st));

function render() {
  const n = L.steps.length, box = $("#step");
  $("#fill").style.width = Math.min(st.i, n) / n * 100 + "%";
  if (st.i >= n) {
    $("#count").textContent = "All steps complete";
    box.innerHTML = `<div class="done"><h2>You drew a square and extruded it 🎉</h2>
      <p>You built a ${L.depth} mm tall block from a flat sketch. That is the core of most CAD parts.</p>
      <button id="again">Start over</button></div>`;
    $("#again").onclick = () => { st = { i: 0, ticks: {} }; save(); render(); };
    return;
  }
  const s = L.steps[st.i], ticks = st.ticks[st.i] || [];
  $("#count").textContent = `Step ${st.i + 1} of ${n}`;
  box.innerHTML = `<h2>${s.title}</h2><div class="how">${s.how}</div><div class="why">${s.why}</div>
    <div class="see"><b>Double-check in Onshape:</b>${s.see.map((t, k) =>
      `<label><input type="checkbox" data-k="${k}" ${ticks[k] ? "checked" : ""}> ${t}</label>`).join("")}</div>
    <div class="hint" id="hint"></div>
    <div class="row"><button id="back" ${st.i === 0 ? "disabled" : ""}>Back</button>
    <button class="p" id="next">Mark step done</button></div>`;
  box.querySelectorAll("input").forEach(c => c.onchange = () => {
    st.ticks[st.i] = [...box.querySelectorAll("input")].map(x => x.checked); save(); });
  $("#next").onclick = () => {
    const all = [...box.querySelectorAll("input")];
    if (!all.every(x => x.checked)) { $("#hint").textContent = "Tick every box once you can see it in Onshape. If you can't, re-read the instruction above."; return; }
    st.i++; save(); render(); };
  $("#back").onclick = () => { st.i--; save(); render(); };
}

$("#open").onclick = () => { const w = screen.availWidth / 2;
  window.open("https://cad.onshape.com", "onshape", `left=${screen.availLeft + w},top=${screen.availTop},width=${w},height=${screen.availHeight}`); };
$("#verify").onclick = async () => { $("#out").textContent = "Checking…";
  const r = await (await fetch("/api/verify", { method: "POST", body: JSON.stringify({ url: $("#url").value }) })).json();
  if (!r.ok) return ($("#out").textContent = "✗ " + r.error);
  const ex = r.data.extrudes.at(-1), ok = ex && parseFloat(ex.depth) === L.depth && r.data.errors === 0;
  $("#out").textContent = (ok ? `✓ Verified: Extrude of ${L.depth} mm, no errors.\n` : `✗ Not yet: need an Extrude of ${L.depth} mm with no errors.\n`) + JSON.stringify(r.data, null, 2); };
fetch("lessons.json").then(r => r.json()).then(j => { L = j; $("#lt").textContent = j.title; render(); });

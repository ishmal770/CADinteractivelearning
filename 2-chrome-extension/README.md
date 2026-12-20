# Grassroots for Onshape: Chrome extension

## Install (2 minutes)
1. Open `chrome://extensions` (or `edge://extensions`), switch on **Developer mode**.
2. Click **Load unpacked** and choose this folder (`2-chrome-extension`).
3. Open any document at https://cad.onshape.com. A **Grassroots** panel appears top right.
4. After editing a file, click the reload icon on the extension card, then refresh Onshape.

## What it does
- **Pointer**: a green ring finds the button for the current step (by its label, e.g. "Sketch").
- **Input check**: typing the wrong Depth turns the box amber instantly. No API call.
- **Selection flag**: clicking Front/Right when the lesson wants Top flags it red (it flags, it does not block).
- **Step check**: calls Onshape's REST API (`/features`) when you press *Check my step*, or 1.5 s after you
  click something, never more than once per 4 s.
- **Challenge mode**: finish the lesson, press *Start challenge mode*. Pointers go off; *Grade my CAD* makes 2 calls
  (bounding box + mass properties).

## Things to test first (I could not run this against live Onshape)
- **Pointer misses a button?** Click **Pick element**, then click the real button. It saves a CSS selector.
- **API check errors?** Open DevTools, Console, look for `[Grassroots]`. The REST response shapes
  (`featureType`, `parameterId: "depth"`, `featureStates`, `bodies["-all-"].volume`) are from Onshape docs and
  memory. Adjust `CHECKS` in `content.js` to match what you see.
- **Mass** is computed from volume x 2.7 g/cm³, so you do not need to assign a material.

## Edit lessons
Everything is in `lessons.js`.

// Edit this file to write lessons. "label" is the visible button/tree text the pointer looks for.
// If Onshape changes its UI, use "Pick element" in the sidebar to override a step's selector.
window.GRASSROOTS_LESSON = {
  title: "Draw a square and extrude it",
  steps: [
    { id: "plane", title: "Select the Top plane", label: "Top", type: "manual",
      why: "Planes decide which way your sketch faces.",
      guard: { wrong: ["front", "front plane", "right", "right plane"], message: "That's not the Top plane. Pick Top before sketching." } },
    { id: "sketch", title: "Sketch a square on Top", label: "Sketch", type: "api", check: "squareSketchOnTop",
      why: "Click Sketch, pick Corner rectangle, draw a square (same width and height), then click the green check." },
    { id: "extrude", title: "Extrude 10 mm", label: "Extrude", type: "api", check: "extrudeDepth", expected: 10,
      watch: { label: "depth", expected: 10 },
      why: "Pick your square, set Depth to 10 mm, then click the green check." } ],
  challenge: {
    brief: "Model a 20 mm square block, 10 mm tall, under 12 g in 6061 aluminum. Pointers are off.",
    dims: [10, 20, 20], tolMM: 1, maxMassG: 12, densityGcm3: 2.7 } };

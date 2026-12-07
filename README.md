# Watercolor Flower Painter

Procedural watercolor flowers that paint right in the browser. Pick a flower, move the sliders, and download a PNG.
No server, no build step, no tracking: it is four static files.

## How it paints

- **Paint is optical density, not color.** Each wash adds `density × −log(color)` to a buffer, and the picture is
  `exp(−density)` on white (Beer-Lambert). Overlapping washes multiply the way transparent glazes do.
- **A wash is many thin layers.** The outline is resampled, its edge is pushed in and out by smooth noise, and then
  10-20 layers are drawn, each re-wobbled and each multiplied by a blotch mask cut from large soft noise.
- **Then it dries.** A soft blur, edge darkening (pigment collecting at the rim: `density − blur(density)` added
  back), and paper granulation from a fine noise texture. Some washes fade between two colors along the petal.
- **Flowers are recipes.** Each preset places petals, leaves, stems, buds and stamens with a few geometry helpers
  (a petal outline, a tilted plane for perspective, bezier stems), all driven by one seeded random generator, so the
  same seed always gives the same painting.

## Controls

| Group | What it does |
|---|---|
| Flower | preset, seed and Re-roll, petal count (added to the preset's count), petal size, amount of leaves |
| Petal shape | Sandbox preset only: blooms, width, widest point, tip roundness, bend, tilt, center size |
| Paint | multipliers on every wash: layers, strength, edge wobble, blotchiness, edge darkening, paper grain, softness |
| Colors | the preset's own palette, one picker each |
| Export | 1200 or 2400 px PNG, trimmed or full square, white or transparent background; Copy link saves every setting in the URL |

The transparent export unmixes the white paper, so the PNG can be laid over any background (use multiply blending
for the most painterly look).

## Run it locally

Open `index.html` directly, or for the faster background painter serve the folder:

```
python -m http.server 8000
```

then visit http://localhost:8000. In the browser console, `painterSelfTest()` runs the acceptance checks in
[PLAN.md](PLAN.md).

## Files

- `js/wc.js`: the watercolor engine (washes, lines, dots, stems, leaves, blur, textures, export)
- `js/flowers.js`: the flower recipes and presets
- `js/worker.js`: runs a painting off the main thread
- `js/app.js`: the controls, preview, download and self-test

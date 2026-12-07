# Plan: browser watercolor flower painter

A static, client-side port of the Python painter (`wc.py` + `flowers.py`) used for the FSY card flowers.
No backend, no build step, no external requests.

## How it maps from Python

| Python | Browser |
|---|---|
| numpy float arrays, optical density `A` | `Float32Array` (W x H x 3), same Beer-Lambert math |
| `cv2.fillPoly` / `cv2.line` (antialiased) | an offscreen 2D canvas draws the shape; its alpha is read back as the mask |
| `cv2.GaussianBlur`, `gaussian_filter1d` | separable Gaussian (small sigma) or 3-pass box blur (large sigma) |
| `np.random.default_rng(seed)` | seeded mulberry32 + Box-Muller (same seed gives the same painting, but not the Python pixels) |
| 1.5x noise textures cropped at random | 1024 px tileable textures sampled with wrap-around (less memory, fast re-rolls) |
| fixed 1200 px canvas | 1200 design units drawn at any scale: 0.35-0.75 for preview, 1200 or 2400 px for export |

Rendering runs in a Web Worker so the sliders stay responsive. It falls back to the main thread when the page is
opened from `file://`.

## Controls
- Preset: the 13 flowers (12 natives, with paintbrush kept as an alternate, plus hydrangea) and a "Sandbox" bloom with petal-shape sliders.
- Seed number, Re-roll button.
- Petal count (offset from the preset), petal size, leaf amount.
- Paint: wash layers, wash alpha, wobble, blotch, edge darkening, granulation, softness (multipliers on every wash).
- Colors: the preset's key colors as pickers, plus a reset.
- View: preview quality, white or cream-card (multiply) background.
- Export: 1200/2400 px PNG, trimmed or not, white or transparent background; "Copy link" stores every setting in the URL.

## Acceptance checks
`painterSelfTest()` in the browser console (with the page served over http) runs the checks:
1. Every preset paints without error and leaves ink on more than 2% of the canvas.
2. The same settings give identical pixels twice (deterministic); a different seed gives different pixels.
3. Each slider (7 paint multipliers, petal count, petal size, leaves) and a color change all change the output.
4. Export at 1200 px gives a PNG blob with sensible dimensions; transparent mode has alpha < 255 on the background.
5. No console errors, and no network requests except the page's own files.

By eye: side by side with the Python PNGs in `FSY Cards 2027/flowers/`, each preset reads as the same flower.

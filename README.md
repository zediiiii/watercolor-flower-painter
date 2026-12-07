# Watercolor Flower Painter

Try it here: https://zediiiii.github.io/watercolor-flower-painter/

This paints watercolor flowers right in your browser - no AI, no stock images, just math. Pick a flower, push the sliders around, and download a PNG when you like what you see. Every painting comes from a seed number, so if you find one you love you can get it back exactly.

Curious how it works? I wrote up the math and the code (with live demos you can play with) here: [How it works: the math and code](https://zediiiii.github.io/watercolor-flower-painter/learn.html). The story of why it exists is on my Substack: [I was asked for flowers and came back with exponents](https://joshwatsonmath.substack.com/p/i-was-asked-for-flowers-and-came).

## What you can do

- Pick from 13 flowers (lilies, roses, lupine, hydrangea, fireweed and friends) or the sandbox, where you shape your own petals.
- Change the petal count and size, how many layers of paint go down, how wobbly the edges are, and how blotchy and grainy it gets.
- Swap the colors, one picker for each color in the flower's palette.
- Turn on a background wash - a soft pool of color behind the flower with a feathered edge and a faint dried rim. It matches the flower's own hue by default, or you can pick your own color, and there are sliders for strength and size.
- Roll a new seed, or type one in to get a painting back.
- Download a PNG (1200 or 2400 px, white or transparent). Copy link saves every setting in the URL, so you can bookmark or share a painting.

The transparent export takes the white paper back out of the paint, so you can lay the PNG over any background (multiply blending looks the most painterly).

## How it works (the short version)

1. Paint is darkness, not color. Each wash adds a little optical density, and the color you see is `exp(-density)` on white (the Beer-Lambert law). That's why layers glaze and darken the way real watercolor does instead of mixing into mud.
2. Shapes are formulas with a wobble. A petal's width along its length is `t^a (1-t)^b`, then it gets bent, tilted and spun, and smooth random noise pushes the edge in and out so it looks hand-painted.
3. Lots of thin layers, then drying. Each shape goes down as many faint, slightly different layers through a blotchy mask, and then the drying step pools pigment at the edges (`rim = max(D - blur(D), 0)`) and lets it settle into the paper grain.

The learn page goes through each of these with sliders, so you can see what every number does.

## Running it yourself

It's plain HTML and JavaScript - no build step, no install, no tracking. You can open `index.html` straight from disk, but it's smoother served from a folder (then the painting happens in a background worker):

```
python -m http.server 8765
```

Then open http://localhost:8765. There's a built-in check too: open the browser console and run `painterSelfTest()`. It paints every flower and checks the results (same seed gives the same pixels, every slider actually changes something, nothing comes out blank). The checks are listed in [PLAN.md](PLAN.md).

## What's in here

| File | What it does |
| --- | --- |
| `index.html` | The painter page: canvas, sliders, buttons |
| `learn.html` | The "how it works" page with live demos |
| `js/wc.js` | The watercolor engine: random numbers, shapes, washes, drying, paper, export |
| `js/flowers.js` | The flower recipes, the sandbox and the background wash |
| `js/worker.js` | Paints off the main thread so the sliders stay smooth |
| `js/app.js` | The controls, preview, URL sharing, downloads and `painterSelfTest()` |
| `js/learn.js` | The demos on the learn page |
| `css/` | Styles for both pages |
| `PLAN.md` | The build plan and acceptance checks |

## Putting it in a Google Site

In Google Sites, go to Insert → Embed → By URL, paste `https://zediiiii.github.io/watercolor-flower-painter/`, choose "Whole page", and drag the box nice and big. If downloading doesn't work inside the embed (some browsers block it), there's an "Open full page ↗" button that only shows up when the painter is embedded.

## Where it came from

I built the first version in Python to paint flowers for a set of printed cards, and liked it enough to want a version anyone could play with. This is that version, ported to JavaScript so it runs in the browser. Have fun with it =)

I made this together with Claude (Anthropic's AI assistant), which helped write the code and these pages.

## License

MIT - use it, change it, share it, just keep the license note with it. See [LICENSE](LICENSE).
